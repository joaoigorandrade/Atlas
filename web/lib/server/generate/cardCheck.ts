// ---- is this one good card? --------------------------------------------------
// The faults a rule in the prompt did not stop and a validator cannot see: two
// questions in one, a second right answer, a given left out, a hint that is
// wrong. Each is a pick from a fixed set, so Jev's to make (`../decide`), in
// about half a second. Only a sure answer costs a card its place.

import type { ReviewCard } from "@/lib/curriculum";
import { logEvent } from "@/lib/log";
import { decide, noul, sureNoul } from "../decide";

/** The positions in `cards` of the ones not worth keeping. */
export async function flawedCards(
  topic: string,
  node: { label: string },
  cards: readonly ReviewCard[],
): Promise<Set<number>> {
  const rulings = await Promise.all(
    cards.map((c) =>
      decide(
        {
          topic,
          concept: node.label,
          question: c.front ?? c.cloze?.join(" ___ "),
          answer: c.back,
          hint_shown_after_a_miss: c.reExplain,
        },
        {
          double: noul(
            "Does the question ask for two or more separate things?",
            "Yes: a full answer needs two separate facts, or it joins two questions.",
            "No: one thing is asked.",
          ),
          ambiguous: noul(
            "Would a careful expert, seeing only the question, give a different answer that is just as right and that a grader holding this key would mark wrong?",
            "Yes: another answer fits the question equally well.",
            "No: only this answer fits, however it is worded.",
          ),
          missing: noul(
            "Does working out the answer need a value or a condition that the question never states and the concept itself does not teach?",
            "Yes: a given is missing.",
            "No: everything needed is there.",
          ),
          misleading: noul(
            "Does the hint say something false, or lead to an answer other than the one given?",
            "Yes: the hint is wrong or contradicts the answer.",
            "No: the hint is right.",
          ),
        },
        "card-check",
      ),
    ),
  );
  const bad = new Set<number>();
  const why: string[] = [];
  rulings.forEach((r, i) => {
    const faults = Object.keys(r ?? {}).filter((k) => sureNoul(r?.[k]) === true);
    if (faults.length) {
      bad.add(i);
      why.push(...faults);
    }
  });
  if (bad.size) logEvent("cards_flawed", { node: node.label, dropped: bad.size, why });
  return bad;
}
