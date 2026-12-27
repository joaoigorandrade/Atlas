import { describe, expect, it } from "vitest";
import {
  CARD_MINUTES,
  MAX_TRIPS,
  retainBudget,
  retainCounts,
  retainDeck,
  retainQueueLabel,
  retainReducer,
  suggestGrade,
  retainStart,
  reviewCard,
  type RetainAction,
  type RetainContent,
  type RetainSession,
  type ReviewCard,
} from "@/lib/curriculum";
import { forecastRows, retainContentFromStore } from "@/lib/fsrsQueue";
import {
  dueCards,
  gradeStoredCard,
  intervalLabels,
  newStoredCard,
  nodeRetention,
  RETENTION_TARGET,
  fmtInterval,
  queueOf,
  returnsThisPass,
  withSchedule,
} from "@/lib/fsrs";

const now = new Date("2026-07-20T12:00:00Z");

function card(id: string) {
  return newStoredCard(
    {
      id,
      nodeId: "n1",
      type: "why",
      source: "Connect",
      front: "front?",
      back: "back.",
    },
    now,
  );
}

describe("FSRS store (#21)", () => {
  it("a new card is due immediately", () => {
    expect(dueCards([card("a")], now).length).toBe(1);
  });

  it("'good' schedules the card into the future — it leaves today's queue", () => {
    const graded = gradeStoredCard(card("a"), "good", now);
    expect(Date.parse(graded.fsrs.due)).toBeGreaterThan(now.getTime());
    expect(dueCards([graded], now).length).toBe(0);
  });

  it("'again' reschedules within minutes — it stays in today's orbit", () => {
    const graded = gradeStoredCard(card("a"), "again", now);
    const dueInMs = Date.parse(graded.fsrs.due) - now.getTime();
    expect(dueInMs).toBeLessThan(30 * 60_000);
    expect(graded.fsrs.lapses + graded.fsrs.reps).toBeGreaterThan(0);
  });

  it("repeated 'good' grades grow the interval (real spacing)", () => {
    let c = gradeStoredCard(card("a"), "good", now);
    const first = Date.parse(c.fsrs.due) - now.getTime();
    const later = new Date(Date.parse(c.fsrs.due) + 1000);
    c = gradeStoredCard(c, "good", later);
    const second = Date.parse(c.fsrs.due) - later.getTime();
    expect(second).toBeGreaterThan(first);
  });

  it("interval labels differ per grade and come from the scheduler", () => {
    const labels = intervalLabels(card("a"), now);
    expect(labels.again).not.toBe(labels.easy);
  });

  it("forecast counts match the card table exactly", () => {
    const dueCard = card("a");
    const scheduled = gradeStoredCard(card("b"), "good", now);
    const rows = forecastRows([dueCard, scheduled], now);
    expect(rows[0].count).toBe("1 card");
    const weekCount = Number(rows[1].count.split(" ")[0]);
    const solidCount = Number(rows[2].count.split(" ")[0]);
    expect(weekCount + solidCount).toBe(1);
  });

  it("deals every due card: the daily minutes are a target, not a cut", () => {
    const many = Array.from({ length: 20 }, (_, i) => card(`c${i}`));
    const content = retainContentFromStore(many, 6, now);
    expect(content.cards.length).toBe(20);
    expect(content.budgetMin).toBe(6);
  });

  it("deals nothing once every card is scheduled ahead", () => {
    const scheduled = gradeStoredCard(card("b"), "good", now);
    expect(retainContentFromStore([scheduled], 60, now).cards).toEqual([]);
  });
});

describe("withSchedule — a card minted by a client that has no scheduler", () => {
  const bare = {
    id: "agencia-connect-incentivos",
    nodeId: "agencia",
    type: "why" as const,
    source: "Connect",
    front: "Agência ↔ Incentivos: qual é a conexão?",
    back: "Sem agência o incentivo não tem em quem agir.",
  };

  it("gets scheduler state, and is due now", () => {
    const [filled] = withSchedule([bare], now);
    expect(filled.fsrs.due).toBeTruthy();
    expect(dueCards([filled], now).length).toBe(1);
    expect(filled.back).toBe(bare.back);
  });

  it("leaves a graded card's own state alone", () => {
    const graded = gradeStoredCard(card("a"), "good", now);
    expect(withSchedule([graded], now)[0].fsrs.due).toBe(graded.fsrs.due);
  });
});

// ---- the pass over today's deck ------------------------------------------

