// ---- kind: spine ------------------------------------------------------------
// One ranked inventory per concept-level (docs/PLAN-FLOW.md §2): the key ideas
// that must be known, the situations a practitioner meets most, the boundaries
// where the rule bends, the misconceptions commonest first, and the terms every
// phase must reuse verbatim. Data, not an engine — phases read it; the exam
// already writes one question per item and tags it with the item's id, so a
// miss names what was missed.
//
// The writer over-generates and `rankSpine` orders each bucket; the top of it is
// kept. Ids are stamped last, never trusted from the model: K1…, C1…, E1…, M1…
// carry the rank, so K1 is the idea everything else rests on.

import type { Domain, NodeKind, Spine, SpineItem } from "@/lib/curriculum";
import type { Language } from "@/lib/i18n";
import { generateJson } from "@/lib/server/openrouter";
import {
  type Boundary,
  arr,
  boundaryNote,
  filled,
  languageNote,
  obj,
  rejectEcho,
  str,
  user,
} from "./common";
import { verifiedLines } from "./proof";
import { rankSpine, type SpineCandidates } from "./spineRank";

/** How many of each bucket a spine holds — the plan's bands. */
export const SPINE_BOUNDS = {
  ideas: { min: 3, max: 6 },
  cases: { min: 2, max: 4 },
  edges: { min: 2, max: 4 },
  traps: { min: 1, max: 3 },
  terms: { min: 0, max: 5 },
} as const;

/** How many candidates the writer is asked for, before the ranking. */
export const SPINE_CANDIDATES = { ideas: 8, cases: 8, edges: 8, traps: 5 } as const;
/** Past this a bucket is a dump, not a list. */
const MOST = 12;

export interface SpineParams extends Boundary {
  topic: string;
  nodeId: string;
  nodeLabel: string;
  language?: Language;
  nodeKind?: NodeKind;
  domain?: Domain;
  /** 1 for the concept itself; 2-3 for a deeper level of it. */
  level?: 1 | 2 | 3;
  /** What the levels below this one already taught, by their spines. */
  taught?: SpineItem[];
}

/** Everything written, checked. More than a bucket keeps is expected; fewer
 *  than its floor is a spine with a hole in it. */
export function validateCandidates(raw: unknown): SpineCandidates {
  const root = obj(raw, "payload");
  const text = (o: Record<string, unknown>, key: string, at: string) =>
    rejectEcho(filled(o[key], `${at}.${key}`), `${at}.${key}`);
  const bucket = <T>(
    key: keyof typeof SPINE_BOUNDS,
    read: (o: Record<string, unknown>, at: string) => T,
  ): T[] => {
    const { min } = SPINE_BOUNDS[key];
    // `terms` may be absent: a concept with no vocabulary of its own has none.
    if (min === 0 && root[key] === undefined) return [];
    return arr(root[key], key, min, MOST).map((x, i) =>
      read(obj(x, `${key}[${i}]`), `${key}[${i}]`),
    );
  };
  return {
    ideas: bucket("ideas", (o, at) => ({
      text: text(o, "text", at),
      why: text(o, "why", at),
    })),
    cases: bucket("cases", (o, at) => ({ situation: text(o, "situation", at) })),
    edges: bucket("edges", (o, at) => ({
      condition: text(o, "condition", at),
      whatChanges: text(o, "whatChanges", at),
    })),
    traps: bucket("traps", (o, at) => ({
      belief: text(o, "belief", at),
      tempting: text(o, "tempting", at),
      fix: text(o, "fix", at),
    })),
    terms: bucket("terms", (o, at) => {
      const notation = typeof o.notation === "string" ? o.notation.trim() : "";
      return {
        term: str(o.term, `${at}.term`),
        meaning: text(o, "meaning", at),
        ...(notation ? { notation } : null),
      };
    }),
  };
}

/** Ranked candidates as a spine: the top of each bucket, ids in rank order. */
export function stampSpine(nodeId: string, level: 1 | 2 | 3, c: SpineCandidates): Spine {
  const top = <T>(key: keyof typeof SPINE_BOUNDS, xs: T[]) =>
    xs.slice(0, SPINE_BOUNDS[key].max);
  return {
    nodeId,
    level,
    ideas: top("ideas", c.ideas).map((x, i) => ({ id: `K${i + 1}`, ...x })),
    cases: top("cases", c.cases).map((x, i) => ({
      id: `C${i + 1}`,
      ...x,
      frequency: i + 1,
    })),
    edges: top("edges", c.edges).map((x, i) => ({ id: `E${i + 1}`, ...x })),
    traps: top("traps", c.traps).map((x, i) => ({ id: `M${i + 1}`, ...x })),
    terms: top("terms", c.terms),
  };
}

export const validateSpine =
  (nodeId: string, level: 1 | 2 | 3) =>
  (raw: unknown): Spine =>
    stampSpine(nodeId, level, validateCandidates(raw));

const LEVEL_NOTE: Record<2 | 3, string> = {
  2: "LEVEL II: this is a deeper pass over a concept the learner has already learned at its basic level. Its ideas go beyond the basics, and its cases and edges are rarer and harder than a first course would use.",
  3: "LEVEL III: the expert pass over a concept learned twice already. Ideas a specialist relies on, cases from advanced practice, and edges where experts themselves slip.",
};

