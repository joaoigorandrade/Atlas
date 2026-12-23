// ---- kind: explain ----------------------------------------------------------
// A model explanation of one concept, as five cards, and one check: a listener
// voices the typical misconception and the learner picks the reply that
// defuses it. Exactly one reply does: a check with two right answers marks a
// right learner wrong.

import { cellNote } from "./cellNote";
import {
  type Boundary,
  arr,
  boundaryNote,
  domainNote,
  fail,
  filled,
  GIVENS_NOTE,
  interestNote,
  keyStandsOut,
  kindNote,
  languageNote,
  lensNote,
  obj,
  rejectEcho,
  user,
} from "./common";
import { spineNote } from "./spineNote";
import type { Cell, Domain, ExplainContent, NodeKind, Spine } from "@/lib/curriculum";
import { Language } from "@/lib/i18n";
import { generateJson } from "@/lib/server/openrouter";

export const EXPLAIN_ORDER_BOUNDS = { min: 3, max: 5 } as const;

export function validateExplain(nodeId: string, nodeLabel: string, spine?: Spine) {
  return (raw: unknown): ExplainContent => {
    const root = obj(raw, "payload");
    const field = (o: Record<string, unknown>, key: string, at: string) =>
      rejectEcho(filled(o[key], `${at}.${key}`), `${at}.${key}`);
    const analogy = obj(root.analogy, "analogy");
    const misconception = obj(root.misconception, "misconception");
    const checkBack = obj(root.checkBack, "checkBack");
    const listener = obj(root.listener, "listener");
    const replies = arr(listener.replies, "listener.replies", 2, 3).map((r, i) => {
      const rep = obj(r, `listener.replies[${i}]`);
      const label = field(rep, "label", `listener.replies[${i}]`);
      // Prod served "Resposta correta" / "Termo técnico" as the options: the
      // model named each reply's role instead of writing the reply.
      if (label.trim().split(/\s+/).length < 4)
        fail(`listener.replies[${i}].label must be the reply itself, not a name for it`);
      return {
        label,
        correct: rep.correct === true,
        why: field(rep, "why", `listener.replies[${i}]`),
      };
    });
    if (replies.filter((r) => r.correct).length !== 1)
      fail("listener.replies needs exactly one correct reply and at least one incorrect");
    if (
      keyStandsOut(
        replies.map((r) => r.label),
        replies.findIndex((r) => r.correct),
      )
    )
      fail(
        "the correct listener.reply is far longer than the others, which gives it away — cut it to one sentence of their length, or make the others as specific",
      );
    // The model puts the right reply where the example did. Rotate by the node
    // id so its position varies but a cached row stays the same row.
    const shift = [...nodeId].reduce((a, c) => a + c.charCodeAt(0), 0) % replies.length;
    replies.push(...replies.splice(0, shift));
    return {
      nodeId,
      nodeLabel,
      // Stamped, not asked for: the prompt has the listener voice the spine's
      // commonest misconception, so that is what a wrong reply is evidence of.
      ...(spine?.traps[0] ? { spine: [spine.traps[0].id] } : null),
      problem: rejectEcho(filled(root.problem, "problem"), "problem"),
      analogy: {
        text: field(analogy, "text", "analogy"),
        breaks: field(analogy, "breaks", "analogy"),
      },
      order: arr(
        root.order,
        "order",
        EXPLAIN_ORDER_BOUNDS.min,
        EXPLAIN_ORDER_BOUNDS.max,
      ).map((o, i) => rejectEcho(filled(o, `order[${i}]`), `order[${i}]`)),
      misconception: {
        belief: field(misconception, "belief", "misconception"),
        tempting: field(misconception, "tempting", "misconception"),
      },
      checkBack: {
        question: field(checkBack, "question", "checkBack"),
        rightAnswer: field(checkBack, "rightAnswer", "checkBack"),
      },
      listener: { says: field(listener, "says", "listener"), replies },
    };
  };
}

export interface ExplainParams extends Boundary {
  topic: string;
  nodeId: string;
  nodeLabel: string;
  interests: string;
  language?: Language;
  nodeKind?: NodeKind;
  domain?: Domain;
  /** The node's cell; server-stamped, never from a client. */
  cell?: Cell;
}

/**
 * The prompt is built around what this phase is FOR: the one worked example
 * of an explanation the learner sees, between the reading and carrying the
 * idea out in Perform. So the cards are short (a model to hold in mind, not a
 * second reading), the check is one thread with the cards (the listener voices
 * the very misconception card four named, and the right reply uses a move the
 * cards modelled), and every wrong reply fails for a NAMED reason, so the
 * learner leaves with a principle of explaining rather than one answer. With a
 * spine it is grounded: the order is the key ideas, the analogy breaks at a
 * real boundary and the misconception is the commonest one, the same M1 the
 * reading refuted. The fixed rules come first and this concept last, so they
 * are a shared prefix.
 */
