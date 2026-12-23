import { beforeEach, describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  consumeSignals,
  explainSignals,
  explainStart,
  noted,
  noteSignals,
  performSignals,
  performStart,
  spineStanding,
  type CardEvidence,
  type ConsumeChunk,
  type ConsumeProgress,
  type ExplainContent,
  type PerformContent,
} from "@/lib/curriculum";
import { newStoredCard, reviewStoredCard } from "@/lib/fsrs";
import { FIXTURE_USER_ID, fixtureSupabase } from "@/lib/server/fixtures";
import { resetTables, seedTable } from "@/lib/server/fixtureTables";
import { capSpines, targets } from "@/lib/server/examJob";
import { spineFixture } from "@/lib/server/fixturesSpine";
import { createTopic, putCards, weakSpines, withSpines } from "@/lib/server/store";

const spine = spineFixture({ nodeId: "a", nodeLabel: "A" });
const chunks = [
  { id: "s1", covers: ["K1", "K2"] },
  { id: "s2", covers: ["K2", "E1"] },
  { id: "s3" },
] as ConsumeChunk[];
const progress = {
  checks: {
    s1: { oi: 0, correct: true },
    s2: { oi: 1, correct: false },
    s3: { oi: 0, correct: true },
  },
} as unknown as ConsumeProgress;
const performContent = {
  steps: [
    { id: "p1", spine: ["E1"] },
    { id: "p2", spine: ["C1"] },
    { id: "p3", spine: ["C2"] },
  ],
} as PerformContent;
const DAY = 86_400_000;
const T0 = Date.parse("2026-12-01T10:00:00Z");
const card = (id: string, source: string, ids: string[], at = T0) =>
  newStoredCard(
    { id, nodeId: "a", type: "why", source, front: "?", back: "!", spine: ids } as never,
    new Date(at),
  );

describe("what a phase says about the spine", () => {
  it("reads each section's check for the items it covers", () => {
    expect(consumeSignals(chunks, progress)).toEqual([
      { phase: "consume", spine: ["K1", "K2"], passed: true },
      { phase: "consume", spine: ["K2", "E1"], passed: false },
    ]);
    expect(consumeSignals(undefined, undefined)).toEqual([]);
  });

  it("holds the trap only on a first reply that defused it", () => {
    const content = { spine: ["M1"] } as ExplainContent;
    const s = explainStart("a");
    expect(explainSignals(content, s)).toEqual([]);
    expect(explainSignals(content, { ...s, done: true })[0].passed).toBe(true);
    expect(explainSignals(content, { ...s, done: true, tried: [2] })[0].passed).toBe(
      false,
    );
  });

  it("counts a wrong step as a miss and a step left out as nothing", () => {
    const s = {
      ...performStart("a"),
      reported: true,
      ran: { p1: "good", p2: "confused", p3: "skipped" } as const,
    };
    expect(performSignals(performContent, s)).toEqual([
      { phase: "perform", spine: ["E1"], passed: true },
      { phase: "perform", spine: ["C1"], passed: false },
    ]);
    expect(performSignals(performContent, { ...s, reported: false })).toEqual([]);
  });
});

