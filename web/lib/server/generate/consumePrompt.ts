// The Consume prompt: the words the reading is asked for, kept apart from the
// validation and streaming in `consume.ts` — the two change for different
// reasons, the same split as `mapPrompt.ts` from `map.ts`.

import { cellNote, consumeBand } from "./cellNote";
import {
  type Boundary,
  boundaryNote,
  domainNote,
  interestNote,
  kindNote,
  lensNote,
  sizeRule,
} from "./common";
import type { Cell, Domain, NodeKind } from "@/lib/curriculum";
import type { Language } from "@/lib/i18n";

/** The whole Consume prompt but its language line: the fixed rules first and
 *  `format` (the single-shot or the streamed shape) after them, so they are a
 *  prefix every reading shares; this concept, its notes and its neighbours
 *  last. */
export function consumeContext(
  params: Boundary & {
    nodeKind?: NodeKind;
    domain?: Domain;
    /** The node's cell — `cellNote`; server-stamped, never from a client. */
    cell?: Cell;
    topic: string;
    nodeLabel: string;
    prereqLabels: string[];
    interests: string;
    language?: Language;
  },
  format: string,
): string {
  const { topic, nodeLabel, prereqLabels, interests } = params;
  return `Write the Consume pass — the first reading — for one concept. The concept, its topic and what the learner already knows are given at the end, under THIS CONCEPT.

WHO YOU ARE WRITING FOR. One learner, reading on their own. Write to them as "you", in plain, conversational sentences: a knowledgeable tutor explaining at a table, not a textbook. This is the phase where they are taught; the testing happens in later phases.

HOW THE LEARNER MEETS EACH SECTION — write for this sequence:
1. Before reading it, they answer the section's check from memory, first in their own words. If they get it right, the section collapses to its takeaway and they move on, so the check must test the section's central idea, and the takeaway alone must carry that idea completely for someone who already knew it.
2. Otherwise they read it — the terms, the prose, the worked example — and answer the same check again. Continuing is gated on it.

WHAT THE READING IS FOR. Its first paragraph says what the concept is FOR — the problem it solves for someone, in plain words — before how it works. Spend the words on using it correctly: when to reach for it, how to apply it, the mistake people make applying it. A derivation belongs only where using the concept depends on knowing when it holds, and wherever the concept is quantitative, the simplest calculation that shows the idea belongs in.

WRITE EACH SECTION'S FIELDS IN THIS ORDER:
- "takeaway" first: the one idea this section exists to teach, as a sentence precise enough to act on — a rule, a condition, a relation or a quantity, never a slogan. Everything after it serves it.
- "terms": only the terms the prose below uses that the learner does not already have, each defined in one line, before the paragraph that first uses it. None is a fine answer.
- "body": 2-5 paragraphs of 3-6 sentences, each paragraph with one job. Open on the problem or question the idea answers; give a concrete case before the general statement; then the mechanism — why it works, not only that it does. Real numbers and real cases throughout. No restating the kicker, no "it can be shown that", no bullet-point skeletons, and no paragraph that repeats the one before it.
- "example": one worked case, with real values, that applies this section's takeaway. Lead every step with a bold label of 1-3 words naming what the step is for, a colon, then the actual work ("**Set up:** …", "**Check:** …"), so the learner sees the moves and not only the result.
- "example.visual": write it in exactly ONE section of the pass whenever any worked case is spatial — an electric circuit, a geometry construction, a free-body or force diagram, a molecule, a graph to sketch. Pick the section whose example most needs the picture. It is an image prompt, in English (the one English field in the pass), describing exactly that setup with the example's own values: every component and how it connects, and every label a short tag quoted exactly as the example writes it — its language and its number format ("R1 = 4 Ω", "1,5 V", "A"). If no example in the pass is spatial, omit it everywhere.
- "diagram" and "figure", together: only for a process, a hierarchy or a causal relationship, drawn as its stages and what passes between them. Omit both for a definition, a comparison or anything else — never invent boxes to fill the slot.
- "ask": the question a learner is most likely left with after this section, phrased as they would ask it. It is offered as a suggestion when they highlight a passage to ask about.
- "check": answerable by someone who understood THIS section's takeaway, and not by someone who only knows the topic in general or read the kicker. Because it is also asked before the section, and asked first as an open question, the question must stand alone: state the case or the values inside it, ask for something they can answer in a phrase, never "which of the following", and never point at the material ("in the example", "this section", "as shown above"). Its case and values are NEW — never the worked example's — so after reading it still takes the idea, not a copy of the line above. Write three options, all within a few words of the same length and equally specific, so the longest or most qualified one is never the answer; the two wrong ones are plausible misreadings of this section — one of them the misconception, if this section is where it bites. The options are shuffled after you write them, so the slot you mark correct carries no information. "right": one line that confirms the answer and gives its reason, since a learner who guessed should still leave with it. "wrong": one line that settles BOTH wrong options — a clause each, naming the misreading behind it and where the section settles it — no new material.
- "cite": optional. One real, well-known work to read next on this — title and author, or a named lecture series — and never a citation of the prose above. Only a work you are certain exists, never with an invented page, section or chapter number. Omit the field otherwise.

ACROSS THE WHOLE PASS:
- Build in this order: what it is → why it works or where it comes from → how it behaves → where it breaks or is misused → where it leads. That is the order of the beats, not a list of sections: a small concept covers several beats inside one section.
- Correct the common misconception as a refutation, once, in the section where it bites: state the wrong idea the way a learner would hold it, say plainly that it is wrong, say what true thing makes it tempting, then show the case where it fails.
- Every section teaches something no other section does. When the concept is covered, stop.
- Nothing is used before it is shown. Every formula, rule, transform pair or value a section relies on is derived there, taught by a concept the learner already knows, or stated outright as a reference fact — a short table if several — with one sentence on where it comes from. Never "use the known pair" or "look it up" for something the learner has not been shown.
- When you use an analogy, say in a clause where it stops holding.

${format}

THIS CONCEPT: "${nodeLabel}", within the topic "${topic}".
The learner already knows: ${prereqLabels.join(", ") || "nothing yet — this is a foundation"}.
${sizeRule({
  unit: "sections",
  ...consumeBand(params.cell),
  atMin: "a concept with one mechanism and one way to get it wrong",
  atMax: "a concept with several genuinely separate moving parts",
})}
${interestNote(interests)}
${boundaryNote(params)}${lensNote(params)}${kindNote(params.nodeKind, "consume")}${domainNote(params.domain, "consume")}${cellNote(params.cell, "consume")}
Where a note about this concept differs from the general rules above, the note wins — and where two notes differ, the domain note wins over the kind note.`;
}