const SPINE_RULES = `
This concept comes with a <spine>, at the end; the cards are built from it. "order" is made of its key ideas (K), two in one step where they need each other, and no idea from outside them. "analogy.breaks" falls on one of its boundaries (E): the analogy fails where the rule bends. "misconception" is M1, put the way a listener would say it, and the right reply does the work of M1's correction without quoting it.
`;

export async function generateExplain(params: ExplainParams): Promise<ExplainContent> {
  const { topic, nodeLabel, interests, language = "en" } = params;
  return generateJson(
    user(
      `The learner has just finished the reading on one concept, given at the end under THIS CONCEPT. Now show them HOW TO EXPLAIN it to someone who has never heard of it: a worked example of a good explanation, broken into its moves, and then one check of whether they can pick the reply that actually clears up a listener's confusion. Next they carry the idea out on a real case; this is the model of it they will lean on.

THE FIVE CARDS are shown one at a time, in this order. Each field is 1-3 sentences — a model they can hold in mind, not a second reading.
- "problem": the question or problem this concept answers, as someone would run into it. A good explanation starts here, before any definition.
- "analogy": "text" is one concrete analogy that carries the core of it; "breaks" is where it stops being true, and what a listener would wrongly conclude if they pushed it too far.
- "order": ${EXPLAIN_ORDER_BOUNDS.min}-${EXPLAIN_ORDER_BOUNDS.max} ideas, each a sentence under 15 words that says the idea itself ("The day is counted from midnight"), never its heading ("The starting point"), in the order to introduce them, each needing only the ones before it. Only ideas THIS concept introduces.
- "misconception": "belief" is the typical wrong idea a listener forms, stated the way they would believe it; "tempting" is the true thing it grows out of.
- "checkBack": the bridge to the learner's own turn, "before you try it". "question" gives a small new case, with what it needs to be decided, and asks for the first thing to do or the thing to look for in it — never "does that make sense?", never "can you repeat it?"; "rightAnswer" is what a right answer contains.
${params.spine ? SPINE_RULES : ""}
THE CHECK. "listener.says" voices exactly the "belief" above, in one or two natural sentences of their own, spoken by the listener to the learner ("So…", "I thought…"), never about what the learner thinks. Then write 3 replies the learner could give back. Each "label" IS the reply, word for word, as they would say it to the listener (one full sentence) — never a name for the kind of reply ("correct answer", "technical term", "Reply 1"):
- exactly one is correct: it goes after the tempting root of the belief, not only its conclusion, using a move the cards modelled — the analogy and where it breaks, the order, or a case where the belief fails;
- the other two are replies a well-meaning explainer really gives that leave the belief standing, each failing for a different reason — restating the definition louder, correcting a side detail, appealing to authority ("that's just how it works"), or leaning on a term the listener does not have. Neither says anything false: it fails because it does not help.
Each "why" names the move that works or fails, in one sentence, so the learner leaves with a principle of explaining, not only this answer. All three replies are within a few words of the same length; the right one is never the longest, the most hedged, or the only one that sounds technical.
${GIVENS_NOTE}

One check from an unrelated concept (a 24-hour clock) — copy its FORM, never its content:
says: "So 17:00 is seventeen hours after noon?"
correct: "Try 13:00 first: it is one hour after noon, so where did the count start?" — why: "A smaller case the belief gets wrong moves the starting point by itself."
incorrect: "No, 17:00 is simply how a 24-hour clock writes that time of day." — why: "It repeats the notation; the listener still counts from noon."

Return JSON:
{
  "problem": "…",
  "analogy": { "text": "…", "breaks": "…" },
  "order": ["…", "…", "…"],
  "misconception": { "belief": "…", "tempting": "…" },
  "checkBack": { "question": "…", "rightAnswer": "…" },
  "listener": {
    "says": "…",
    "replies": [
      { "label": "…", "correct": true, "why": "…" },
      { "label": "…", "correct": false, "why": "…" },
      { "label": "…", "correct": false, "why": "…" }
    ]
  }
}
The replies are reordered after you write them, so their order carries no information.

THIS CONCEPT: "${nodeLabel}", within "${topic}".
${interestNote(interests)}
${boundaryNote(params)}${lensNote(params)}${kindNote(params.nodeKind, "explain")}${domainNote(params.domain, "explain")}${cellNote(params.cell, "explain")}
${spineNote(params.spine, "explain")}
Where a note about this concept differs from the rules above, the note wins — and where two notes differ, the domain note wins.${languageNote(language)}`,
    ),
    validateExplain(params.nodeId, nodeLabel, params.spine),
    { label: "explain" },
  );
}
