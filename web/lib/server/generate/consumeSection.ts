// ---- one section of the reading, off the wire --------------------------------
// The section validator and its half-written twin, apart from how a whole pass
// is generated, checked and streamed (`consume.ts`).

import { arr, fail, filled, obj, str } from "./common";
import { knownIds } from "./spineNote";
import {
  type ConsumeChunk,
  type ConsumeFigure,
  type ConsumePrediction,
  type Spine,
  spineIds,
} from "@/lib/curriculum";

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
export const sectionReader = (spine?: Spine) => {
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
export function draftConsumeSection(raw: unknown, i: number): ConsumeChunk | null {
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
