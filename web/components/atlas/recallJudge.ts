// A written or spoken answer to a Review card, judged as a one-row retrieval
// (the Recall judge, W4.3). Split from `useRetain`: the verdict is only ever a
// suggestion on the grade buttons, so this returns it and never grades.

import { fetchJudgeRecall } from "@/lib/api";
import { suggestGrade, type ReviewCard } from "@/lib/curriculum";
import type { Language } from "@/lib/i18n";

export async function judgeCardAnswer(
  card: ReviewCard,
  answer: string,
  ctx: { topic: string; nodeLabel: string; language: Language },
): Promise<{ grade: ReturnType<typeof suggestGrade>; read: string }> {
  const j = await fetchJudgeRecall({
    topic: ctx.topic,
    nodeLabel: ctx.nodeLabel,
    brief: card.cloze ? `${card.cloze[0]} ___ ${card.cloze[1]}` : (card.front ?? ""),
    rubric: [{ subPoint: "the answer", mustConvey: [card.answer ?? card.back] }],
    answer,
    language: ctx.language,
  });
  const verdict = j.verdicts.find((r) => r.i === 0)?.verdict ?? "skipped";
  return { grade: suggestGrade(verdict), read: j.response };
}
