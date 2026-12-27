// ---- what a deck owes, and what makes a card unfit ----------------------------
// The countable half of a deck's quality: how many cards it must hold, for each
// section of the reading and for each spine item, and the faults a card's own
// text shows. What only a reader can see is `cardCheck.ts`'s.

import type { CardBand, RetainNode } from "./retainPrompt";
import { uncovered } from "./spineNote";
import { CARDS_PER_SECTION, spineIds, type ReviewCard } from "@/lib/curriculum";

/** The most cards one node may carry. Each node is drafted in its own call,
 *  so a big deck never has to fit one model request's timeout. */
export const RETAIN_NODE_CARD_MAX = 48;

/** One node's band: Jev's pick, never under seven a section, and never under
 *  one card per spine item owed. A node sent without its key ideas counts as
 *  one section. */
export function nodeDeckBand(
  sections: number,
  picked?: [number, number],
  owed = 0,
): CardBand {
  const floor = Math.max(owed, CARDS_PER_SECTION * Math.max(1, sections));
  const min = Math.min(RETAIN_NODE_CARD_MAX, Math.max(floor, picked?.[0] ?? 0));
  const max = Math.min(
    RETAIN_NODE_CARD_MAX,
    Math.max(min + Math.ceil(min / 3), picked?.[1] ?? 0),
  );
  return { min, max };
}

export const bandOf = (n: RetainNode, picked?: [number, number]) =>
  nodeDeckBand(n.takeaways?.length ?? 1, picked, owedBy(n, []).length);

/** The spine items a deck owes a card and has none for yet: every key idea,
 *  boundary and misconception. A situation is a setting, not a thing to recall. */
export const owedBy = (node: RetainNode, cards: readonly ReviewCard[]): string[] =>
  node.spine
    ? uncovered(
        spineIds(node.spine),
        cards.map((c) => c.spine),
        "KEM",
      )
    : [];

/** A cloze whose own sentence contains the answer, as a whole word, asks nothing. */
export function givesItselfAway(c: ReviewCard): boolean {
  const words = (t: string) =>
    ` ${t
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, " ")
      .trim()} `;
  const answer = words(c.answer ?? "");
  return answer.length > 5 && !!c.cloze?.some((half) => words(half).includes(answer));
}

/** The sections of the reading still under their own floor. A deck whose cards
 *  name no section cannot be counted by one, and is held to its total alone. */
export function shortSections(
  node: RetainNode,
  cards: readonly ReviewCard[],
): Array<{ section: number; missing: number }> {
  const sections = node.takeaways?.length ?? 0;
  if (!cards.some((c) => c.section)) return [];
  return Array.from({ length: sections }, (_, i) => ({
    section: i + 1,
    missing: CARDS_PER_SECTION - cards.filter((c) => c.section === `c${i + 1}`).length,
  })).filter((s) => s.missing > 0);
}

/** What a card asks, so the same question is not kept twice. */
const stemOf = (c: ReviewCard) =>
  (c.front ?? c.cloze?.join("_") ?? "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}_]+/gu, " ")
    .trim();

/** The numbers a text turns on: 1, 2, 10 and 100 are in every text there is. */
const figures = (t: string) =>
  new Set(
    (t.match(/\d+(?:[.,]\d+)*/g) ?? [])
      .map((n) => n.replace(/,/g, "."))
      .filter((n) => !["0", "1", "2", "10", "100"].includes(n)),
  );

/** A "fresh case" made of the reading's own numbers: answered from memory of
 *  the worked example, it tests that memory and not the method. */
export function reusesTheLesson(c: ReviewCard, reading?: string): boolean {
  if (c.type !== "apply" || !reading) return false;
  const used = [...figures(c.front ?? "")];
  const read = figures(reading);
  return used.length > 1 && used.every((n) => read.has(n));
}

/** Why a card cannot be kept, judged on its text alone, or null. */
export function flaw(
  c: ReviewCard,
  node: RetainNode,
  others: readonly ReviewCard[],
): string | null {
  if (givesItselfAway(c)) return "the cloze sentence contains its own answer — reword it";
  if (others.some((o) => stemOf(o) === stemOf(c)))
    return "asks the very question another card asks — ask something else";
  if (reusesTheLesson(c, node.reading))
    return "is a case from the reading with its own numbers — write a fresh one";
  return null;
}

/** The longest a `back` may run: a typed answer is graded against all of it. */
const BACK_WORDS = 40;

/** What a whole deck owes beyond its shape, as the correction to make. */
export function deckProblems(
  cards: readonly ReviewCard[],
  node: RetainNode,
  /** Cards a stream already sent: they count for coverage, not as mistakes. */
  written: readonly ReviewCard[] = [],
): string | null {
  const owed = owedBy(node, [...written, ...cards]);
  const at = (test: (c: ReviewCard) => boolean) =>
    cards.flatMap((c, i) => (test(c) ? [`cards[${i}]`] : [])).join(", ");
  const long = at((c) => c.back.split(/\s+/).length > BACK_WORDS);
  const problems = [
    owed.length ? `no card asks ${owed.join(", ")} — write one for each` : "",
    ...cards.flatMap((c, i) => {
      const why = flaw(c, node, [...written, ...cards.slice(0, i)]);
      return why ? [`cards[${i}] ${why}`] : [];
    }),
    ...shortSections(node, [...written, ...cards]).map(
      (s) => `section ${s.section} is ${s.missing} card(s) short — write them`,
    ),
    long
      ? `${long}: "back" is graded whole — cut it to the one sentence that counts`
      : "",
  ].filter(Boolean);
  return problems.length ? problems.join("; ") : null;
}

/** What a node still needs written, or null when its deck is whole: the total,
 *  every section's own floor, and a card for every spine item. */
export function owing(
  node: RetainNode,
  got: readonly ReviewCard[],
  band: CardBand,
): CardBand | null {
  const min = Math.max(
    band.min - got.length,
    owedBy(node, got).length,
    shortSections(node, got).reduce((n, s) => n + s.missing, 0),
  );
  return min > 0 ? { min, max: Math.max(min + 2, band.max - got.length) } : null;
}
