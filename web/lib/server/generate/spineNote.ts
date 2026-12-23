// ---- the spine, as each phase's prompt reads it -----------------------------
// One ranked inventory feeds every phase (docs/PLAN-FLOW.md §2), but no phase
// reads all of it: `spineNote` renders only the buckets a phase uses, as data
// between tags. What to DO with them is a fixed rule of that phase's own
// prompt, so it sits in the prefix every concept shares and this block, which
// is one concept's, goes last with the rest of what is specific to it.
//
// The ids matter as much as the text: a section, a step or a card that says
// which item it came from is what lets a miss name what was missed. The model
// writes them, so they are always read back through `knownIds`.

import {
  spineBucket,
  type Spine,
  type SpineCase,
  type SpineDigest,
  type SpineEdge,
  type SpineTerm,
} from "@/lib/curriculum";

type SpinePhase = "consume" | "explain" | "perform" | "retain";

type Bucket = "ideas" | "why" | "cases" | "edges" | "traps" | "terms";

const RENDER: Record<Bucket, (s: Spine) => [title: string, lines: string[]]> = {
  ideas: (s: Spine) => [
    "KEY IDEAS, most fundamental first",
    s.ideas.map((x) => `${x.id}: ${x.text}`),
  ],
  why: (s: Spine) => [
    "KEY IDEAS, most fundamental first",
    s.ideas.map((x) => `${x.id}: ${x.text} (if missed: ${x.why})`),
  ],
  cases: (s: Spine) => [
    "SITUATIONS it is used in, most common first",
    s.cases.map((x) => `${x.id}: ${x.situation}`),
  ],
  edges: (s: Spine) => [
    "BOUNDARIES where it bends or fails, costliest first",
    s.edges.map((x) => `${x.id}: ${x.condition} → ${x.whatChanges}`),
  ],
  traps: (s: Spine) => [
    "MISCONCEPTIONS, commonest first",
    s.traps.map(
      (x) => `${x.id}: "${x.belief}" — tempting: ${x.tempting} — in truth: ${x.fix}`,
    ),
  ],
  terms: (s: Spine) => [
    "TERMS and notation, to be used exactly as written",
    s.terms.map((x) => `- ${termLine(x)}`),
  ],
};

/** What each phase reads (plan table, §2). Explain gets no cases on purpose:
 *  C1 is what the learner is about to work in Perform. */
const READS: Record<SpinePhase, Bucket[]> = {
  consume: ["why", "cases", "edges", "traps", "terms"],
  explain: ["ideas", "edges", "traps"],
  perform: ["ideas", "edges", "terms"],
  retain: ["ideas", "edges", "traps", "terms"],
};

const termLine = (t: SpineTerm) =>
  `${t.term}${t.notation ? ` (written ${t.notation})` : ""}: ${t.meaning}`;

/** The spine block for one phase, or "" without one. */
export function spineNote(spine: Spine | undefined, phase: SpinePhase): string {
  if (!spine) return "";
  const blocks = READS[phase].flatMap((key) => {
    const [title, lines] = RENDER[key](spine);
    return lines.length ? [`${title}\n${lines.join("\n")}`] : [];
  });
  return `\nWHAT THIS CONCEPT COMES DOWN TO. An id (K1, E2) is bookkeeping between you and the app: it goes in the fields that ask for ids and never in a sentence the learner reads.\n<spine>\n${blocks.join("\n")}\n</spine>\n`;
}

/** What earlier concepts taught, for `boundaryNote`: their ideas and terms. */
export function digestNote(digests: readonly SpineDigest[]): string {
  const rows = digests.map(
    (d) =>
      `${d.label}${d.map ? ` (on the learner's map "${d.map}")` : ""}: ${d.ideas.join(" · ")}` +
      (d.terms.length ? `\n  terms: ${d.terms.map(termLine).join(" · ")}` : ""),
  );
  return `- Already taught, in full — each concept with the ideas and the terms the learner holds from it:
<already_taught>
${rows.join("\n")}
</already_taught>
  Never teach one of these ideas again. When this concept leans on one, recall it in a single line and go on. Reuse these terms, symbols and method names exactly as written, never a synonym or another letter.`;
}

/** The model's ids, cut to the ones that exist: a string or a list, in any
 *  case, de-duplicated. A tag naming nothing would point a miss at nothing. */
export function knownIds(raw: unknown, known: ReadonlySet<string>): string[] {
  const list = Array.isArray(raw)
    ? raw
    : typeof raw === "string"
      ? raw.split(/[,\s]+/)
      : [];
  const ids = list
    .filter((x): x is string => typeof x === "string")
    .map((x) => x.trim().toUpperCase());
  return [...new Set(ids)].filter((id) => known.has(id));
}

/** The ids in `buckets` that none of `tagged` carries. */
export function uncovered(
  ids: readonly string[],
  tagged: ReadonlyArray<readonly string[] | undefined>,
  buckets: string,
): string[] {
  const seen = new Set(tagged.flatMap((t) => t ?? []));
  return ids.filter((id) => buckets.includes(spineBucket(id) ?? "-") && !seen.has(id));
}

/**
 * Which situation a Perform run is set in: the most common one first, then the
 * next each time it is run again, with a boundary added so that a re-run is
 * never the first case with new numbers. A `concept` is judged at its boundary,
 * so its first run has one too. The boundary moves on only once every
 * situation has been used, so every pair comes up before one repeats.
 */
export function runCase(
  { cases, edges }: Pick<Spine, "cases" | "edges">,
  rerun: number,
  atBoundary: boolean,
): { situation?: SpineCase; edge?: SpineEdge } {
  const n = Math.max(1, cases.length);
  return {
    situation: cases[rerun % n],
    edge:
      rerun > 0 || atBoundary
        ? edges[Math.floor(rerun / n) % Math.max(1, edges.length)]
        : undefined,
  };
}
