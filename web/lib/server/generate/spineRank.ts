// The rank of a spine (docs/PLAN-FLOW.md §2): the writer over-generates, and Jev
// says which candidate of each bucket comes first — a pick from a fixed set, so
// not a job for the model that wrote them. Every phase spends its time from the
// top of a bucket down, so a wrong order is a lesson on the wrong thing.
//
// Only ever an improvement on the order written: with Jev off, failing, or with
// no real preference, the writer's own order stands.

import type {
  SpineCase,
  SpineEdge,
  SpineIdea,
  SpineTerm,
  SpineTrap,
} from "@/lib/curriculum";
import { choice, decide, type Answer } from "../decide";

/** A spine before it is one: every candidate written, unranked and without ids. */
export interface SpineCandidates {
  ideas: Omit<SpineIdea, "id">[];
  cases: Omit<SpineCase, "id" | "frequency">[];
  edges: Omit<SpineEdge, "id">[];
  traps: Omit<SpineTrap, "id">[];
  terms: SpineTerm[];
}

type Ranked = Exclude<keyof SpineCandidates, "terms">;

/** What "first" means in each bucket, and how a candidate reads as an option. */
const ASK: {
  [K in Ranked]: { q: string; say: (c: SpineCandidates[K][number]) => string };
} = {
  ideas: {
    q: "Which of these must a learner know FIRST — the one the others cannot be understood without?",
    say: (c) => `${c.text} (Without it: ${c.why})`,
  },
  cases: {
    q: "Which of these situations does someone who uses this concept meet MOST OFTEN in practice, and can settle with this concept alone?",
    say: (c) => c.situation,
  },
  edges: {
    q: "Which of these boundaries, if a learner misses it, COSTS them the most?",
    say: (c) => `${c.condition} → ${c.whatChanges}`,
  },
  traps: {
    q: "Which of these misconceptions is the COMMONEST among people learning this concept?",
    say: (c) => `${c.belief} (tempting because: ${c.tempting})`,
  },
};

/** How far above an even split the top pick must stand to be a preference. */
const LEAD = 1.5;

/** `items` by the probability each was given of being first. The order written
 *  stands when there is no answer or no clear lead, and breaks every tie. */
export function byProbability<T>(items: T[], answer: Answer | undefined): T[] {
  if (answer?.type !== "choice" || !answer.probabilities) return items;
  const p = items.map((_, i) => Number(answer.probabilities[String(i)]) || 0);
  if (Math.max(...p) < LEAD / items.length) return items;
  return items
    .map((item, i) => ({ item, i }))
    .sort((a, b) => p[b.i] - p[a.i] || a.i - b.i)
    .map(({ item }) => item);
}

export async function rankSpine(
  about: { topic: string; nodeLabel: string; level: 1 | 2 | 3 },
  c: SpineCandidates,
): Promise<SpineCandidates> {
  const options = <K extends Ranked>(key: K) =>
    Object.fromEntries(
      (c[key] as SpineCandidates[K][number][]).map((x, i) => [
        String(i),
        ASK[key].say(x),
      ]),
    );
  const ranked = (Object.keys(ASK) as Ranked[]).filter((key) => c[key].length > 1);
  const answers = await decide(
    {
      subject: about.topic,
      concept: about.nodeLabel,
      depth: ["a first course", "a deeper second pass", "the expert pass"][
        about.level - 1
      ],
    },
    Object.fromEntries(ranked.map((key) => [key, choice(ASK[key].q, options(key))])),
    "spine-rank",
  );
  if (!answers) return c;
  return {
    ideas: byProbability(c.ideas, answers.ideas),
    cases: byProbability(c.cases, answers.cases),
    edges: byProbability(c.edges, answers.edges),
    traps: byProbability(c.traps, answers.traps),
    terms: c.terms,
  };
}
