// The Consume prompt: the words the reading is asked for, kept apart from the
// validation and streaming in `consume.ts` — the two change for different
// reasons, the same split as `mapPrompt.ts` from `map.ts`.

import { cellNote, consumeBand } from "./cellNote";
import {
  type Boundary,
  GIVENS_NOTE,
  boundaryNote,
  domainNote,
  interestNote,
  kindNote,
  languageNote,
  lensNote,
  sizeRule,
} from "./common";
import { CONSUME_SECTION_EXAMPLE, consumeSectionShape } from "./shapes";
import { spineNote } from "./spineNote";
import type { Cell, Domain, NodeKind } from "@/lib/curriculum";
import type { Language } from "@/lib/i18n";

export interface ConsumeParams extends Boundary {
  nodeKind?: NodeKind;
  domain?: Domain;
  /** The node's cell — `cellNote`; server-stamped, never from a client. */
  cell?: Cell;
  topic: string;
  nodeLabel: string;
  prereqLabels: string[];
  interests: string;
  language?: Language;
}

/** What to do with a spine — a fixed rule, so it belongs to the shared prefix;
 *  the spine itself (`spineNote`) goes last with the concept. */
const SPINE_RULES = `THE OUTLINE. This concept comes with a <spine>, at the end: what the whole course on it is built from. It is your outline, not text to quote.
- Teach every key idea (K) in some section, in full; ideas that need each other share one. "covers" lists the ids the section actually TEACHES — a K its takeaway or body establishes, the C its example is set in, the E or M it settles — never one it only mentions. A K that is in no section's "covers" is a hole in the reading.
- Set the worked examples in the situations: the first example in C1, the next in C2, with values of your own.
- In the section that teaches a boundary (E), ask the check there: a case where the rule bends. At least one check sits on an E.
- Refute M1, going after what makes it tempting; a later M gets a sentence, if that.

`;

/** The whole Consume prompt: the fixed rules first and the shape after them, so
 *  they are a prefix every reading shares; this concept, its notes, its
 *  neighbours and its spine last. */
