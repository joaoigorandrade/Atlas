// The review queue's rules beyond the scheduler itself: fuzz that stays
// honest on the buttons, leeches, the review log, Anki's queue order (with no
// daily new-card cap), which nodes Review cards and which still need a factory
// card, and the pass actions that are not grades (skip, deal, undo).

import { describe, expect, it } from "vitest";
import {
  freshConcepts,
  isFactoryCard,
  reviewableNodes,
  retainDeck,
  retainReducer,
  retainRewind,
  retainStart,
  uncoveredNodes,
  type RetainContent,
  type ReviewCard,
} from "@/lib/curriculum";
import {
  dueCards,
  gradeStoredCard,
  intervalLabels,
  fmtInterval,
  LEECH_LAPSES,
  newStoredCard,
  reviewStoredCard,
  toReviewCard,
  type StoredCard,
} from "@/lib/fsrs";
import {
  dealableCount,
  hasReviewWork,
  spreadSiblings,
  todaysQueue,
} from "@/lib/fsrsQueue";
import { validateRetain } from "@/lib/server/generate";
import { seedDrafted } from "@/components/atlas/retainDraft";
import { cardProblem } from "@/lib/server/cardShape";

const now = new Date("2026-07-20T12:00:00Z");
const DAY = 86_400_000;

const fresh = (id: string, nodeId = "n1", source = "Consume", at = now): StoredCard =>
  newStoredCard({ id, nodeId, type: "why", source, front: "q?", back: "a." }, at);

/** A graduated card, `days` past due, that has lapsed `lapses` times. */
const reviewCard = (id: string, days = 1, lapses = 0): StoredCard => ({
  ...fresh(id),
  fsrs: {
    due: new Date(now.getTime() - days * DAY).toISOString(),
    last_review: new Date(now.getTime() - (days + 10) * DAY).toISOString(),
    stability: 10,
    difficulty: 5,
    elapsed_days: 0,
    scheduled_days: 10,
    learning_steps: 0,
    reps: 12,
    lapses,
    state: 2,
  },
});

describe("fuzz", () => {
  it("prints on each button the interval that grade really schedules", () => {
    const c = reviewCard("fz", 2);
    const labels = intervalLabels(c, now);
    for (const g of ["hard", "good", "easy"] as const) {
      const next = gradeStoredCard(c, g, now);
      expect(labels[g]).toBe(fmtInterval(Date.parse(next.fsrs.due) - now.getTime()));
    }
  });

  it("spreads cards graded alike instead of keeping them due together", () => {
    const dues = new Set(
      ["a", "b", "c", "d", "e", "f"].map(
        (id) => gradeStoredCard(reviewCard(id, 0), "good", now).fsrs.due,
      ),
    );
    expect(dues.size).toBeGreaterThan(1);
  });

  it("keeps the seed's id out of storage", () => {
    expect(gradeStoredCard(fresh("x"), "good", now).fsrs).not.toHaveProperty("cid");
  });
});

describe("the review log and leeches", () => {
  it("logs the state before, for the optimizer and for an exact undo", () => {
    const c = fresh("c1");
    const { card, review, leech } = reviewStoredCard(c, "good", now, 3000);
    expect(leech).toBe(false);
    expect(review).toMatchObject({
      cardId: "c1",
      rating: "good",
      durationMs: 3000,
      reps: 1,
    });
    expect(review.before).toEqual({ fsrs: c.fsrs, suspended: false });
    expect(card.fsrs.reps).toBe(1);
  });

  it("suspends a card the moment it lapses into a leech", () => {
    const { card, leech } = reviewStoredCard(
      reviewCard("l", 1, LEECH_LAPSES - 1),
      "again",
      now,
    );
    expect(leech).toBe(true);
    expect(card.suspended).toBe(true);
    expect(dueCards([card], new Date(now.getTime() + 365 * DAY))).toEqual([]);
  });

  it("does not call a forgotten-once card a leech", () => {
    expect(reviewStoredCard(reviewCard("l", 1, 0), "again", now).leech).toBe(false);
  });
});