describe("retain: the pass over the deck", () => {
  const deckCard = (id: string): ReviewCard => ({
    id,
    type: "recall",
    source: "Consume",
    node: "n1",
    front: `Q ${id}`,
    back: `A ${id}`,
    fails: true,
  });
  const content: RetainContent = {
    budgetMin: 6,
    cards: [deckCard("a"), deckCard("b")],
  };
  const step = (s: RetainSession, a: RetainAction) => retainReducer(s, a, content);

  it("keeps the answer written before the flip, and the judge's read of it (W4.3)", () => {
    let s = step(retainStart(), { type: "flip", sure: 1, said: "  A a  " });
    expect(s.said).toBe("A a");
    // A verdict for a card the learner has already left is dropped.
    expect(
      step(s, { type: "suggest", idx: 1, grade: "good", read: "x" }).suggest,
    ).toBeUndefined();
    s = step(s, { type: "suggest", idx: 0, grade: "good", read: "It came back." });
    expect(s.suggest).toEqual({ grade: "good", read: "It came back." });
    // Dealing the next card clears both.
    s = step(s, { type: "grade", grade: "good" });
    expect(s.said).toBeUndefined();
    expect(s.suggest).toBeUndefined();
    // An answer given only in the head leaves nothing to judge.
    expect(step(retainStart(), { type: "flip" }).said).toBeUndefined();
    expect(suggestGrade("good")).toBe("good");
    expect(suggestGrade("skipped")).toBe("again");
  });

  // The card as the scheduler left it — what the hook passes as `returns`.
  const again = (id: string): ReviewCard => ({ ...deckCard(id), queue: "learning" });

  it("deals a card again when its learning step lands inside the pass", () => {
    let s = retainStart();
    expect(retainDeck(s, content).length).toBe(2);

    s = step(step(s, { type: "flip" }), {
      type: "grade",
      grade: "again",
      returns: again("a"),
    });
    expect(s.stage).toBe("failed");
    // Three slots now: a, b, and a's next step.
    expect(retainDeck(s, content).length).toBe(3);
    expect(reviewCard(s, content).id).toBe("a");

    s = step(s, { type: "continue" });
    expect(reviewCard(s, content).id).toBe("b");
    // A Good that the scheduler puts out for days is done for today.
    s = step(step(s, { type: "flip" }), { type: "grade", grade: "good" });
    expect(reviewCard(s, content).id).toBe("a");
    // The second trip carries the scheduler's newer state, not the first's.
    expect(reviewCard(s, content).queue).toBe("learning");

    s = step(step(s, { type: "flip" }), { type: "grade", grade: "good" });
    expect(s.finished).toBe(true);
  });

  it("brings back a passed card too, when its step is short (a new card's 10 min)", () => {
    let s = step(retainStart(), { type: "flip" });
    s = step(s, { type: "grade", grade: "good", returns: again("a") });
    expect(s.stage).toBe("question");
    expect(retainDeck(s, content).map((c) => c.id)).toEqual(["a", "b", "a"]);
  });

  it("stops dealing a card nobody can answer after MAX_TRIPS", () => {
    let s = retainStart();
    for (let i = 0; i < 12 && !s.finished; i++) {
      const id = reviewCard(s, content).id;
      s = step(step(s, { type: "flip" }), {
        type: "grade",
        grade: "again",
        returns: again(id),
      });
      s = step(s, { type: "continue" });
    }
    expect(s.finished).toBe(true);
    const deck = retainDeck(s, content);
    expect(deck.filter((c) => c.id === "a").length).toBe(MAX_TRIPS);
  });

  it("grades by deck position, so the second trip does not repaint the first", () => {
    let s = retainStart();
    s = step(step(s, { type: "flip" }), {
      type: "grade",
      grade: "again",
      returns: again("a"),
    });
    s = step(s, { type: "continue" });
    s = step(step(s, { type: "flip" }), { type: "grade", grade: "good" });
    s = step(step(s, { type: "flip" }), { type: "grade", grade: "good" });
    // Slot 0 keeps the miss it earned; slot 2 is the same card, answered.
    expect(s.done[0]).toBe("again");
    expect(s.done[2]).toBe("good");
  });

  it("budgets the requeued card as real work", () => {
    let s = retainStart();
    s = step(step(s, { type: "flip" }), {
      type: "grade",
      grade: "again",
      returns: again("a"),
    });
    // Three cards at 1.5 min each — the minutes owed grew with the deck.
    expect(retainBudget(s, content).total).toBe(3);
    expect(retainBudget(s, content).spent).toBe(Math.round(CARD_MINUTES));
  });

  it("counts a suspended card as behind the learner, not still to do", () => {
    const s = step(retainStart(), { type: "skip" });
    const { doneCount, total } = retainBudget(s, content);
    expect(total).toBe(content.cards.length);
    expect(doneCount).toBe(1);
    // The fail stage: the card on screen is graded, so it counts too.
    const failed = step(step(retainStart(), { type: "flip" }), {
      type: "grade",
      grade: "again",
    });
    expect(retainBudget(failed, content).doneCount).toBe(1);
  });

  it("counts what's left in each of Anki's queues, the card on screen included", () => {
    const mixed: RetainContent = {
      budgetMin: 6,
      cards: [
        { ...deckCard("a"), queue: "new" },
        { ...deckCard("b"), queue: "review" },
      ],
    };
    let s = retainStart();
    expect(retainCounts(s, mixed)).toEqual({ new: 1, learning: 0, review: 1 });
    s = retainReducer(s, { type: "flip" }, mixed);
    s = retainReducer(s, { type: "grade", grade: "good", returns: again("a") }, mixed);
    // "a" left the new queue and is back as a learning card.
    expect(retainCounts(s, mixed)).toEqual({ new: 0, learning: 1, review: 1 });
  });
});

