// ---- kind: spine ------------------------------------------------------------
// One ranked inventory per concept-level (docs/PLAN-FLOW.md §2): the key ideas
// that must be known, the situations a practitioner meets most, the boundaries
// where the rule bends, the misconceptions commonest first, and the terms every
// phase must reuse verbatim. Data, not an engine — phases read it; the exam
// already writes one question per item and tags it with the item's id, so a
// miss names what was missed.
//
// Ids are stamped here, never trusted from the model: K1…, C1…, E1…, M1… in the
// order written, which the prompt asks to be most important / most common
// first. ponytail: the plan's Jev re-rank of over-generated candidates is not
// in yet — the model's own order stands in, which is the plan's fallback too.

import type {
  Domain,
  NodeKind,
  Spine,
  SpineCase,
  SpineEdge,
  SpineIdea,
  SpineTerm,
  SpineTrap,
} from "@/lib/curriculum";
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

/** How many of each bucket a spine holds — the plan's bands. */
export const SPINE_BOUNDS = {
  ideas: { min: 3, max: 6 },
  cases: { min: 2, max: 4 },
  edges: { min: 2, max: 4 },
  traps: { min: 1, max: 3 },
  terms: { min: 0, max: 5 },
} as const;

export interface SpineParams extends Boundary {
  topic: string;
  nodeId: string;
  nodeLabel: string;
  language?: Language;
  nodeKind?: NodeKind;
  domain?: Domain;
  /** 1 for the concept itself; 2-3 for a deeper level of it. */
  level?: 1 | 2 | 3;
}

export function validateSpine(nodeId: string, level: 1 | 2 | 3) {
  return (raw: unknown): Spine => {
    const root = obj(raw, "payload");
    const text = (o: Record<string, unknown>, key: string, at: string) =>
      rejectEcho(filled(o[key], `${at}.${key}`), `${at}.${key}`);
    const bucket = <T>(
      key: keyof typeof SPINE_BOUNDS,
      read: (o: Record<string, unknown>, at: string, i: number) => T,
    ): T[] => {
      const { min, max } = SPINE_BOUNDS[key];
      // `terms` may be absent: a concept with no vocabulary of its own has none.
      if (min === 0 && root[key] === undefined) return [];
      return arr(root[key], key, min, max).map((x, i) =>
        read(obj(x, `${key}[${i}]`), `${key}[${i}]`, i),
      );
    };
    const ideas = bucket<SpineIdea>("ideas", (o, at, i) => ({
      id: `K${i + 1}`,
      text: text(o, "text", at),
      why: text(o, "why", at),
    }));
    const cases = bucket<SpineCase>("cases", (o, at, i) => ({
      id: `C${i + 1}`,
      situation: text(o, "situation", at),
      frequency: i + 1,
    }));
    const edges = bucket<SpineEdge>("edges", (o, at, i) => ({
      id: `E${i + 1}`,
      condition: text(o, "condition", at),
      whatChanges: text(o, "whatChanges", at),
    }));
    const traps = bucket<SpineTrap>("traps", (o, at, i) => ({
      id: `M${i + 1}`,
      belief: text(o, "belief", at),
      tempting: text(o, "tempting", at),
      fix: text(o, "fix", at),
    }));
    const terms = bucket<SpineTerm>("terms", (o, at) => {
      const notation = typeof o.notation === "string" ? o.notation.trim() : "";
      return {
        term: str(o.term, `${at}.term`),
        meaning: text(o, "meaning", at),
        ...(notation ? { notation } : null),
      };
    });
    return { nodeId, level, ideas, cases, edges, traps, terms };
  };
}

const LEVEL_NOTE: Record<2 | 3, string> = {
  2: "LEVEL II: this is a deeper pass over a concept the learner has already learned at its basic level. Its ideas go beyond the basics, and its cases and edges are rarer and harder than a first course would use.",
  3: "LEVEL III: the expert pass over a concept learned twice already. Ideas a specialist relies on, cases from advanced practice, and edges where experts themselves slip.",
};

/**
 * The prompt asks for each bucket ranked, so the stamped ids carry the rank:
 * K1 is the idea everything else rests on, C1 the situation met most often,
 * M1 the commonest mistake. Every phase and the exam key on those ids.
 */
export async function generateSpine(params: SpineParams): Promise<Spine> {
  const { topic, nodeLabel, language = "en", level = 1 } = params;
  const b = SPINE_BOUNDS;
  return generateJson(
    user(
      `Write the SPINE of one concept: the ranked inventory a course on it must cover. Every later lesson, exercise, flashcard and exam question on this concept is built from it, so be specific to the concept — nothing a reader could say of any topic.

- "ideas": ${b.ideas.min}-${b.ideas.max} things that MUST be known, most fundamental first. "text" states the idea in one sentence; "why" says what goes wrong for someone who does not know it.
- "cases": ${b.cases.min}-${b.cases.max} real situations where someone USES this concept, the one a practitioner meets most often first. "situation" is concrete: who, doing what, with what at stake — never "in many fields".
- "edges": ${b.edges.min}-${b.edges.max} boundaries where the rule bends or stops holding, costliest-to-miss first. "condition" is when it happens; "whatChanges" is what is true instead.
- "traps": ${b.traps.min}-${b.traps.max} misconceptions, commonest first. "belief" is the wrong idea as a learner holds it; "tempting" is the true thing it grows out of; "fix" is the one sentence that corrects it.
- "terms": ${b.terms.min}-${b.terms.max} words, symbols or method names a learner must use exactly, each with its "meaning" and, where it has one, the "notation" every lesson must reuse verbatim.

Return JSON:
{
  "ideas": [{ "text": "…", "why": "…" }],
  "cases": [{ "situation": "…" }],
  "edges": [{ "condition": "…", "whatChanges": "…" }],
  "traps": [{ "belief": "…", "tempting": "…", "fix": "…" }],
  "terms": [{ "term": "…", "meaning": "…", "notation": "…" }]
}
Order is meaning: the first item of each list is the most important or most common one.

THIS CONCEPT: "${nodeLabel}", within "${topic}".${params.nodeKind ? ` It is a ${params.nodeKind}.` : ""}
${level > 1 ? LEVEL_NOTE[level as 2 | 3] + "\n" : ""}${boundaryNote(params)}${languageNote(language)}`,
    ),
    validateSpine(params.nodeId, level),
    { label: "spine" },
  );
}
