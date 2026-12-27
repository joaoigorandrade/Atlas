// ---- kind: consume ---------------------------------------------------------
import { amend, proofread } from "./proof";
import { verifyChunkCheck } from "./verify";
import { arr, fail, obj, user } from "./common";
import { type ConsumeParams, consumeContext } from "./consumePrompt";
import { draftConsumeSection, sectionReader } from "./consumeSection";
import { generateSalvaging } from "./salvage";
import { knownIds, uncovered } from "./spineNote";
import {
  CONSUME_SECTION_BOUNDS,
  ConsumeChunk,
  sectionText,
  type Spine,
  spineIds,
} from "@/lib/curriculum";
import { logWarning } from "@/lib/log";
import { generateJson, streamJsonObjectsProgressive } from "@/lib/server/openrouter";
import { StreamFrame } from "@/lib/server/stream";

/** Images cost money per draw: one `visual` per pass, the first one wins.
 *  Returns a filter that strips the field from every later section. */
export function oneVisual(): (c: ConsumeChunk) => ConsumeChunk {
  let seen = false;
  return (c) => {
    if (!c.example?.visual) return c;
    if (!seen) return ((seen = true), c);
    return { ...c, example: { ...c.example, visual: undefined } };
  };
}

/** A section's identity for spotting a repeat: the model has written the same
 *  section twice in a row (a one-word fix, then the whole thing again), and
 *  each copy validates on its own. */
/** A kicker's leading number when it has one ("2 · Efeito da carga" → "2"):
 *  a model that loops rewrites section 2 under a new title but keeps its number. */
export const sectionKey = (kicker: string) => {
  const k = kicker.trim().toLowerCase();
  return /^(\d+)\s*[·.:\-–]/.exec(k)?.[1] ?? k;
};

/** A pass every screen can render: the shape alone, with `covers` cut to ids
 *  that exist. */
function readConsume(raw: unknown, spine?: Spine): ConsumeChunk[] {
  const root = obj(raw, "payload");
  const chunks = arr(
    root.chunks,
    "chunks",
    CONSUME_SECTION_BOUNDS.min,
    CONSUME_SECTION_BOUNDS.max,
  )
    .map(sectionReader(spine))
    .map(oneVisual());
  const keys = chunks.map((c) => sectionKey(c.kicker));
  if (new Set(keys).size !== keys.length) fail("chunks repeat a section");
  return chunks;
}

/** What a pass owes its spine, as the correction to make — or null. */
function coverageGap(chunks: ConsumeChunk[], raw: unknown, spine?: Spine): string | null {
  if (!spine) return null;
  const known = new Set(spineIds(spine));
  const stray = ((raw as { chunks?: Array<{ covers?: unknown }> }).chunks ?? [])
    .flatMap((c) => (Array.isArray(c?.covers) ? c.covers : []))
    .filter((id) => knownIds([id], known).length === 0);
  const missing = uncovered(
    [...known],
    chunks.map((c) => c.covers),
    "K",
  );
  const problems = [
    ...(missing.length
      ? [
          `no section covers ${missing
            .map((id) => `${id} ("${spine.ideas.find((k) => k.id === id)?.text}")`)
            .join(
              ", ",
            )} — teach it in the section where it belongs and add its id to that section's "covers"`,
        ]
      : []),
    ...(stray.length
      ? [
          `"covers" names ${stray.slice(0, 4).join(", ")}, which the spine does not have — use only ${[...known].join(", ")}`,
        ]
      : []),
  ];
  return problems.length ? problems.join("; ") : null;
}

/** The whole pass, held to its spine: every K taught somewhere, no id made up. */
export function validateConsume(raw: unknown, spine?: Spine): ConsumeChunk[] {
  const chunks = readConsume(raw, spine);
  const gap = coverageGap(chunks, raw, spine);
  if (gap) fail(gap);
  return chunks;
}

export async function generateConsume(params: ConsumeParams): Promise<ConsumeChunk[]> {
  const chunks = await generateSalvaging(
    user(consumeContext(params, false)),
    (raw) => readConsume(raw, params.spine),
    (pass, raw) => coverageGap(pass, raw, params.spine),
    // Unreasoned, like the streamed twin: thinking first tripled the time and
    // ran 10 of 24 background readings into the request timeout.
    { label: "consume", think: false },
  );
  // Each section's check is blind-solved before it is cached (W2.1), and its
  // text read back for errors.
  return Promise.all(
    chunks.map(async (c) => proofSection(params, await verifyChunkCheck(params, c))),
  );
}

/** A section with what a second reader found wrong put right. */
async function proofSection(p: ConsumeParams, c: ConsumeChunk): Promise<ConsumeChunk> {
  return amend(c, await proofread({ ...p, text: sectionText(c) }));
}

/** The section a streamed reading still owes: the key ideas it left out. Perform
 *  and the cards ask for every one, so a gap here is asked and never taught. */
