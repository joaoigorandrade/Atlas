// Server-side OpenRouter client. The key never leaves the server: routes in
// app/api call this, the browser only ever talks to our own API.
//
// Env:
//   OPENROUTER_API_KEY        — required
//   OPENROUTER_MODEL          — content model slug (default below)
//   OPENROUTER_JUDGE_MODEL    — stronger model for answer judging (defaults to OPENROUTER_MODEL)
//   OPENROUTER_VERIFY_MODEL   — blind-solves closed items before caching (defaults to the judge model)
//   OPENROUTER_FALLBACK_MODEL — comma-separated chain tried after retries exhaust (#11)
//   OPENROUTER_BASE_URL       — override for tests/self-hosted gateways

import { logError, logEvent, logWarning } from "@/lib/log";
import * as json from "@/lib/server/streamingJson";
import { toWire } from "@/lib/server/vision";

/** Cheap default that reliably produces the structured JSON this app needs.
 *  `deepseek/deepseek-chat` is OpenRouter's alias for DeepSeek's latest V3
 *  flagship chat model — cheap and strong at structured JSON. */
export const DEFAULT_MODEL = "deepseek/deepseek-chat";

export const BASE_URL = process.env.OPENROUTER_BASE_URL ?? "https://openrouter.ai/api/v1";

/**
 * Nothing may run unbounded. Two separate bounds, because the two failures
 * they catch are different animals:
 *
 * - `REQUEST_MS` caps a whole call. A model that streams forever (one probe
 *   returned 1.9 MB of SSE for a "~600 words" prompt) dies here.
 * - `FIRST_TOKEN_MS` caps the silence *before* the first token, and only a
 *   stream can enforce it. A misconfigured model sat mute for 12m45s and then
 *   streamed a valid answer — a whole-request cap waits that out; a learner won't.
 *
 * Both are well inside the route's `maxDuration`, so a timeout surfaces as our
 * own error rather than a platform-level 504.
 */
export const REQUEST_MS = Number(process.env.OPENROUTER_TIMEOUT_MS || 90_000);
const FIRST_TOKEN_MS = Number(process.env.OPENROUTER_FIRST_TOKEN_MS || 25_000);

/** User-facing copy for transient upstream failures — never raw provider JSON. */
const BUSY_MESSAGE = "The writer is busy — try again in a moment.";

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
  image?: string; // a PNG data URL sent with this message (./vision.ts)
}

/** Which model role a call wants: bulk content, the stricter judge (#28), the
 *  blind solver that checks a closed item's key, or content with web search. */
export type ModelRole = "content" | "judge" | "verify" | "search";

/**
 * Content is writing; judging is classification.
 *
 * Prose wants some room to move, but a verdict must not. The judge is the one
 * call that is never cached — it grades one learner's own words — so every
 * sample is re-rolled, and at 0.6 the same answer can earn "near" once and
 * "wrong" the next time, which drives a different mastery write and a
 * different gap on the map. Grading is the one place determinism IS the
 * quality bar.
 */
function temperatureFor(role: ModelRole): number {
  return role === "content" ? 0.6 : 0;
}

export class OpenRouterError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "OpenRouterError";
    this.status = status;
  }
}

