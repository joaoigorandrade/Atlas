// "Explain · quick aside" on a revealed review card: a short explanation of
// THIS card — the idea it turns on and how to reason to its answer — written
// on demand (`kind: "cardExplain"`, lib/server/generate/cardExplain.ts).
//
// Memoized per card text for the life of the tab, so toggling the aside or
// meeting the card again in the same pass never pays for a second call.

import { post } from "@/lib/api";
import type { ReviewCard } from "@/lib/curriculum";
import type { Language } from "@/lib/i18n";

export interface CardExplanation {
  gist: string;
  steps: string[];
}

/** The question side as the learner saw it (a cloze shows its blank). */
export const cardQuestion = (card: ReviewCard): string =>
  card.cloze ? `${card.cloze[0]} ___ ${card.cloze[1]}` : (card.front ?? "");

const memo = new Map<string, Promise<CardExplanation>>();

export function fetchCardExplain(
  card: ReviewCard,
  ctx: { topic: string; nodeLabel: string; language: Language },
): Promise<CardExplanation> {
  const body = {
    kind: "cardExplain",
    topic: ctx.topic,
    nodeLabel: ctx.nodeLabel,
    cardType: card.type,
    brief: cardQuestion(card),
    answer: card.answer ?? card.back,
    language: ctx.language,
  };
  const key = JSON.stringify(body);
  let hit = memo.get(key);
  if (!hit) {
    hit = post<CardExplanation>(body);
    // A failure is not remembered: the next tap is a fresh try.
    hit.catch(() => memo.delete(key));
    memo.set(key, hit);
  }
  return hit;
}