describe("spineStanding", () => {
  it("starts untested, and reads a pass still open", () => {
    expect(new Set(Object.values(spineStanding(spine, {})))).toEqual(
      new Set(["untested"]),
    );
    expect(spineStanding(spine, { chunks, progress })).toMatchObject({
      K1: "held",
      K2: "missed", // one section held it and the other did not
      E1: "missed",
      C1: "untested",
    });
  });

  it("lets the latest evidence win, whichever phase it came from", () => {
    const signal = (passed: boolean) => [
      { phase: "perform" as const, spine: ["E1"], passed },
    ];
    const slots = {
      consume: { opensAt: 0, ...noteSignals(undefined, signal(true), T0) },
    };
    expect(spineStanding(spine, { chunks, progress, slots }).E1).toBe("held");
    // A card on the same item, missed the next day…
    const missed = reviewStoredCard(
      card("k", "Retain", ["E1"]),
      "again",
      new Date(T0 + DAY),
    ).card;
    expect(spineStanding(spine, { slots, cards: [missed] }).E1).toBe("missed");
    // …and the concept performed again after that.
    const later = { consume: noteSignals(slots, signal(true), T0 + 2 * DAY) };
    expect(spineStanding(spine, { slots: later, cards: [missed] }).E1).toBe("held");
    expect(Object.keys(noted(later))).toEqual(["E1"]);
  });

  it("reads a card by its last grade, and an unanswered one only as an exam miss", () => {
    const at = (c: CardEvidence) => spineStanding(spine, { cards: [c] }).K1;
    const fresh = card("n", "Retain", ["K1"]);
    expect(at(fresh)).toBe("untested");
    expect(at(card("x", "Exam", ["K1"]))).toBe("missed");
    let c = reviewStoredCard(fresh, "good", new Date(T0)).card;
    expect(at(c)).toBe("held");
    c = reviewStoredCard(c, "good", new Date(T0 + DAY)).card;
    c = reviewStoredCard(c, "again", new Date(T0 + 9 * DAY)).card;
    expect(at(c)).toBe("missed");
    c = reviewStoredCard(c, "good", new Date(T0 + 10 * DAY)).card;
    expect(at(c)).toBe("held"); // a lapse since recovered is not a weakness
  });
});

describe("the exam's weak items", () => {
  beforeEach(resetTables);
  const db = () => fixtureSupabase() as unknown as SupabaseClient;
  const attempt = (topic_id: string, spineId: string, passed: boolean, at: number) => ({
    topic_id,
    node_id: "a",
    phase: "consume",
    passed: true,
    detail: { clean: true, signals: [{ phase: "consume", spine: [spineId], passed }] },
    at: new Date(at).toISOString(),
  });

  it("are the ones last missed, in a phase or on a card", async () => {
    const { id } = await createTopic(db(), FIXTURE_USER_ID, { subject: "S" });
    seedTable("phase_attempts", [
      attempt(id, "K1", true, T0 + DAY),
      attempt(id, "K1", false, T0),
      attempt(id, "E1", false, T0),
      { ...attempt(id, "C1", false, T0), detail: { signals: "junk" } },
      { ...attempt(id, "C1", false, T0), detail: null },
    ]);
    await putCards(db(), FIXTURE_USER_ID, id, [card("x", "Exam", ["M1"])]);
    expect([...(await weakSpines(db(), id, ["a"])).get("a")!].sort()).toEqual([
      "E1",
      "M1",
    ]);

    seedTable("node_content", [
      { topic_id: id, node_id: "a", kind: "spine", variant: "", payload: { spine } },
    ]);
    const out = await withSpines(db(), {
      kind: "exam",
      topicId: id,
      pool: [{ id: "a", label: "A" }],
    } as never);
    const items = (out as { spines: Record<string, { id: string; weak?: boolean }[]> })
      .spines.a;
    expect(items.filter((i) => i.weak).map((i) => i.id)).toEqual(["E1", "M1"]);
  });
});

describe("what the exam may target", () => {
  const full = [
    "K",
    "K",
    "K",
    "K",
    "K",
    "K",
    "C",
    "C",
    "C",
    "C",
    "E",
    "E",
    "E",
    "E",
    "M",
    "M",
    "M",
  ].map((b, i, all) => ({
    id: `${b}${all.slice(0, i + 1).filter((x) => x === b).length}`,
    text: "x",
  }));

  it("shares ten places over the buckets, so edges and traps stay in", () => {
    expect(
      targets(full)
        .map((i) => i.id)
        .join(" "),
    ).toBe("K1 K2 K3 C1 C2 C3 E1 E2 M1 M2");
  });

  it("puts a missed item first in its own bucket, and says so", () => {
    const weak = full.map((i) =>
      i.id === "K6" || i.id === "M3" ? { ...i, weak: true } : i,
    );
    const out = capSpines({ a: weak }, [{ id: "a" }]).a;
    expect(out.map((i) => i.id).join(" ")).toBe("K6 K1 K2 C1 C2 C3 E1 E2 M3 M1");
    expect(out.filter((i) => i.weak).map((i) => i.id)).toEqual(["K6", "M3"]);
  });
});
