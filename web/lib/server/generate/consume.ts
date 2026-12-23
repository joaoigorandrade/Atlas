// ---- kind: consume ---------------------------------------------------------
import { verifyChunkCheck } from "./verify";
import { arr, fail, filled, obj, str, user } from "./common";
import { type ConsumeParams, consumeContext } from "./consumePrompt";
import { generateSalvaging } from "./salvage";
import { knownIds, uncovered } from "./spineNote";
import {
  CONSUME_SECTION_BOUNDS,
  ConsumeChunk,
  ConsumeFigure,
  ConsumePrediction,
  type Spine,
  spineIds,
} from "@/lib/curriculum";
import { logWarning } from "@/lib/log";
import { streamJsonObjectsProgressive } from "@/lib/server/openrouter";
import { StreamFrame } from "@/lib/server/stream";

export function validateFigure(raw: unknown, name: string): ConsumeFigure {
  const f = obj(raw, name);
  const nodes = arr(f.nodes, `${name}.nodes`, 2, 8).map((v, i) => {
    const n = obj(v, `${name}.nodes[${i}]`);
    return {
      id: str(n.id, `${name}.nodes[${i}].id`),
      label: str(n.label, `${name}.nodes[${i}].label`),
    };
  });
  const ids = new Set(nodes.map((n) => n.id));
  if (ids.size !== nodes.length) fail(`${name}.nodes have duplicate ids`);
  const edges = arr(f.edges, `${name}.edges`, 1, 12).map((v, i) => {
    const e = obj(v, `${name}.edges[${i}]`);
    const from = str(e.from, `${name}.edges[${i}].from`);
    const to = str(e.to, `${name}.edges[${i}].to`);
    if (!ids.has(from) || !ids.has(to))
      fail(`${name}.edges[${i}] references a node id that is not in nodes`);
    if (from === to) fail(`${name}.edges[${i}] points a node at itself`);
    return {
      from,
      to,
      label: typeof e.label === "string" && e.label.trim() ? e.label.trim() : undefined,
    };
  });
  return { nodes, edges };
}

/** Fisher-Yates. The answer's slot has to carry no information — see the note
 *  in `validatePrediction`. Not seeded: the shuffle happens once, on the way
 *  into the cache, so the learner sees one stable order either way. */