async function owedSection(
  p: ConsumeParams,
  written: readonly ConsumeChunk[],
  missed: readonly string[],
): Promise<ConsumeChunk> {
  const n = written.length + 1;
  const ideas = missed.map(
    (id) => `${id} ("${p.spine?.ideas.find((k) => k.id === id)?.text}")`,
  );
  return generateJson(
    user(`${consumeContext(p, true)}

ALREADY WRITTEN, and on the learner's screen:
${written.map((c) => `- ${c.kicker}: ${c.takeaway}`).join("\n")}
None of them teaches ${ideas.join(", ")}. Write exactly ONE more section, number ${n}, that does, and repeat nothing above. Whatever the size rule says, reply with that one JSON object only.`),
    (raw) => sectionReader(p.spine)(raw, n - 1),
    { label: "consume-topup", think: false },
  );
}

/**
 * Streamed variant: sections render as they're written instead of the
 * learner waiting on all 5. Asks for 5 standalone JSON objects (not one
 * wrapping array, so each is a complete, parseable unit as soon as its
 * closing brace lands) and yields each the moment it validates.
 *
 * It also yields the section currently being written, on a timer
 * (`draftConsumeSection`), so the first screen of a reading is the prose
 * appearing rather than a placeholder standing in for it — the wait used to
 * be the whole of the first section, which is the longest one there is.
 *
 * No corrective retry mid-stream — if the very first section fails to parse
 * or validate (the model ignored the format, a network hiccup), that's
 * indistinguishable from "nothing usable happened yet", so this falls back
 * to the proven, retried `generateConsume` instead of leaving the learner on
 * a stalled stream. A failure *after* at least one section has already
 * streamed out has no clean way to restart in place, so it just surfaces —
 * rare in practice since `generateConsume`'s single-shot path covers the
 * common failure mode (format non-compliance) upstream of this point.
 *
 * A key idea no section covered gets a section of its own at the end
 * (`owedSection`); only if that fails too is the gap logged and left.
 */
const withoutCheck = <T extends { check?: unknown }>(c: T): T => {
  const { check: _held, ...rest } = c;
  return rest as T;
};

export async function* generateConsumeStream(
  params: ConsumeParams,
): AsyncGenerator<StreamFrame> {
  let yielded = 0;
  try {
    const stream = streamJsonObjectsProgressive(
      user(consumeContext(params, true)),
      sectionReader(params.spine),
      { label: "consume-stream", partial: draftConsumeSection },
    );
    // A section lands at once without its check; the check follows at the
    // same index once blind-solved (W2.1), while the next section is written.
    const checked: StreamFrame[] = [];
    const pending: Promise<void>[] = [];
    // The check first, since the learner is asked it before they read; then the
    // section again if reading it back found something wrong.
    const settle = async (i: number, c: ConsumeChunk) => {
      const v = await verifyChunkCheck(params, c);
      if (v.check) checked.push({ p: "chunks", i, v });
      const right = await proofSection(params, v);
      if (right !== v) checked.push({ p: "chunks", i, v: right });
    };
    const capVisual = oneVisual();
    const seen: string[] = [];
    const landed: ConsumeChunk[] = [];
    for await (const chunk of stream) {
      while (checked.length) yield checked.shift()!;
      // Past the cap the payload fails its shape and is never cached, so every
      // learner on this node would pay for the same over-long reading again.
      if (yielded >= CONSUME_SECTION_BOUNDS.max) break;
      // A repeat of a section already sent is dropped, draft and all — a
      // draft of it would sit at the next index with nothing to finish it.
      // A finished repeat means the model started over: nothing after it is sent.
      const key = sectionKey(chunk.value.kicker);
      if (chunk.partial ? seen.some((k) => k.startsWith(key)) : seen.includes(key)) {
        if (chunk.partial) continue;
        break;
      }
      if (chunk.partial) {
        yield { p: "chunks", i: yielded, v: withoutCheck(chunk.value), partial: true };
        continue;
      }
      const i = yielded++;
      seen.push(key);
      chunk.value = capVisual(chunk.value);
      landed.push(chunk.value);
      yield { p: "chunks", i, v: withoutCheck(chunk.value) };
      pending.push(settle(i, chunk.value));
    }
    const missed = params.spine
      ? uncovered(
          spineIds(params.spine),
          landed.map((c) => c.covers),
          "K",
        )
      : [];
    if (missed.length && yielded > 0 && yielded < CONSUME_SECTION_BOUNDS.max)
      try {
        const extra = capVisual(await owedSection(params, landed, missed));
        const i = yielded++;
        yield { p: "chunks", i, v: withoutCheck(extra) };
        pending.push(settle(i, extra));
      } catch (err) {
        logWarning("consume_uncovered", err, {
          topic: params.topic,
          node: params.nodeLabel,
          ids: missed.join(", "),
        });
      }
    await Promise.all(pending);
    while (checked.length) yield checked.shift()!;
    // Too short to be a reading: said out loud, so the learner is offered the
    // rest instead of being told they finished it.
    if (yielded < CONSUME_SECTION_BOUNDS.min)
      throw new Error(`the reading stopped after ${yielded} section(s)`);
  } catch (err) {
    if (yielded > 0) throw err;
    console.error(
      JSON.stringify({
        evt: "consume_stream_fallback",
        error: String(err instanceof Error ? err.message : err).slice(0, 300),
      }),
    );
    const chunks = await generateConsume(params);
    for (const [i, chunk] of chunks.entries()) yield { p: "chunks", i, v: chunk };
  }
}