describe("retain: the queue chip counts in whole cards", () => {
  const only: RetainContent = {
    budgetMin: 6,
    cards: [
      { id: "a", type: "recall", source: "Consume", node: "n1", front: "Q", back: "A" },
    ],
  };
  it("says one card, not one cards", () => {
    // Visible on the live chip the moment the language fix stopped forcing it
    // to English, where "1 cards" read exactly as badly.
    expect(retainQueueLabel(retainStart(), only, "pt-BR")).toContain("1 cartão");
    expect(retainQueueLabel(retainStart(), only, "en")).toContain("1 card");
    expect(retainQueueLabel(retainStart(), only, "pt-BR")).not.toContain("cartões");
  });
});

// W4.2 — mastered cities fade as their review deck comes due.
describe("nodeRetention", () => {
  const day = 86_400_000;
  const t0 = new Date("2026-10-01T12:00:00Z");
  const card = (id: string, nodeId: string) =>
    newStoredCard({ id, nodeId, type: "recall", source: "t", front: "f", back: "b" }, t0);

  it("is the mean retrievability of a node's reviewed cards, falling with time", () => {
    const reviewed = gradeStoredCard(card("a", "n"), "good", t0);
    const fresh = card("b", "m"); // never reviewed: nothing to fade yet
    const soon = nodeRetention([reviewed, fresh], new Date(t0.getTime() + day));
    const later = nodeRetention([reviewed, fresh], new Date(t0.getTime() + 60 * day));
    expect(Object.keys(soon)).toEqual(["n"]);
    expect(soon.n).toBeGreaterThan(later.n);
    expect(later.n).toBeLessThan(RETENTION_TARGET);
  });
});

// ---- Anki's queues and learning steps ---------------------------------------

describe("learning steps inside the pass", () => {
  it("sends a new card's Good out for days, and only a miss through learning", () => {
    const fresh = card("a");
    expect(queueOf(fresh)).toBe("new");
    // Good used to be a 10-minute step no pass ever waited for, so every new
    // card came back the next time Review opened, right or not.
    const good = gradeStoredCard(fresh, "good", now);
    expect(queueOf(good)).toBe("review");
    expect(Date.parse(good.fsrs.due) - now.getTime()).toBeGreaterThan(86_400_000);
    expect(returnsThisPass(good, now)).toBe(false);
    const stepped = gradeStoredCard(fresh, "again", now);
    expect(queueOf(stepped)).toBe("learning");
    const later = new Date(Date.parse(stepped.fsrs.due));
    const graduated = gradeStoredCard(stepped, "good", later);
    expect(queueOf(graduated)).toBe("review");
    // Graduated to days: done for today.
    expect(returnsThisPass(graduated, later)).toBe(false);
  });

  it("schedules a card the same in a cross-map deck as in its own map", () => {
    const start = gradeStoredCard(card("a"), "good", now);
    const at = new Date(Date.parse(start.fsrs.due) + 20 * 86_400_000);
    const plain = gradeStoredCard(start, "good", at);
    const keyed = gradeStoredCard({ ...start, id: `topic::${start.id}` }, "good", at);
    expect(keyed.fsrs.due).toBe(plain.fsrs.due);
  });

  it("brings a miss back, and lets an Easy go", () => {
    expect(returnsThisPass(gradeStoredCard(card("a"), "again", now), now)).toBe(true);
    expect(returnsThisPass(gradeStoredCard(card("a"), "easy", now), now)).toBe(false);
  });

  it("tags the dealt deck with each card's queue", () => {
    const deck = retainContentFromStore([card("a")], 6, now);
    expect(deck.cards[0].queue).toBe("new");
  });
});

describe("interval labels", () => {
  const min = 60_000;
  const day = 86_400_000;
  it("reads like Anki's buttons, hours and years included", () => {
    expect(fmtInterval(10 * min)).toBe("<10 min");
    expect(fmtInterval(3 * 60 * min)).toBe("3 h");
    expect(fmtInterval(4 * day)).toBe("4 d");
    expect(fmtInterval(60 * day)).toBe("2 mo");
    expect(fmtInterval(800 * day)).toBe("2 y");
  });

  it("agrees in number in Portuguese", () => {
    expect(fmtInterval(35 * day, "pt-BR")).toBe("1 mês");
    expect(fmtInterval(90 * day, "pt-BR")).toBe("3 meses");
    expect(fmtInterval(400 * day, "pt-BR")).toBe("1 ano");
  });

  it("falls back to English for a language it has no copy for", () => {
    // `GET /review?lang=fr` used to throw on the lookup and answer 500.
    expect(() => forecastRows([card("a")], now, "fr" as never)).not.toThrow();
  });
});