function modelChain(role: ModelRole): string[] {
  const content = process.env.OPENROUTER_MODEL || DEFAULT_MODEL;
  const judge = process.env.OPENROUTER_JUDGE_MODEL || content;
  const verify = process.env.OPENROUTER_VERIFY_MODEL || judge;
  const primary = { content, judge, verify, search: `${content}:online` }[role];
  const fallbacks = (process.env.OPENROUTER_FALLBACK_MODEL ?? "").split(",");
  const chain = fallbacks.map((s) => s.trim()).filter((m) => m && m !== primary);
  return [primary, ...chain];
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

interface Usage {
  prompt_tokens?: number;
  completion_tokens?: number;
  prompt_tokens_details?: { cached_tokens?: number };
}

interface ChatResult {
  content: string;
  model: string;
  usage?: Usage;
  /** The reply stopped at the output-token limit (`finish_reason: "length"`):
   *  its JSON is cut off, and no corrective prompt can fix that. */
  truncated?: boolean;
}

/** The output cap for a retry after a cut-off reply: twice what the cut one
 *  spent, within what every model in the chain accepts. */
const raisedCap = (cut: ChatResult): number =>
  Math.min(32_768, Math.max(8_192, 2 * (cut.usage?.completion_tokens ?? 0)));

/** The provider's own error body, bounded — the same failure on both paths.
 *  Returned rather than thrown so the `throw` stays at the call site, where it
 *  is what narrows `res.body` for the reader below. */
export async function providerError(res: Response): Promise<OpenRouterError> {
  const body = await res.text().catch(() => "");
  return new OpenRouterError(
    `OpenRouter ${res.status}: ${body.slice(0, 600)}`,
    res.status,
  );
}

/** Auth plus OpenRouter's optional attribution headers. Both call paths send
 *  exactly these, so they are written once. */
export const authHeaders = (key: string) => ({
  Authorization: `Bearer ${key}`,
  "Content-Type": "application/json",
  "HTTP-Referer": "https://atlas.local",
  "X-Title": "Atlas Learning Platform",
});

/** One POST to one model. Throws OpenRouterError with the raw body attached. */
async function chatOnce(
  model: string,
  messages: ChatMessage[],
  key: string,
  role: ModelRole,
  maxTokens?: number,
): Promise<ChatResult> {
  const res = await fetch(`${BASE_URL}/chat/completions`, {
    method: "POST",
    headers: authHeaders(key),
    signal: AbortSignal.timeout(REQUEST_MS),
    body: JSON.stringify({
      model,
      messages: messages.map(toWire),
      temperature: temperatureFor(role),
      // Most models honor this (web search refuses it); the rest still get
      // the "JSON only" system prompt, and `extractJson` tolerates prose.
      response_format: role === "search" ? undefined : { type: "json_object" },
      ...(maxTokens ? { max_tokens: maxTokens } : null),
    }),
  });
  if (!res.ok) throw await providerError(res);
  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string }; finish_reason?: string }>;
    usage?: Usage;
  };
  const content = data.choices?.[0]?.message?.content;
  if (!content) throw new OpenRouterError("OpenRouter returned an empty completion", 502);
  const truncated = data.choices?.[0]?.finish_reason === "length";
  return { content, model, usage: data.usage, ...(truncated ? { truncated } : null) };
}

/** Delays before retrying a transient failure on the same model (#11). */
const RETRY_DELAYS_MS = [1000, 4000];

/** A call that ran out its own `REQUEST_MS` rather than failing: `chatOnce`
 *  aborts through `AbortSignal.timeout` (a `TimeoutError`), the streamed path
 *  raises its own 504. */
const isTimeout = (err: unknown): boolean =>
  err instanceof OpenRouterError
    ? err.status === 504
    : err instanceof DOMException && err.name === "TimeoutError";

export function apiKey(): string {
  const key = process.env.OPENROUTER_API_KEY;
  if (key) return key;
  throw new OpenRouterError("OPENROUTER_API_KEY is not set — add it to .env.local", 500);
}

/**
 * Chat with retry + fallback: each model in the chain gets its transient
 * failures (429/5xx/network) retried with backoff before the next model is
 * tried. 401/402 surface immediately and distinctly — the operator must see
 * key/billing problems. Everything else maps to friendly copy for the client
 * while the raw provider payload is logged server-side.
 */
async function chat(
  messages: ChatMessage[],
  role: ModelRole,
  maxTokens?: number,
): Promise<ChatResult> {
  const key = apiKey();
  let last: unknown;
  for (const model of modelChain(role)) {
    for (let attempt = 0; attempt <= RETRY_DELAYS_MS.length; attempt++) {
      try {
        return await chatOnce(model, messages, key, role, maxTokens);
      } catch (err) {
        const status = err instanceof OpenRouterError ? err.status : 0;
        // Key/billing problems: no retry, no fallback, no friendly mask.
        if (status === 401 || status === 402)
          throw new OpenRouterError(
            `OpenRouter key/billing problem (${status}) — check OPENROUTER_API_KEY and credit`,
            status,
          );
        last = err;
        logWarning("openrouter_retry", err, { model, attempt, status });
        // A timeout costs a full REQUEST_MS to learn and a retry on the same
        // model almost never fixes it — a provider that sent nothing in 90s
        // sends nothing in the next 90 either. Three in a row spent the whole
        // route budget without ever reaching the second model in the chain,
        // which is what the chain is for: move on rather than repeat.
        // A 4xx that isn't rate limiting is the *request* being wrong — a bad
        // model slug, a `response_format` this model won't take. Sending the
        // identical bytes again cannot fix it; move to the next model instead
        // of spending 5s of backoff on three guaranteed failures.
        const dead = status >= 400 && status < 500 && status !== 429 && status !== 408;
        if (isTimeout(err) || dead) break;
        if (attempt < RETRY_DELAYS_MS.length) await sleep(RETRY_DELAYS_MS[attempt]);
      }
    }
  }
  logError("openrouter_exhausted", last, { role });
  throw new OpenRouterError(BUSY_MESSAGE, 502);
}

