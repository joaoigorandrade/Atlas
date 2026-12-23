// ---- the card grader --------------------------------------------------------
// A review card answered in the learner's own words is graded here, as a one-row
// rubric (the card's `back` is what must come back). Retrieval is the signal,
// not eloquence: a terse correct answer scores as well as a fluent one. The
// judge only *suggests* a grade; the learner confirms it.

import { languageNote, learnerText } from "./common";
import { JUDGE_SYSTEM, validateFeynmanJudgement, type FeynmanJudgement } from "./judge";
import { Language } from "@/lib/i18n";
import { ChatMessage } from "@/lib/server/openrouter";
import { StreamFrame } from "@/lib/server/stream";
import { decideRubric } from "./jevJudge";
import { judgeOnce } from "./judgeStream";

export interface JudgeRecallParams {
  topic: string;
  nodeLabel: string;
  /** The card's question side (a cloze shows its blank as ___). */
  brief: string;
  /** What must come back — one row per answer the card asks for. */
  rubric: Array<{ subPoint: string; mustConvey: string[] }>;
  written: string;
  language?: Language;
}

function recallJudgeMessages(params: JudgeRecallParams): ChatMessage[] {
  const { topic, nodeLabel, brief, rubric, written, language = "en" } = params;
  const rows = rubric
    .map((r, i) => `${i}. ${r.subPoint} — the card's answer: ${r.mustConvey.join("; ")}`)
    .join("\n");
  return [
    JUDGE_SYSTEM,
    {
      role: "user",
      content: `A learner is reviewing a flashcard on "${nodeLabel}" (topic: ${topic}). They saw only the card's question and answered from memory, before turning it over.

The card's question:
<card_question>
${brief}
</card_question>

What the back of the card says must come back:
${rows}

Their answer, verbatim:
${learnerText("answer", written)}

Rule every row, by index, against what the card's question ASKS:
- "good": their answer delivers what the question asks for. Their wording is their own — this is NOT a keyword match. A spelling or accent difference in a name is not a miss, and a detail on the back that the question never asked for is not owed.
- "skipped": they did not produce it — no answer, "I don't know", or an answer that leaves out a part the question explicitly asks for (a condition, a unit, a second item).
- "confused": what they produced is wrong.
On "skipped" and "confused", quote in \`quote\` the exact fragment of their answer the ruling rests on, under 20 words; leave it empty when they wrote nothing for that row.

Return \`jargon\` as an empty array.

In \`response\`, one sentence to the learner, quoting their words: what came back, or what was missing or wrong. The card is turned over right after, so you may name it. "You wrote 'the slope'; the card asks for the slope at one point" helps; "partially correct" does not.

Return JSON: {"verdicts": [{"i": 0, "quote": "...", "verdict": "good" | "skipped" | "confused"}, ...one per row], "response": "...", "jargon": []}${languageNote(language)}`,
    },
  ];
}

export async function judgeRecall(params: JudgeRecallParams): Promise<FeynmanJudgement> {
  return judgeOnce(
    recallJudgeMessages(params),
    validateFeynmanJudgement(params.rubric.length),
    "judge-recall",
    decideRubric("recall", { ...params, text: params.written }),
  );
}

/** One frame, the full judgement: no client acts on an early verdict. */
export async function* judgeRecallStream(
  params: JudgeRecallParams,
): AsyncGenerator<StreamFrame> {
  yield { p: "judgement", v: await judgeRecall(params) };
}
