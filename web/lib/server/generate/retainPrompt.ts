// The card factory's prompt, kept apart from the validation, sizing and
// streaming in `retain.ts` — the same split as `consumePrompt.ts`.

import { GIVENS_NOTE, languageNote, learnerText, user } from "./common";
import { spineNote } from "./spineNote";
import { CARDS_PER_SECTION, type ReviewCard, type Spine } from "@/lib/curriculum";
import type { Language } from "@/lib/i18n";
import type { ChatMessage } from "@/lib/server/openrouter";

/** How many cards one draft is asked for. */
export type CardBand = { min: number; max: number };

export type RetainNode = {
  id: string;
  label: string;
  state: string;
  summary?: string;
  /** The reading's key ideas — each one a fact that can be missed alone. */
  takeaways?: string[];
  /** The whole reading (`sectionText`): what a Jev-sized deck must cover. */
  reading?: string;
  /** The concept's spine, server-stamped (`withSpine`): what the deck must
   *  leave no item of without a card. */
  spine?: Spine;
};

/**
 * The card factory's prompt, organised around what a card has to survive:
 * months of reviews, weeks apart, by someone who has not seen the material
 * since. So it carries the card-writing rules a person would learn the hard
 * way (focused, precise, consistent, effortful, standing alone), picks the
 * card TYPE by what the node is rather than as a quota, and says plainly that
 * `back` is the grading key — a typed answer is judged against all of it
 * (`retainFlip` in `useRetain`), so anything extra written there becomes
 * something the learner is marked down for not reproducing.
 *
 * With a spine, coverage is by id: every key idea, boundary and misconception
 * is asked at least once, and each card says which it asks, so a lapse can be
 * traced back to the idea. The fixed rules come first and the concept last, so
 * they are a prefix every deck shares.
 *
 * `written` lists cards a stream already sent, so a top-up writes the ones
 * still owed rather than those again; `owed` is the spine items none of them
 * asks.
 *
 * `budgetMin` and `interests` are not in the prompt: the daily budget sizes
 * the queue (`lib/fsrs.ts`), never a card, and a flash card has no analogy to
 * flavour. Interests are out of the cache key too (job.ts).
 */