/** Pull the first JSON object out of a completion (fences and prose tolerated). */
function extractJson(text: string): unknown {
  const trimmed = text.trim();
  const unfenced = trimmed.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "");
  const start = unfenced.indexOf("{");
  const end = unfenced.lastIndexOf("}");
  if (start === -1 || end <= start) throw new Error("no JSON object found");
  const body = unfenced.slice(start, end + 1);
  try {
    return JSON.parse(body);
  } catch (err) {
    // "at position 4521" is nothing the model can act on: quote the spot.
    const at = Number(/position (\d+)/.exec(String(err))?.[1]);
    if (!Number.isFinite(at)) throw err;
    throw new Error(
      `${err instanceof Error ? err.message : err} — the JSON breaks here: …${body.slice(Math.max(0, at - 80), at + 80)}…`,
    );
  }
}

/**
 * Ask the model for JSON and validate it. On a parse/validation failure the
 * prompt is retried once with the error appended, then the error surfaces to
 * the route (the client toasts it). Every call emits one structured log line
 * (#19): label, model, validation attempts, latency, token usage, outcome.
 */
export async function generateJson<T>(
  messages: ChatMessage[],
  validate: (raw: unknown) => T,
  opts: { label?: string; role?: ModelRole } = {},
): Promise<T> {
  const { label = "unlabeled", role = "content" } = opts;
  const started = Date.now();
  let lastError: unknown;
  let lastResult: ChatResult | null = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    const withFeedback: ChatMessage[] =
      attempt === 0
        ? messages
        : [
            ...messages,
            // The reply being corrected, as the assistant turn it was. Without
            // it the model is asked to fix output it cannot see, and tends to
            // regenerate from scratch — reproducing the same fault. With it,
            // the error message points at something concrete.
            // Capped well above the longest kind's reply, so the part the
            // error names is never cut out of what the model is shown.
            {
              role: "assistant",
              content: (lastResult?.content ?? "").slice(0, 60_000),
            },
            {
              role: "user",
              content: `Your previous reply failed validation: ${String(
                lastError instanceof Error ? lastError.message : lastError,
              )}. Reply again with ONLY the corrected JSON object — keep everything that was already right and change only what the error names.`,
            },
          ];
    let text: ChatResult;
    try {
      text = await chat(withFeedback, role);
      // A cut-off reply is not a mistake to correct: ask again with room.
      if (text.truncated) {
        logEvent("generation_truncated", {
          label,
          model: text.model,
          completion_tokens: text.usage?.completion_tokens ?? null,
        });
        text = await chat(withFeedback, role, raisedCap(text));
      }
    } catch (err) {
      logGeneration(label, lastResult, attempt, started, "upstream-error");
      throw err;
    }
    lastResult = text;
    try {
      const value = validate(extractJson(text.content));
      logGeneration(label, text, attempt + 1, started, "ok");
      return value;
    } catch (err) {
      lastError = err;
    }
  }
  logGeneration(label, lastResult, 2, started, "validation-fail");
  throw new OpenRouterError(
    `The model's JSON failed validation twice: ${String(
      lastError instanceof Error ? lastError.message : lastError,
    )}`,
    502,
  );
}

/** One POST to one model, streamed. Yields raw text deltas as they arrive — no
 *  retry, no fallback chain, since a half-streamed response can't be cleanly
 *  retried in place; a caller that wants those falls back to `generateJson`
 *  wholesale. `onFirstToken` fires once, on the first delta — a number the
 *  total latency `logGeneration` records cannot show. */