export function consumeContext(params: ConsumeParams, streamed: boolean): string {
  const { topic, nodeLabel, prereqLabels, interests, spine } = params;
  const shape = consumeSectionShape(!!spine);
  // A fact is two sections whatever its cell: the fact, and where it turns up.
  const band =
    params.nodeKind === "fact"
      ? { min: 2, max: 2 }
      : consumeBand(params.cell, spine?.ideas.length);
  return `Write the Consume pass — the first reading — for one concept. The concept, its topic and what the learner already knows are given at the end, under THIS CONCEPT. One learner reads this alone. It is where they are taught; the testing happens in later phases.

HOW THE LEARNER MEETS EACH SECTION — write for this sequence:
1. Before reading it, they answer the section's check from memory, first in their own words. If they get it right, the section collapses to its takeaway and they move on, so the check must test the section's central idea, and the takeaway alone must carry that idea completely for someone who already knew it.
2. Otherwise they read it — the terms, the prose, the worked example — and answer the same check again. Continuing is gated on it.

WHAT THE READING IS FOR. Its first paragraph says what the concept is FOR — the problem it solves for someone — before how it works. Spend the words on using it correctly: when to reach for it, how to apply it, the mistake people make applying it. A derivation belongs only where using the concept depends on knowing when it holds, and wherever the concept is quantitative, the simplest calculation that shows the idea belongs in.

${spine ? SPINE_RULES : ""}WRITE EACH SECTION'S FIELDS IN THIS ORDER:
- "takeaway" first: the one idea this section exists to teach, as a sentence precise enough to act on — a rule, a condition, a relation or a quantity, never a slogan. Everything after it serves it.
- "terms": only the terms the prose below uses that the learner does not already have, each defined in one line. An abbreviation, a trade word or a technical term the learner was never taught ("RCD", "impedance", "downstream") is always one of these, or is said in plain words where it first appears — in the first section above all, and in its check. None is a fine answer.
- "body": 2-5 paragraphs of 3-6 sentences, each paragraph with one job: the problem or question the idea answers, then a concrete case, then the general statement, then the mechanism — why it works, not only that it does. Real values and real cases throughout. No restating the kicker, no "it can be shown that", no bullet-point skeletons, and no paragraph that repeats the one before it.
- "example": one worked case, with real values, that applies this section's takeaway. Lead every step with a bold label of 1-3 words naming what the step is for, a colon, then the actual work ("**Set up:** …"), so the learner sees the moves and not only the result.
- "example.visual": write it in exactly ONE section of the pass whenever any worked case is spatial — a circuit, a geometry construction, a force diagram, a wiring, earthing or piping scheme, a molecule, a joint to cut, a graph to sketch. Pick the section whose example most needs the picture. It is an image prompt, in English (the one English field in the pass), describing exactly that setup with the example's own values: every part and how it connects, and every label a short tag quoted exactly as the example writes it — its language and its number format ("R1 = 4 Ω", "1,5 V", "A"). If no example in the pass is spatial, omit it everywhere.
- "diagram" and "figure", together: only for a process, a hierarchy or a causal relationship, drawn as its stages and what passes between them. Omit both for anything else — never invent boxes to fill the slot.
- "ask": the question a learner is most likely left with after this section, phrased as they would ask it. It is offered as a suggestion when they highlight a passage to ask about.
- "check": answerable by someone who understood THIS section's takeaway, and not by someone who only knows the topic in general. It is asked before the section, as an open question, so it must stand alone: ask for something they can say in a phrase, never "which of the following", and never point at the material ("in the example", "as shown above"). Its case and values are NEW — never the worked example's.
  · "work" first: solve your own question from its givens before writing any option. The learner never sees it.
  · Three options within a few words of the same length and equally specific, so the longest or most qualified one is never the answer. Exactly one matches your work; each wrong one is where a named mistake leads — a step skipped, two ideas swapped, the misconception if this section is where it bites. They are shuffled afterwards: never refer to one by its position.
  · "right": one line that confirms the answer and gives its reason, since a learner who guessed should still leave with it. "wrong": one line that settles BOTH wrong options — a clause each, naming the misreading behind it — with no new material.
- "cite": optional. One real, well-known work to read next on this — title and author, or a named lecture series. Only a work you are certain exists, never with a page, section or chapter number. Omit the field otherwise.
${GIVENS_NOTE}

ACROSS THE WHOLE PASS:
- Build in this order: what it is → why it works or where it comes from → how it behaves → where it breaks or is misused → where it leads. That is the order of the beats, not a list of sections: a small concept covers several beats inside one section.
- Correct the common misconception as a refutation, once, in the section where it bites: state the wrong idea the way a learner would hold it, say plainly that it is wrong, say what true thing makes it tempting, then show the case where it fails.
- Every section teaches something no other section does. When the concept is covered, stop.
- Nothing is used before it is shown. Every formula, rule, date or value a section relies on is derived there, taught by a concept the learner already knows, or stated outright as a reference fact with one sentence on where it comes from. Never "use the known pair" or "look it up".
- Every comparison holds between the numbers it names: before writing "above", "far below" or "twice", put the two side by side.
- When you use an analogy, say in a clause where it stops holding.

${
  streamed
    ? `Write the sections as SEPARATE top-level JSON objects, one after another
— NOT wrapped in an array or a {"chunks": [...]} object, no markdown fences,
no numbering, no commentary before/after/between them. Stop after the last
section: never start over or rewrite a section already written. Each object has
this shape:
${shape}`
    : `Return JSON:
{
  "chunks": [${shape}, ...]   // as many sections as the concept earns
}`
}

${CONSUME_SECTION_EXAMPLE}

THIS CONCEPT: "${nodeLabel}", within the topic "${topic}".
The learner already knows: ${prereqLabels.join(", ") || "nothing yet — this is a foundation"}.
${sizeRule({
  unit: "sections",
  ...band,
  atMin: spine
    ? "key ideas that lean on each other and are taught together"
    : "a concept with one mechanism and one way to get it wrong",
  atMax: spine
    ? "key ideas that each need their own case to land"
    : "a concept with several genuinely separate moving parts",
})}
${interestNote(interests)}
${boundaryNote(params)}${lensNote(params)}${kindNote(params.nodeKind, "consume")}${domainNote(params.domain, "consume")}${cellNote(params.cell, "consume")}
${spineNote(spine, "consume")}
Where a note about this concept differs from the general rules above, the note wins — and where two notes differ, the domain note wins.${languageNote(params.language)}`;
}