export function retainPrompt(
  topic: string,
  node: RetainNode,
  band: CardBand,
  language: Language,
  written: readonly ReviewCard[] = [],
  owed: readonly string[] = [],
  /** Sections still under their floor, and by how many cards. */
  short: ReadonlyArray<{ section: number; missing: number }> = [],
): ChatMessage[] {
  const { spine } = node;
  const ideas = node.takeaways?.length
    ? `\nIts key ideas, one per section of the reading, numbered as the sections are:\n${node.takeaways.map((k, i) => `${i + 1}. ${k}`).join("\n")}`
    : node.summary
      ? `\nWhat it is: ${node.summary.slice(0, 400)}`
      : "";
  return user(
    `Write the spaced-repetition cards that keep one concept alive for months. The concept, and the reading that taught it, are at the end under THIS CONCEPT. Each card will be answered many times, weeks apart, by someone who has not looked at the material since — so a card is a small retrieval task you are designing for that future learner.

WHAT TO ASK. Only what this concept teaches: its rules, conditions, exceptions and classic pitfalls, as the reading gives them (with no reading below, as a standard course on exactly this concept does). Cover every key idea first, then every special case, exception or warning, each its own card, then what a learner gets wrong: the boundary, the case where the rule does NOT apply, the look-alike it is confused with. Ask each important fact from more than one angle — recall it, say why it holds, use it on a fresh case — but never the same question reworded.
${GIVENS_NOTE}

WHAT MAKES A CARD WORK:
- One detail per card. Never a list or a set, and never two questions joined by "and": what it is AND why is two cards.
- One right answer, the same on every review: any careful reviewer would mark the same answer right. If a second name or a second reading fits, add the word that rules it out.
- It has to be retrieved: no yes/no, nothing readable off the question's own wording, nothing common sense fills in. Before keeping a card, ask whether someone who never studied this could answer it from the wording or from everyday sense; if so, ask about the condition, the value or the exception instead.
- It stands alone: weeks from now, out of context, the learner must know what it asks, so the card names the topic or states the case.
- Short: a question under about 20 words, an answer of a few words. A case that has to state its givens may take twice that.

THE THREE TYPES — pick by what the fact is:
- "recall" for a name, a value, a symbol or a condition. A cloze: "cloze" is one sentence split around ONE blank, and "answer" fills it. Blank the term, value or condition a learner forgets, never a function word, with only one possible fill. The blank never falls inside \\( \\): each half closes the math it opens, so to ask for part of a formula, name that part in words or blank the whole formula. "back" is the answer alone, since the filled blank already shows the sentence.
- "why" for a cause, a mechanism or a reason: "front" asks why or how; "back" is the reason, in one sentence.
- "apply" for a rule or a method, on a fresh case that is not one of the reading's — its own situation and its own numbers, none carried over from a worked example, and never the case of another card asked differently: "front" gives the case with every given and exactly one reading, and asks for the result, the verdict or the next move; it takes the idea itself to answer, never a one-step lookup. Write "work" first: solve it, then check it a second way, and fix the case if they disagree. "back" is the checked result only.
Arbitrary facts and vocabulary are learned by recall, so there most cards are; anywhere else at most a third are, and a definition's own wording is never the blank.
Every card but a cloze also names its "format": "qa", unless it is one of these three —
- "reversed": a "recall" card with a "front" instead of a cloze, which gives a term's meaning and asks for the term; write it beside the card that asks the other way.
- "step": the front stands after one step of a worked case and asks what comes next, and why.
- "contrast": the front puts this next to its look-alike and asks which one applies when.

"back" is the key a typed answer is graded against, so it holds only what the learner must produce, under 25 words, with nothing added to explain it.
"reExplain" is shown when the card is missed: under 60 words, it points at what forces the answer — the earlier idea it rests on, or one concrete case traced through — rather than restating the back, and it ends with one question. It never states the answer, and what it does state is true: work out any number in it.
${
  node.takeaways?.length
    ? `"section" is the number of the key idea below that the card belongs to. Every section gets at least ${CARDS_PER_SECTION} cards of its own.
`
    : ""
}"atom" names the one fact a card asks about in 1-3 words; cards that ask the same fact from different angles share it exactly.${
      spine
        ? `
"spine" lists the ids, from the <spine> at the end, of what the card asks. Every K, E and M there needs at least one card: an E is asked as the case where the rule bends, an M as a question the misconception answers wrongly.`
        : ""
    }

Four cards from unrelated concepts — copy their FORM, never their content:
{"type": "recall", "node": "…", "cloze": ["Spring tides, the highest of the month, come when the Sun and the Moon are", "with the Earth."], "answer": "in line", "atom": "spring tides", "back": "in line", "reExplain": "Each body pulls the sea toward itself, and the pulls add up best along one direction. Picture a full moon: where are the Sun and the Moon, seen from here?"}
   (blanking "Earth" instead would be a wasted card: the sentence gives it away)
{"type": "why", "node": "…", "format": "qa", "front": "In woodworking, why is a cut made beside the marked line and not on it?", "atom": "saw kerf", "back": "Because the blade removes its own width of wood, which must come off the waste side.", "reExplain": "A saw turns a strip as wide as its blade into dust. Cut a 300 mm board on the line, and half that strip came from your piece. How long is it now?"}
{"type": "apply", "node": "…", "format": "qa", "front": "A film starts at 21:40 and runs 155 minutes. What does the clock show when it ends?", "work": "155 min = 2 h 35 min; 21:40 + 2 h 35 = 24:15, so 00:15. Check: 00:15 back 155 min is 21:40.", "atom": "past midnight", "back": "00:15", "reExplain": "The day's count stops at 24:00 and starts again from zero. From 21:40, how long is there until that happens?"}
{"type": "why", "node": "…", "format": "contrast", "front": "In a British letter, when is it 'Yours sincerely' and when 'Yours faithfully'?", "atom": "letter closings", "back": "Sincerely when you greeted the person by name, faithfully after 'Dear Sir or Madam'.", "reExplain": "The closing answers the greeting. Look back at the first line: did the writer know who would read it?"}

Return JSON:
{
  "cards": [
    {
      "type": "recall" | "why" | "apply",
      "node": "…",                       // the concept's id, given below${node.takeaways?.length ? '\n      "section": 1,' : ""}${spine ? '\n      "spine": ["K1"],' : ""}
      "cloze": ["…", "…"],               // a cloze only: before and after the blank
      "answer": "…",                     // a cloze only
      "format": "qa" | "reversed" | "step" | "contrast",   // every card but a cloze
      "front": "…",                      // every card but a cloze
      "work": "…",                       // apply only
      "atom": "…",
      "back": "…",
      "reExplain": "…"
    }, ...
  ]
}

THIS CONCEPT: "${node.label}" (id: ${node.id}), within "${topic}".${ideas}
${node.reading ? `The reading that taught it:\n${learnerText("reading", node.reading)}\n` : ""}${spineNote(spine, "retain")}
SIZE: write ${band.min}-${band.max} cards, so that nothing that matters here is left without one.${
      written.length
        ? `\nThese cards are already written. Write ${band.min}-${band.max} MORE that ask what they do not — never one of these again:\n${written.map((c) => `- ${c.front ?? c.cloze?.join(" ___ ")}`).join("\n")}${
            owed.length
              ? `\nNone of them asks ${owed.join(", ")}: write those first.`
              : ""
          }${
            short.length
              ? `\nStill owed: ${short.map((x) => `${x.missing} for section ${x.section}`).join(", ")}.`
              : ""
          }`
        : ""
    }${languageNote(language)}`,
  );
}