async function* chatStreamOnce(
  model: string,
  messages: ChatMessage[],
  key: string,
  role: ModelRole,
  onFirstToken?: () => void,
  onUsage?: (usage: Usage) => void,
): AsyncGenerator<string> {
  // Two deadlines on one controller: the silence before the first token, and
  // the call as a whole. Whichever fires first aborts the fetch, and the
  // reader's read() rejects — so a mute model can never hold a learner.
  const abort = new AbortController();
  let timedOut: "first token" | "total" | null = null;
  const bomb = (why: "first token" | "total", ms: number) =>
    setTimeout(() => {
      timedOut ??= why;
      abort.abort();
    }, ms);
  let firstTokenTimer: ReturnType<typeof setTimeout> | null = bomb(
    "first token",
    FIRST_TOKEN_MS,
  );
  const totalTimer = bomb("total", REQUEST_MS);
  const disarm = () => {
    if (firstTokenTimer) clearTimeout(firstTokenTimer);
    firstTokenTimer = null;
  };
  const failed = (err: unknown): never => {
    if (!timedOut) throw err;
    throw new OpenRouterError(
      `OpenRouter ${model} exceeded the ${timedOut} timeout`,
      504,
    );
  };

  try {
    const res = await fetch(`${BASE_URL}/chat/completions`, {
      method: "POST",
      headers: authHeaders(key),
      signal: abort.signal,
      body: JSON.stringify({
        model,
        messages: messages.map(toWire),
        temperature: temperatureFor(role),
        stream: true,
        // The token counts arrive on the last chunk; without this the
        // streamed kinds log null and their cost is invisible.
        usage: { include: true },
        // A reasoning model plans the whole answer before writing a word, and
        // on a streamed call that think is a blank screen — 23.6s of it for a
        // map. Normalised per provider, a no-op on a model that doesn't reason,
        // and `chat` keeps it, so the single-shot fallback is still thought out.
        reasoning: { enabled: false },
      }),
    }).catch(failed);
    if (!res.ok || !res.body) throw await providerError(res);
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buf = "";
    while (true) {
      const { done, value } = await reader.read().catch(failed);
      if (done) return;
      buf += decoder.decode(value, { stream: true });
      const frames = buf.split("\n");
      buf = frames.pop() ?? "";
      for (const frame of frames) {
        const line = frame.trim();
        if (!line.startsWith("data:")) continue;
        const data = line.slice(5).trim();
        if (data === "[DONE]") return;
        let delta: string | undefined;
        let cut = false;
        try {
          const evt = JSON.parse(data) as {
            choices?: Array<{
              delta?: { content?: string; reasoning?: string };
              finish_reason?: string;
            }>;
            usage?: Usage;
          };
          if (evt.usage) onUsage?.(evt.usage);
          cut = evt.choices?.[0]?.finish_reason === "length";
          const chunk = evt.choices?.[0]?.delta;
          // Reasoning is off above, but a provider that ignores the flag must
          // not be killed for thinking: these deltas are never content, yet
          // they prove the model is alive, so they disarm the silence deadline.
          if (chunk?.reasoning) disarm();
          delta = chunk?.content;
        } catch {
          // A malformed SSE frame (rare keep-alive/comment) — skip it.
          continue;
        }
        // Cut off at the output limit: what landed is a prefix, and a prefix
        // that happens to meet a kind's lower bound must never be cached.
        if (cut)
          throw new OpenRouterError(`OpenRouter ${model} hit the output limit`, 502);
        if (!delta) continue;
        // The first token disarms the silence deadline; the total one runs on.
        disarm();
        onFirstToken?.();
        onFirstToken = undefined;
        yield delta;
      }
    }
  } finally {
    disarm();
    clearTimeout(totalTimer);
    // Abandoning the generator — `judgeStream`'s early return on a complete
    // object, `map.ts`'s break on the node bound, a learner closing the tab —
    // must kill the upstream call too. Without this the fetch keeps streaming
    // a completion nobody reads, OpenRouter bills all of it, and the two
    // deadlines that would have stopped it have just been cleared.
    abort.abort();
  }
}

/** One object off a JSON stream: complete and validated, or a partial redraw of
 *  the object currently being written (same `index`, `partial: true`). */
export interface StreamedJson<T> {
  value: T;
  index: number;
  partial: boolean;
}

/** How often a still-being-written object is re-sent. Each redraw carries the
 *  whole object, so per-token frames would cost O(n²) bytes for prose; ~15/s is
 *  past the rate at which a reader perceives text as "appearing". */
const PARTIAL_MS = Number(process.env.OPENROUTER_PARTIAL_MS || 66);

/**
 * Stream a sequence of top-level JSON objects, yielding each as it completes,
 * validated — a wrapping object or array the model added anyway is stepped into
 * rather than waited out (`extractCompleteObjects`). No corrective retry: a
 * validation error mid-stream can't cleanly redo just the bad part, so the
 * caller falls back to the single-shot, retried path. With `opts.partial` the
 * object still being decoded is yielded too, on a timer, as `partial: true` —
 * never counted, never assembled, never cached.
 */