describe("today's queue", () => {
  const learning = () => ({
    ...gradeStoredCard(
      fresh("learn", "n1", "Consume", new Date(now.getTime() - DAY)),
      "again",
      new Date(now.getTime() - DAY),
    ),
  });

  it("deals learning, then reviews most overdue first, then new", () => {
    const cards = [
      fresh("new1"),
      reviewCard("r-late", 1),
      reviewCard("r-later", 5),
      learning(),
    ];
    const deck = todaysQueue(cards, now);
    expect(deck.map((c) => c.id)).toEqual(["learn", "r-later", "r-late", "new1"]);
  });

  it("has no cap, daily or per pass: every due card is dealt", () => {
    const seen = Array.from({ length: 12 }, (_, i) =>
      gradeStoredCard(fresh(`s${i}`), "easy", new Date(now.getTime() - 3_600_000)),
    );
    const cards = [...seen, ...Array.from({ length: 25 }, (_, i) => fresh(`n${i}`))];
    expect(dealableCount(cards, now)).toBe(25);
    expect(hasReviewWork(cards, now)).toBe(true);
    // Nor a per-pass cut: one open deals all 25.
    expect(todaysQueue(cards, now)).toHaveLength(25);
  });

  it("never deals a suspended card", () => {
    expect(todaysQueue([{ ...fresh("s"), suspended: true }], now)).toEqual([]);
  });
});

describe("which nodes still need a factory card", () => {
  const nodes = [{ id: "a" }, { id: "b" }, { id: "c" }, { id: "d" }];
  const cards = [
    fresh("1", "a", "Connect"), // a link, not the node itself
    fresh("2", "b", "Drill"),
    fresh("3", "c", "Consume"),
    fresh("4", "d", "Socratic"), // an older factory card, attributed by the model
  ];

  it("counts only the factory's own cards as covering a node", () => {
    expect(uncoveredNodes(nodes, cards, 1).map((n) => n.id)).toEqual(["a", "b"]);
    expect(isFactoryCard({ source: "Connect" })).toBe(false);
  });

  it("tops up a deck cut short, without repeating what it holds", () => {
    const held = [{ ...fresh("1", "a", "Consume"), front: "Q0" }];
    expect(uncoveredNodes([{ id: "a" }], held)).toHaveLength(1);
    const deck = Array.from({ length: 7 }, (_, i) => ({
      id: `${i}`,
      type: "recall" as const,
      source: "Consume",
      node: "a",
      front: `Q${i}`,
      back: "A",
    }));
    const seeded = seedDrafted({ budgetMin: 5, cards: deck }, held, now);
    expect(seeded.map((c) => c.front)).toEqual(["Q1", "Q2", "Q3", "Q4", "Q5", "Q6"]);
    // Whole now: nothing owed, and a second draft files nothing.
    const full = [...held, ...seeded];
    expect(uncoveredNodes([{ id: "a" }], full)).toEqual([]);
    const other = [{ ...deck[0], front: "Another" }];
    expect(seedDrafted({ budgetMin: 5, cards: other }, full, now)).toEqual([]);
  });

  it("agrees with the queue chip: no card until the rungs are done", () => {
    const plan = ["consume", "explain", "perform", "retain"] as const;
    const learned = [
      { id: "read", phasePlan: [...plan] },
      { id: "done", phasePlan: [...plan] },
      { id: "gap", phasePlan: [...plan], gap: true },
    ];
    const states = { read: "learning", done: "mastered", gap: "learning" };
    const phasesDone = { read: ["consume"], done: ["consume", "explain", "perform"] };
    expect(
      reviewableNodes(learned, states, "glance", phasesDone).map((n) => n.id),
    ).toEqual(["done"]);
    // The chip counts what a tap on Review would draft — the bug was "1 new"
    // on the chip and "nothing to review" on the tap.
    expect(freshConcepts(learned, states, "glance", phasesDone, [])).toBe(1);
  });

  it("files a draft for a Connect-only node, and skips a covered one", () => {
    const content: RetainContent = {
      budgetMin: 6,
      cards: [
        {
          id: "r1",
          type: "recall",
          source: "Consume",
          node: "a",
          cloze: ["x", "y"],
          answer: "z",
          back: "z",
        },
        { id: "r2", type: "why", source: "Consume", node: "c", front: "?", back: "!" },
      ],
    };
    const deck = Array.from({ length: 7 }, (_, i) => fresh(`c${i}`, "c", "Consume"));
    const seeded = seedDrafted(content, [...cards, ...deck], now);
    expect(seeded.map((c) => c.nodeId)).toEqual(["a"]);
    expect(seeded[0].fsrs.reps).toBe(0);
  });
});

