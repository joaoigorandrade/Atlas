// A continent's Review pass: every member map's cards as one deck, sorted
// together, and every card routable back to the map it came from.

import { describe, expect, it } from "vitest";
import { gradeStoredCard, newStoredCard, type StoredCard } from "@/lib/fsrs";
import { todaysQueue } from "@/lib/fsrsQueue";
import {
  buildDeck,
  deckNodeLabel,
  keyCard,
  unkey,
  unkeyCard,
} from "@/components/atlas/continentDeck";
import { emptyGraph, type ConceptGraph } from "@/lib/curriculum";

const now = new Date("2026-07-20T12:00:00Z");
const DAY = 86_400_000;

const card = (id: string, nodeId: string, atoms?: string[]): StoredCard =>
  newStoredCard(
    { id, nodeId, type: "recall", source: "Retain", front: id, back: "b", atoms },
    new Date(now.getTime() - 60 * DAY),
  );

/** A card graded `good` at `at`, so it is a graduated review due later. */
const reviewed = (c: StoredCard, at: Date): StoredCard => gradeStoredCard(c, "good", at);

const graph = (labels: Record<string, string>): ConceptGraph => ({
  ...emptyGraph(),
  nodes: Object.entries(labels).map(([id, label]) => ({ id, label }) as never),
});

describe("continent deck", () => {
  it("keeps two maps' same ids apart and routes them home", () => {
    const d = buildDeck("c1", [
      {
        topicId: "A",
        subject: "Alpha",
        graph: graph({ n1: "Ions" }),
        cards: [card("r1", "n1")],
      },
      {
        topicId: "B",
        subject: "Beta",
        graph: graph({ n1: "Waves" }),
        cards: [card("r1", "n1")],
      },
    ]);
    const ids = d.cards.map((c) => c.id);
    expect(new Set(ids).size).toBe(2);
    expect(ids.map((i) => unkey(i))).toEqual([
      { topicId: "A", id: "r1" },
      { topicId: "B", id: "r1" },
    ]);
    expect(deckNodeLabel(d, d.cards[1].nodeId)).toBe("Waves");
    expect(unkeyCard(d.cards[0])).toEqual(card("r1", "n1"));
  });

  it("namespaces atoms, so two maps' cards are never siblings", () => {
    const k = keyCard("A", card("r1", "n1", ["s1.a1"]));
    expect(k.atoms).toEqual([`${k.id.split("r1")[0]}s1.a1`]);
    expect(unkeyCard(k).atoms).toEqual(["s1.a1"]);
  });

  it("sorts the due cards of every map as one queue", () => {
    // B's review is the most overdue; A's is barely due; each has a new card.
    const aOld = reviewed(card("a-rev", "n1"), new Date(now.getTime() - 10 * DAY));
    const bOld = reviewed(card("b-rev", "n1"), new Date(now.getTime() - 40 * DAY));
    const d = buildDeck("c1", [
      {
        topicId: "A",
        subject: "A",
        graph: graph({}),
        cards: [card("a-new", "n2"), aOld],
      },
      {
        topicId: "B",
        subject: "B",
        graph: graph({}),
        cards: [bOld, card("b-new", "n2")],
      },
    ]);
    const order = todaysQueue(d.cards, now).map((c) => unkey(c.id));
    const reviews = order.filter((o) => o?.id.endsWith("rev"));
    // Reviews before new cards, interleaved across maps by due date.
    expect(order.slice(0, reviews.length)).toEqual(reviews);
    expect(reviews[0]?.topicId).toBe("B");
    expect(new Set(order.map((o) => o?.topicId))).toEqual(new Set(["A", "B"]));
  });
});