const taughtNote = (taught: SpineItem[]) =>
  `ALREADY TAUGHT at the level below — the learner knows every line of this. Never repeat one, reword one, or write a harder case of one; start where it stops:
${taught.map((i) => `- ${i.text}`).join("\n")}
`;

export function spinePrompt(params: SpineParams): string {
  const { topic, nodeLabel, language = "en", level = 1, taught = [] } = params;
  const n = SPINE_CANDIDATES;
  return `Write the SPINE of one concept: the inventory a course on it must cover. The lesson, the exercise, the flashcards and the exam on this concept are all built from it, one item at a time. Whatever is missing here is never taught; whatever is vague here is taught vaguely. Write MORE than will be kept — a separate step ranks each list and keeps the top.

THIS CONCEPT: "${nodeLabel}", within "${topic}".${params.nodeKind ? ` It is a ${params.nodeKind}.` : ""}
${level > 1 ? LEVEL_NOTE[level as 2 | 3] + "\n" : ""}${taught.length ? taughtNote(taught) : ""}
THE LISTS — each written best first:

- "ideas" (${n.ideas}): what someone must KNOW to use this concept at all. "text" is one sentence that states the thing itself — a claim that could be false, not a heading. "why" is the concrete mistake made by someone who does not know it.
  Bad: "Understanding the role of the determinant is important." (says nothing)
  Good: "The determinant is the factor by which the map scales area, so it is 0 exactly when the map flattens the plane onto a line."
- "cases" (${n.cases}): real situations where someone USES it. "situation" names who, what they have in hand, and what they must decide or produce. Each one a different kind of job, not one job with new numbers.
  Bad: "Engineers use it in many fields."
  Good: "A game programmer has a sprite's rotation and its scale as two matrices and must decide which one to multiply first."
- "edges" (${n.edges}): where the rule bends, stops holding, or gives an answer that looks right and is not. "condition" is what you would SEE in the problem; "whatChanges" is what is true instead, and what to do then.
  Bad: "Special cases may behave differently."
  Good: condition "The two rows are multiples of each other", whatChanges "There is no inverse: the system has no solution or infinitely many, so compare the right-hand sides instead of solving."
- "traps" (${n.traps}): what learners wrongly believe. "belief" in the learner's own words, stated as if true; "tempting" is the true thing it grows out of; "fix" is the one sentence that corrects it by naming the difference.
  Bad: belief "Confusing the formula."
  Good: belief "AB and BA are the same, order is just style", tempting "Numbers multiply in either order", fix "Each matrix is a step, and turning then stretching is not stretching then turning."
- "terms" (${SPINE_BOUNDS.terms.min}-${SPINE_BOUNDS.terms.max}): the words, symbols and method names every later lesson must use EXACTLY as written here, so one thing never gets two names. "meaning" in plain words; "notation" only where a symbol exists, written the one way it will always be written. Only terms this concept introduces — none it inherits from earlier ones. Use the established name in the output language, the one its textbooks print ("a priori", say), never a literal translation or a name of your own.

RULES:
- The examples above show the level of detail, for another concept. Never reuse their content.
- Test every line: with the concept's name removed, could it sit on another concept's spine? Then rewrite it until it cannot.
- One fact, one place. An edge is not an idea restated with "unless"; a trap is not an idea negated; a case is not an example of an edge. If two lines would be tested by the same question, keep the sharper one and write a different one.
- Every case is DECIDED by this concept's own ideas: someone who knows only the "ideas" above can work it. One that also needs another concept's method or a specialist's fact is another concept's case.
- Only what you are sure is true. Never invent a figure, a date, a name or a source.
- A list that honestly runs out may be shorter, never below ${SPINE_BOUNDS.ideas.min} ideas, ${SPINE_BOUNDS.cases.min} cases, ${SPINE_BOUNDS.edges.min} edges, ${SPINE_BOUNDS.traps.min} trap. Padding is worse than a short list.
${boundaryNote(params)}${params.locale ? "This IS the spine: state such figures where the concept needs them, and only ones you are sure of. Each line is then checked against the source.\n" : ""}
Return JSON:
{
  "ideas": [{ "text": "…", "why": "…" }],
  "cases": [{ "situation": "…" }],
  "edges": [{ "condition": "…", "whatChanges": "…" }],
  "traps": [{ "belief": "…", "tempting": "…", "fix": "…" }],
  "terms": [{ "term": "…", "meaning": "…", "notation": "…" }]
}${languageNote(language)}`;
}

export async function generateSpine(params: SpineParams): Promise<Spine> {
  const { topic, nodeLabel, nodeId, level = 1 } = params;
  const written = await generateJson(user(spinePrompt(params)), validateCandidates, {
    label: "spine",
    // Every phase of the concept waits on this, and reasoning was two thirds of
    // its 33–52s in production. The order is Jev's to decide, not the writer's.
    think: false,
  });
  // Where a law or a standard decides what is right, no line is taught that a
  // source does not confirm; one short of its floor throws, and there is no spine.
  const { locale } = params;
  const sound = locale
    ? validateCandidates(await verifiedLines({ topic, nodeLabel, locale }, written))
    : written;
  return stampSpine(nodeId, level, await rankSpine({ topic, nodeLabel, level }, sound));
}