export async function* streamJsonObjectsProgressive<T>(
  messages: ChatMessage[],
  validate: (raw: unknown, index: number) => T,
  opts: {
    label?: string;
    role?: ModelRole;
    partial?: (raw: unknown, index: number) => T | null;
  } = {},
): AsyncGenerator<StreamedJson<T>> {
  const key = apiKey();
  const { label = "unlabeled", role = "content" } = opts;
  const model = modelChain(role)[0];
  const started = Date.now();
  let firstTokenMs: number | null = null;
  let firstObjectMs: number | null = null;
  let buf = "";
  let index = 0;
  let lastPartialAt = 0;
  let usage: Usage | undefined;
  // `finally` rather than `catch`, so exactly one line is emitted however the
  // stream ends — cleanly, on a throw, or because the consumer walked away
  // mid-iteration (which calls the generator's `return`).
  let outcome: StreamOutcome = "abandoned";
  try {
    for await (const delta of chatStreamOnce(
      model,
      messages,
      key,
      role,
      () => (firstTokenMs = Date.now() - started),
      (u) => (usage = u),
    )) {
      buf += delta;
      const { objects, rest } = json.extractCompleteObjects(buf);
      buf = rest;
      for (const value of json.slots(objects, index, label, validate)) {
        firstObjectMs ??= Date.now() - started;
        yield { value, index: index++, partial: false };
      }
      if (!opts.partial || !buf.trim()) continue;
      const now = Date.now();
      if (now - lastPartialAt < PARTIAL_MS) continue;
      lastPartialAt = now;
      const repaired = json.closePartialJson(buf);
      if (repaired === null) continue;
      // A lenient validator that throws on a half-object is a bug in the
      // validator, not a reason to kill a working stream.
      let draft: T | null = null;
      try {
        draft = opts.partial(repaired, index);
      } catch {
        draft = null;
      }
      if (draft !== null) yield { value: draft, index, partial: true };
    }
    // A stream that ends cleanly having produced nothing is a failure, not an
    // empty answer — that is what a model returns when it refuses the prompt
    // shape. Throwing routes it into every caller's `catch`, where the retried
    // single-shot fallback lives; without it the route answered 502 and the
    // documented safety net never fired.
    if (index === 0) throw new OpenRouterError("the model streamed no JSON objects", 502);
    outcome = "ok";
  } catch (err) {
    // The object count in the log line says whether anything usable landed
    // before this; the caller logs the error itself.
    outcome = "stream-fail";
    throw err;
  } finally {
    logStream(label, model, started, firstTokenMs, firstObjectMs, index, outcome, usage);
  }
}

/** Complete objects only — what every kind that renders whole items wants. */
export async function* streamJsonObjects<T>(
  messages: ChatMessage[],
  validate: (raw: unknown, index: number) => T,
  opts: { label?: string; role?: ModelRole } = {},
): AsyncGenerator<T> {
  for await (const item of streamJsonObjectsProgressive(messages, validate, opts))
    if (!item.partial) yield item.value;
}

function logGeneration(
  label: string,
  result: ChatResult | null,
  attempts: number,
  started: number,
  outcome: "ok" | "validation-fail" | "upstream-error",
): void {
  console.log(
    JSON.stringify({
      evt: "generate",
      kind: label,
      model: result?.model ?? null,
      attempts,
      ms: Date.now() - started,
      prompt_tokens: result?.usage?.prompt_tokens ?? null,
      completion_tokens: result?.usage?.completion_tokens ?? null,
      cached_tokens: result?.usage?.prompt_tokens_details?.cached_tokens ?? null,
      outcome,
    }),
  );
}

type StreamOutcome = "ok" | "stream-fail" | "abandoned";

/**
 * The streamed twin of `logGeneration`. Same `evt: "generate"` shape so both
 * paths aggregate together, plus the numbers only a stream has: the first token,
 * the first *renderable object* — what the learner actually waits for, and not
 * the same number when a model wraps its answer — and how many objects made it
 * out. The usage block arrives on the stream's last chunk; a stream that ends
 * before it logs null rather than fabricated counts.
 */
function logStream(
  label: string,
  model: string,
  started: number,
  firstTokenMs: number | null,
  firstObjectMs: number | null,
  objects: number,
  outcome: StreamOutcome,
  usage?: Usage,
): void {
  console.log(
    JSON.stringify({
      evt: "generate",
      kind: label,
      model,
      streamed: true,
      ms: Date.now() - started,
      first_token_ms: firstTokenMs,
      first_object_ms: firstObjectMs,
      objects,
      prompt_tokens: usage?.prompt_tokens ?? null,
      completion_tokens: usage?.completion_tokens ?? null,
      cached_tokens: usage?.prompt_tokens_details?.cached_tokens ?? null,
      outcome,
    }),
  );
}