describe("the pass, beyond grades", () => {
  const rc = (id: string): ReviewCard => toReviewCard(fresh(id), now);
  const content: RetainContent = { budgetMin: 6, cards: [rc("a"), rc("b")] };

  it("skips a card without grading it, leaving other cards' copies alone", () => {
    let s = retainStart();
    s = retainReducer(s, { type: "flip" }, content);
    s = retainReducer(s, { type: "grade", grade: "again", returns: rc("a") }, content);
    s = retainReducer(s, { type: "continue" }, content); // on b
    s = retainReducer(s, { type: "deal", cards: [rc("c")] }, content);
    expect(retainDeck(s, content).map((c) => c.id)).toEqual(["a", "b", "a", "c"]);
    s = retainReducer({ ...s, idx: 1 }, { type: "skip" }, content);
    expect(s.idx).toBe(2);
    expect(s.done[1]).toBeUndefined();
    // b skipped; a's copy stays (it is not b), then c.
    expect(retainDeck(s, content).map((c) => c.id)).toEqual(["a", "b", "a", "c"]);
    const onA = retainReducer(s, { type: "skip" }, content);
    expect(retainDeck(onA, content).map((c) => c.id)).toEqual(["a", "b", "a", "c"]);
  });

  it("drops a skipped card's copies still ahead of it", () => {
    let s = retainStart();
    s = retainReducer(s, { type: "flip" }, content);
    s = retainReducer(s, { type: "grade", grade: "again", returns: rc("a") }, content);
    // Back on a's first trip (as an undo would leave it), then suspend it.
    s = retainReducer({ ...s, stage: "question" }, { type: "skip" }, content);
    expect(retainDeck(s, content).map((c) => c.id)).toEqual(["a", "b"]);
  });

  it("ignores cards dealt into a finished pass", () => {
    const done = { ...retainStart(), finished: true };
    expect(retainReducer(done, { type: "deal", cards: [rc("c")] }, content)).toBe(done);
  });

  it("rewinds to the question, keeping what was dealt since", () => {
    const before = retainReducer(retainStart(), { type: "flip", sure: 1 }, content);
    const after = retainReducer(before, { type: "grade", grade: "good" }, content);
    const back = retainRewind(before, [rc("c")]);
    expect(after.idx).toBe(1);
    expect(back.idx).toBe(0);
    expect(back.stage).toBe("question");
    expect(back.sure).toBeUndefined();
    expect(retainDeck(back, content).map((c) => c.id)).toEqual(["a", "b", "c"]);
  });
});

describe("card writes, checked at the door", () => {
  const ok = {
    id: "c",
    nodeId: "n",
    type: "why",
    source: "Connect",
    front: "?",
    back: "!",
  };

  it("takes a well-formed card, with or without scheduler state", () => {
    expect(cardProblem(ok)).toBeNull();
    expect(cardProblem(fresh("c"))).toBeNull();
    expect(cardProblem({ ...ok, fsrs: {} })).toBeNull();
    expect(
      cardProblem({ ...ok, front: undefined, cloze: ["a", "b"], answer: "x" }),
    ).toBeNull();
  });

  it("refuses what a screen could not deal", () => {
    expect(cardProblem({ ...ok, type: "essay" })).toBe("card_type");
    expect(cardProblem({ ...ok, back: "" })).toBe("card_back");
    expect(cardProblem({ ...ok, front: "x".repeat(5000) })).toBe("card_text");
    expect(cardProblem({ ...ok, front: undefined })).toBe("card_front");
    expect(cardProblem({ ...ok, cloze: ["one"] })).toBe("card_cloze");
    expect(cardProblem({ ...ok, fsrs: { due: "never" } })).toBe("card_fsrs");
    expect(cardProblem(null)).toBe("card_shape");
    expect(cardProblem({ ...ok, explain: { gist: "g", steps: [] } })).toBe(
      "card_explain",
    );
    expect(cardProblem({ ...ok, explain: { gist: "g", steps: ["s"] } })).toBeNull();
  });
});

describe("sibling cards", () => {
  it("are tagged by the fact they ask about, per node", () => {
    const card = {
      type: "why",
      node: "n1",
      front: "Why does it hold?",
      back: "Because.",
      reExplain: "Trace it once. What forces it?",
      atom: "Hour Zero",
    };
    const out = validateRetain(8, new Set(["n1"]))({ cards: [card] });
    expect(out.cards[0].atoms).toEqual(["n1:hour zero"]);
  });

  it("are never dealt back to back, and the order is otherwise kept", () => {
    const c = (id: string, atom?: string) => ({ id, ...(atom ? { atoms: [atom] } : {}) });
    const order = spreadSiblings([c("a", "x"), c("b", "x"), c("c", "y"), c("d")]);
    expect(order.map((x) => x.id)).toEqual(["a", "c", "b", "d"]);
    // Nothing to spread them with: they stay, rather than vanish.
    expect(spreadSiblings([c("a", "x"), c("b", "x")]).map((x) => x.id)).toEqual([
      "a",
      "b",
    ]);
  });
});
