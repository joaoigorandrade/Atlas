// The exam's write-back (docs/PLAN-FLOW.md §6): every question a learner missed
// becomes a review card, due now, on the concept it tested — so a miss on the
// mock exam is something they meet again, not a number on a page they leave.
// Pure — `useExam` decides when.

import type { ExamQuestion } from "@/lib/curriculum";
import { newStoredCard, type StoredCard } from "@/lib/fsrs";

/** What a missed-question card is filed under. Not a factory card
 *  (`cardSources.ts`): the node still gets its own Retain deck. */
export const EXAM_CARD_SOURCE = "Exam";

/** The card id a question of a paper writes back as — stable, so a reload that
 *  finishes the same paper again files nothing twice. */
export const examCardId = (paperId: string, questionId: string) =>
  `exam-${paperId}-${questionId}`;

/** The questions a finished paper got wrong, in paper order. */
export function missedQuestions(
  questions: readonly ExamQuestion[],
  picks: Readonly<Record<string, number>>,
): ExamQuestion[] {
  return questions.filter(
    (q) => picks[q.id] !== undefined && picks[q.id] !== q.correctIndex,
  );
}

/**
 * One due card per missed question, front the question as it was asked, back
 * the right answer and why. A paper's cards are filed once: a question whose
 * card is already held is skipped.
 */
export function examMissCards(
  paperId: string,
  missed: readonly ExamQuestion[],
  held: readonly StoredCard[],
  now: Date = new Date(),
): StoredCard[] {
  const have = new Set(held.map((c) => c.id));
  return missed
    .filter((q) => !have.has(examCardId(paperId, q.id)))
    .map((q) =>
      newStoredCard(
        {
          id: examCardId(paperId, q.id),
          nodeId: q.nodeId,
          type: "apply",
          source: EXAM_CARD_SOURCE,
          front: q.q,
          back: `${q.opts[q.correctIndex]}\n\n${q.explain}`,
          format: "qa",
          ...(q.spine ? { spine: [q.spine] } : null),
        },
        now,
      ),
    );
}
