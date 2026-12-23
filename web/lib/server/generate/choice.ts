// ---- judge mode: choice ----------------------------------------------------
// The open-ended half of every surface that also has a closed form (the
// Consume check, Explain's reply, the mock exam). The learner writes in their
// own words; the judge maps that onto the option index the closed path already
// keys on, or onto -1 when the answer says none of them — which every caller
// scores as a miss.
import { JUDGE_SYSTEM } from "./judge";
import { decideChoice } from "./jevJudge";
import { judgeOnce } from "./judgeStream";

import { fail, languageNote, learnerText, obj, str } from "./common";
import { Language } from "@/lib/i18n";
import { ChatMessage } from "@/lib/server/openrouter";
import { StreamFrame } from "@/lib/server/stream";

export interface ChoiceJudgement {
  index: number;
  response: string;
}

/** Split out for tests: the index must land inside the option list, or be -1
 *  (none of them). */
export function validateChoice(count: number) {
  return (raw: unknown): ChoiceJudgement => {
    const root = obj(raw, "payload");
    const index = typeof root.index === "number" ? root.index : NaN;
    if (!Number.isInteger(index) || index < -1 || index >= count)
      fail(
        `index must be -1 or an integer 0-${count - 1} (got ${JSON.stringify(root.index)})`,
      );
    return { index, response: str(root.response, "response") };
  };
}

interface JudgeChoiceParams {
  topic: string;
  nodeLabel?: string;
  question: string;
  options: string[];
  answer: string;
  language?: Language;
}

function choiceJudgeMessages(params: JudgeChoiceParams): ChatMessage[] {
  const { topic, nodeLabel, question, options, answer, language = "en" } = params;
  return [
    JUDGE_SYSTEM,
    {
      role: "user",
      content: `Topic: ${topic}${nodeLabel ? ` · concept: "${nodeLabel}"` : ""}.
The learner was asked: "${question}"
They answered in their own words:
${learnerText("answer", answer)}

The candidate answers:
${options.map((o, i) => `${i}. ${o}`).join("\n")}

Which candidate does their answer ACTUALLY express — what they said, not what they should have said? Match on MEANING, not wording: the same quantity in another unit, prefix or number notation (1,6 V = 1.600 mV = 1600 mV; 0.5 = 1/2 = 50%) is the same answer, and a candidate that merely shares their digits or words while meaning something else is not.
Return -1 when their answer expresses none of the candidates: it is empty, vague, evasive or off-topic; it hedges between candidates or asserts more than one; or it leaves out part of what the question explicitly asks for (a result AND its condition, a value AND its unit, two quantities) — it does not express the candidate that has all of it. Never round a non-answer up to the nearest candidate.

First write "response": one sentence to the learner naming what their answer showed, quoting their words — and, on -1, the KIND of thing it lacks ("it gives no unit", "it holds two answers at once"). Never say whether it is right and never give away a candidate: they may be about to answer again. Then the index it decides.

Return JSON: {"response": "...", "index": <a candidate's number, or -1>}${languageNote(language)}`,
    },
  ];
}

export async function judgeChoice(params: JudgeChoiceParams): Promise<ChoiceJudgement> {
  return judgeOnce(
    choiceJudgeMessages(params),
    validateChoice(params.options.length),
    "judge-choice",
    decideChoice(params),
  );
}

/** One frame, the full judgement: no client acts on an early verdict, and the
 *  reasoning is written before the index it decides. */
export async function* judgeChoiceStream(
  params: JudgeChoiceParams,
): AsyncGenerator<StreamFrame> {
  yield { p: "judgement", v: await judgeChoice(params) };
}
