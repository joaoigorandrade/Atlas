// What one model call cost and how it ended — the shapes `openrouter.ts`
// reads off a reply, and the one structured log line per call (#19). Split
// from the client because it changes for a different reason: what is
// measured, not how a call is made.

import { modelUsageRow, recordUsage } from "./usageLog";

export interface Usage {
  prompt_tokens?: number;
  completion_tokens?: number;
  prompt_tokens_details?: { cached_tokens?: number };
  /** What OpenRouter billed for the call, in USD — present when the request
   *  asked for `usage: { include: true }`. */
  cost?: number;
  /** OpenRouter's generation id. Every stream frame carries it, so a stream cut
   *  off before its usage chunk can still be priced later (`priceCutStreams`). */
  id?: string;
}

/** The part of a stream frame that says what the call cost. */
export type UsageFrame = { id?: string; usage?: Usage };

export interface ChatResult {
  content: string;
  model: string;
  usage?: Usage;
  /** The reply stopped at the output-token limit (`finish_reason: "length"`):
   *  its JSON is cut off, and no corrective prompt can fix that. */
  truncated?: boolean;
}

/** The output cap for a retry after a cut-off reply: twice what the cut one
 *  spent, within what every model in the chain accepts. */
export const raisedCap = (cut: ChatResult): number =>
  Math.min(32_768, Math.max(8_192, 2 * (cut.usage?.completion_tokens ?? 0)));

export function logGeneration(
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
  recordUsage(
    modelUsageRow(
      label,
      result?.model ?? null,
      outcome,
      Date.now() - started,
      result?.usage,
    ),
  );
}

export type StreamOutcome = "ok" | "stream-fail" | "abandoned";

/**
 * The streamed twin of `logGeneration`. Same `evt: "generate"` shape so both
 * paths aggregate together, plus the numbers only a stream has: the first token,
 * the first *renderable object* — what the learner actually waits for, and not
 * the same number when a model wraps its answer — and how many objects made it
 * out. The usage block arrives on the stream's last chunk; a stream that ends
 * before it logs null rather than fabricated counts.
 */
export function logStream(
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
  recordUsage(modelUsageRow(label, model, outcome, Date.now() - started, usage));
}