function shuffle<T>(items: readonly T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** A multiple-choice question with verdict copy — a section's closing check. */
function validatePrediction(raw: unknown, name: string): ConsumePrediction {
  const pred = obj(raw, name);
  const opts = arr(pred.opts, `${name}.opts`, 3, 3).map((o, j) => {
    const opt = obj(o, `${name}.opts[${j}]`);
    return {
      label: filled(opt.label, `${name}.opts[${j}].label`),
      correct: opt.correct === true,
    };
  });
  if (opts.filter((o) => o.correct).length !== 1)
    fail(`${name}.opts must have exactly one correct option`);
  return {
    q: filled(pred.q, `${name}.q`),
    // Shuffled here rather than at either client, because this is the one
    // place both of them go through and because the order is what gets cached:
    // a section shuffled per render would move the options under a learner
    // re-reading it. Measured over the runs already generated, the model put
    // the answer in slot 2 of 3 in 73% of checks and never once in slot 3 —
    // "it's the middle one" was a strictly better strategy than reading.
    opts: shuffle(opts),
    right: filled(pred.right, `${name}.right`),
    wrong: filled(pred.wrong, `${name}.wrong`),
  };
}

/** One section of the reading pass. Every lens a learner can open over it is
 *  its own on-demand generation (see "kind: model" below), so a section
 *  validates — and renders — the moment its own material is written. */
const sectionReader = (spine?: Spine) => {
  const known = new Set(spine ? spineIds(spine) : []);
  return (raw: unknown, i: number): ConsumeChunk => {
    // An id the spine does not have is dropped, never a reason to lose the
    // section: it is a tag, and the prose under it is still the lesson.
    const covers = knownIds((raw as { covers?: unknown } | null)?.covers, known);
    const { id, ...section } = validateConsumeSection(raw, i);
    return { id, ...(covers.length ? { covers } : null), ...section };
  };
};

function validateConsumeSection(raw: unknown, i: number): ConsumeChunk {
  const c = obj(raw, `chunks[${i}]`);
  const ex = obj(c.example, `chunks[${i}].example`);
  // The model omits both together when a section isn't structural — a
  // definition or comparison doesn't get an invented box-and-arrow graph.
  const hasFigure = c.figure != null;
  return {
    id: `c${i + 1}`,
    kicker: str(c.kicker, `chunks[${i}].kicker`),
    terms: arr(c.terms ?? [], `chunks[${i}].terms`, 0, 3).map((t, j) => {
      const term = obj(t, `chunks[${i}].terms[${j}]`);
      return {
        t: str(term.t, `chunks[${i}].terms[${j}].t`),
        d: filled(term.d, `chunks[${i}].terms[${j}].d`),
      };
    }),
    // Empty paragraphs are dropped before the bound, not rejected by it. A
    // trailing "" carries nothing, and `str` throwing on it cost the whole
    // section — the most expensive unit this generator produces — over a
    // blank the learner would never have seen. The 2-5 bound then applies to
    // real paragraphs, so a section that is genuinely too thin still fails.
    body: arr(
      Array.isArray(c.body)
        ? c.body.filter((p) => typeof p !== "string" || p.trim())
        : c.body,
      `chunks[${i}].body`,
      2,
      5,
    ).map((p, j) => filled(p, `chunks[${i}].body[${j}]`)),
    example: {
      title: str(ex.title, `chunks[${i}].example.title`),
      steps: arr(ex.steps, `chunks[${i}].example.steps`, 2, 6).map((s, j) =>
        filled(s, `chunks[${i}].example.steps[${j}]`),
      ),
      visual: ex.visual ? str(ex.visual, `chunks[${i}].example.visual`) : undefined,
    },
    takeaway: filled(c.takeaway, `chunks[${i}].takeaway`),
    // Optional on purpose: the shape tells the model never to invent a work,
    // so it must be able to omit rather than fabricate one per section.
    cite: c.cite ? str(c.cite, `chunks[${i}].cite`) : undefined,
    diagram: hasFigure ? str(c.diagram, `chunks[${i}].diagram`) : undefined,
    figure: hasFigure ? validateFigure(c.figure, `chunks[${i}].figure`) : undefined,
    ask: filled(c.ask, `chunks[${i}].ask`),
    // The comprehension check that closes every section — a receipt for
    // reading it. Consume reads; anything the model volunteers before the
    // prose is dropped.
    check: validatePrediction(c.check, `chunks[${i}].check`),
  };
}

/**
 * A section as it is being written — the kicker and the paragraphs so far, and
 * nothing that gates.
 *
 * The shape is written in order (kicker → takeaway → terms → body → example →
 * check), so a redraw is prose with a truncated last paragraph and no material
 * past it — the takeaway the model has already written is held back with the
 * rest. Everything that *acts* is left out on purpose: half a worked example
 * teaches nothing, and half a check has options nobody can answer.
 *
 * The empty `takeaway` is how a reader tells a draft from a section: every
 * validated section carries one (`str` rejects an empty string), so no extra
 * flag has to ride along on the wire or through the cache.
 */
function draftConsumeSection(raw: unknown, i: number): ConsumeChunk | null {
  const c = raw as { kicker?: unknown; body?: unknown };
  const kicker = typeof c?.kicker === "string" ? c.kicker : "";
  const body = (Array.isArray(c?.body) ? c.body : []).filter(
    (p): p is string => typeof p === "string" && p.trim() !== "",
  );
  if (!kicker.trim() && body.length === 0) return null;
  // Cast because a draft is deliberately missing the fields a whole section
  // must have — it is only ever rendered, never validated, assembled or cached.
  return {
    id: `c${i + 1}`,
    kicker,
    terms: [],
    body,
    takeaway: "",
    ask: "",
  } as unknown as ConsumeChunk;
}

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
    { label: "consume" },
  );
  // Each section's check is blind-solved before it is cached (W2.1).
  return Promise.all(chunks.map((c) => verifyChunkCheck(params, c)));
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
 * For the same reason a key idea no section covers is only logged here
 * (`consume_uncovered`): the sections are already on screen and paid for, and
 * the cards and the exam still ask the missing idea.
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
    const capVisual = oneVisual();
    const seen: string[] = [];
    const covered: ConsumeChunk["covers"][] = [];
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
      covered.push(chunk.value.covers);
      chunk.value = capVisual(chunk.value);
      yield { p: "chunks", i, v: withoutCheck(chunk.value) };
      if (chunk.value.check)
        pending.push(
          verifyChunkCheck(params, chunk.value).then((v) => {
            if (v.check) checked.push({ p: "chunks", i, v });
          }),
        );
    }
    const missed = params.spine && uncovered(spineIds(params.spine), covered, "K");
    if (missed?.length)
      logWarning("consume_uncovered", missed.join(", "), {
        topic: params.topic,
        node: params.nodeLabel,
      });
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
