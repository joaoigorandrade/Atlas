// The normalized run store: rows in, a drawable run out, and a delete that
// leaves nothing behind.
//
// These three properties are the whole point of the normalization, and each of
// them used to be untestable — a run was two JSONB columns, so "is the map
// still consistent" and "did deleting a topic take its cards" were questions
// about a blob rather than about a schema.
//
// It runs against the fixture tables (lib/server/fixtures.ts), which the app
// itself now uses in fixture mode — so this exercises the same `store.ts` the
// live path does, not a second implementation of it.

import { beforeEach, describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { FIXTURE_USER_ID, fixtureSupabase } from "@/lib/server/fixtures";
import { resetTables, seededTables } from "@/lib/server/fixtureTables";
import {
  applyNodeDeltas,
  createTopic,
  deleteCards,
  deleteNodes,
  deleteTopic,
  gradeCard,
  loadCards,
  loadLibrary,
  loadTopic,
  putCards,
  putContent,
  readContentRows,
  setSuspended,
  undoGrade,
} from "@/lib/server/store";
import { newStoredCard } from "@/lib/fsrs";
import type { ConceptGraph } from "@/lib/curriculum";
import type { StoredCard } from "@/lib/fsrs";

const db = () => fixtureSupabase() as unknown as SupabaseClient;

const graph: ConceptGraph = {
  nodes: [
    { id: "a", label: "A", state: "unknown", g: 0, week: 0, x: 1, y: 2 },
    { id: "b", label: "B", state: "unknown", g: 1, week: 0, x: 3, y: 4 },
  ],
  edges: [["a", "b", false]],
};

const card = (id: string, nodeId: string): StoredCard =>
  ({
    id,
    nodeId,
    type: "recall",
    source: "Retain",
    back: "…",
    fsrs: { due: "2026-01-01T00:00:00.000Z" },
  }) as unknown as StoredCard;

// Built the way the app builds one: a bare topic, then the map as node deltas.
// `createTopic` used to take a whole `graph`, but neither client ever sent one.
const makeTopic = async (subject = "Linear Algebra") => {
  const topic = await createTopic(db(), FIXTURE_USER_ID, { subject });
  await applyNodeDeltas(
    db(),
    FIXTURE_USER_ID,
    topic.id,
    graph.nodes.map((n) => ({
      ...n,
      ...(n.id === "b" ? { prereqs: ["a"] } : null),
    })),
  );
  return topic;
};

beforeEach(resetTables);

describe("a run, stored as rows", () => {
  it("comes back as the graph, states and positions a map draws", async () => {
    const topic = await makeTopic();
    const loaded = await loadTopic(db(), topic.id);
    expect(loaded?.graph.nodes.map((n) => n.id).sort()).toEqual(["a", "b"]);
    expect(loaded?.graph.edges).toEqual([["a", "b", false]]);
    // Positions are their own map because the browser draws from it and never
    // from the node's generated coordinates.
    expect(loaded?.positions.a).toEqual({ x: 1, y: 2 });
    expect(loaded?.states).toEqual({ a: "unknown", b: "unknown" });
  });

  it("writes one node when one node changed", async () => {
    const topic = await makeTopic();
    await applyNodeDeltas(db(), FIXTURE_USER_ID, topic.id, [
      { id: "b", state: "mastered", x: 99 },
    ]);
    const loaded = await loadTopic(db(), topic.id);
    expect(loaded?.states).toEqual({ a: "unknown", b: "mastered" });
    expect(loaded?.positions.b).toEqual({ x: 99, y: 4 });
    // The node it did not name is untouched — the property that makes a drag
    // safe to send as a delta at all.
    expect(loaded?.positions.a).toEqual({ x: 1, y: 2 });
  });

  it("creates a node the client invented, with its prerequisite edge", async () => {
    const topic = await makeTopic();
    // `spawnGap` invents a gap node client-side; the same call that sets its
    // state has to be able to create it.
    await applyNodeDeltas(db(), FIXTURE_USER_ID, topic.id, [
      { id: "b-gap", state: "gap", isGap: true, label: "Gap", prereqs: ["b"] },
    ]);
    const loaded = await loadTopic(db(), topic.id);
    expect(loaded?.graph.nodes.find((n) => n.id === "b-gap")?.gap).toBe(true);
    expect(loaded?.graph.edges).toContainEqual(["b", "b-gap", true]);
  });

  it("never mixes column shapes in one upsert", async () => {
    // PostgREST pads a batch out to the union of its rows' keys and writes
    // NULL where a row is silent, so a spawned gap (no `kind`, no
    // `phase_plan`) travelling beside a full node wrote NULL into two NOT NULL
    // columns — a 502 that wedged every later write for that run. The fixture
    // tables merge per row and can't reproduce that, so the property pinned
    // here is the one that prevents it: every statement is homogeneous.
    const topic = await makeTopic();
    const client = db();
    const batches: Array<Array<Record<string, unknown>>> = [];
    const from = client.from.bind(client);
    client.from = ((table: string) => {
      const table_ = from(table);
      if (table !== "nodes") return table_;
      const upsert = table_.upsert.bind(table_);
      table_.upsert = ((
        rows: Array<Record<string, unknown>>,
        opts: Parameters<typeof upsert>[1],
      ) => {
        batches.push(rows);
        return upsert(rows, opts);
      }) as typeof table_.upsert;
      return table_;
    }) as typeof client.from;

    await applyNodeDeltas(client, FIXTURE_USER_ID, topic.id, [
      { id: "a", kind: "fact", phasePlan: ["consume", "retain"], state: "learning" },
      { id: "b-gap", state: "gap", isGap: true, label: "Gap" },
    ]);
    expect(batches.length).toBe(2);
    for (const rows of batches) {
      const shapes = new Set(rows.map((r) => Object.keys(r).sort().join(",")));
      expect(shapes.size).toBe(1);
    }
    const loaded = await loadTopic(db(), topic.id);
    expect(loaded?.graph.nodes.find((n) => n.id === "b-gap")?.gap).toBe(true);
  });

  it("takes a resolved gap's edges out with it", async () => {
    const topic = await makeTopic();
    await deleteNodes(db(), topic.id, ["b"]);
    const loaded = await loadTopic(db(), topic.id);
    expect(loaded?.graph.nodes.map((n) => n.id)).toEqual(["a"]);
    expect(loaded?.graph.edges).toEqual([]);
  });
});

describe("cards, stored by topic", () => {
  it("round-trips one card without touching the deck around it", async () => {
    const topic = await makeTopic();
    await putCards(db(), FIXTURE_USER_ID, topic.id, [card("c1", "a"), card("c2", "b")]);
    const reworded = { ...card("c1", "a"), back: "reworded" } as StoredCard;
    await putCards(db(), FIXTURE_USER_ID, topic.id, [reworded]);

    const loaded = await loadTopic(db(), topic.id);
    expect(loaded?.cards).toHaveLength(2);
    expect(loaded?.cards.find((c) => c.id === "c1")?.back).toBe("reworded");
    expect(loaded?.cards.find((c) => c.id === "c2")?.back).toBe("…");
  });

  it("keeps a held card's scheduler state whatever a card write says", async () => {
    // A tab loaded this morning re-sending its copy must not undo a review
    // the phone made at noon: only a grade moves `fsrs`.
    const topic = await makeTopic();
    await putCards(db(), FIXTURE_USER_ID, topic.id, [card("c1", "a")]);
    const stale = {
      ...card("c1", "a"),
      suspended: true,
      fsrs: { due: "2027-06-01T00:00:00.000Z" },
    } as StoredCard;
    await putCards(db(), FIXTURE_USER_ID, topic.id, [stale]);
    const [held] = await loadCards(db(), topic.id);
    expect(held.fsrs.due).toBe("2026-01-01T00:00:00.000Z");
    expect(held.suspended).toBeUndefined();
  });

  it("never touches a held card's schedule, even with a grade mid-save", async () => {
    // The save read the card, the phone's grade landed, the save wrote back
    // what it had read: the review was gone while its log row stayed.
    const topic = await makeTopic();
    await putCards(db(), FIXTURE_USER_ID, topic.id, [card("c1", "a")]);
    const rows = seededTables.get("cards")!;
    const before = { ...rows[0] };
    await putCards(db(), FIXTURE_USER_ID, topic.id, [
      { ...card("c1", "a"), back: "new" } as StoredCard,
      card("c2", "a"),
    ]);
    const held = rows.find((r) => r.id === "c1") ?? seededTables.get("cards")![0];
    expect(held.fsrs).toBe(before.fsrs);
    expect(seededTables.get("cards")).toHaveLength(2);
  });

  it("rewrites a card in place rather than stacking a duplicate", async () => {
    // Connect mints a card per confirmed link under the link's own id; redoing
    // the phase must not reset the scheduler state by adding a second one.
    const topic = await makeTopic();
    await putCards(db(), FIXTURE_USER_ID, topic.id, [card("a-connect-b", "a")]);
    await putCards(db(), FIXTURE_USER_ID, topic.id, [card("a-connect-b", "a")]);
    const loaded = await loadTopic(db(), topic.id);
    expect(loaded?.cards).toHaveLength(1);
  });
});

describe("grading, through the server", () => {
  const at = new Date("2026-07-20T12:00:00Z");
  const fresh = (id: string) =>
    newStoredCard(
      { id, nodeId: "a", type: "why", source: "Consume", front: "?", back: "!" },
      at,
    );
  const reviews = () => seededTables.get("card_reviews") ?? [];

  it("schedules the card and logs the review", async () => {
    const topic = await makeTopic();
    await putCards(db(), FIXTURE_USER_ID, topic.id, [fresh("c1")]);
    const out = await gradeCard(db(), FIXTURE_USER_ID, topic.id, "c1", "good", {
      now: at,
      durationMs: 4200,
      expectReps: 0,
    });
    expect(out?.kind).toBe("graded");
    const [held] = await loadCards(db(), topic.id);
    expect(held.fsrs.reps).toBe(1);
    expect(held.fsrs.last_review).toBe(at.toISOString());
    expect(reviews()).toHaveLength(1);
    expect(reviews()[0]).toMatchObject({
      card_id: "c1",
      rating: "good",
      duration_ms: 4200,
    });
  });

  it("refuses a grade made on a copy the store has moved past", async () => {
    const topic = await makeTopic();
    await putCards(db(), FIXTURE_USER_ID, topic.id, [fresh("c1")]);
    await gradeCard(db(), FIXTURE_USER_ID, topic.id, "c1", "good", { now: at });
    const out = await gradeCard(db(), FIXTURE_USER_ID, topic.id, "c1", "again", {
      now: at,
      expectReps: 0,
    });
    expect(out?.kind).toBe("conflict");
    expect(out?.card.fsrs.reps).toBe(1);
    expect(reviews()).toHaveLength(1);
  });

  it("lets only one of two simultaneous grades write", async () => {
    const topic = await makeTopic();
    await putCards(db(), FIXTURE_USER_ID, topic.id, [fresh("c1")]);
    // Both read the card at rep 0 before either writes: the phone and the
    // browser grading the same card in the same instant.
    const [a, b] = await Promise.all([
      gradeCard(db(), FIXTURE_USER_ID, topic.id, "c1", "good", {
        now: at,
        expectReps: 0,
      }),
      gradeCard(db(), FIXTURE_USER_ID, topic.id, "c1", "again", {
        now: at,
        expectReps: 0,
      }),
    ]);
    expect([a?.kind, b?.kind].sort()).toEqual(["conflict", "graded"]);
    expect(reviews()).toHaveLength(1);
    expect((await loadCards(db(), topic.id))[0].fsrs.reps).toBe(1);
  });

  it("takes a card's review log with it when the card is deleted", async () => {
    const topic = await makeTopic();
    await putCards(db(), FIXTURE_USER_ID, topic.id, [fresh("c1")]);
    await gradeCard(db(), FIXTURE_USER_ID, topic.id, "c1", "good", { now: at });
    await deleteCards(db(), topic.id, ["c1"]);
    expect(reviews()).toHaveLength(0);
  });

  it("undoes the latest review exactly, and only that one", async () => {
    const topic = await makeTopic();
    await putCards(db(), FIXTURE_USER_ID, topic.id, [fresh("c1")]);
    const [before] = await loadCards(db(), topic.id);
    await gradeCard(db(), FIXTURE_USER_ID, topic.id, "c1", "again", { now: at });
    const undone = await undoGrade(db(), topic.id, "c1");
    expect(undone?.fsrs).toEqual(before.fsrs);
    const [held] = await loadCards(db(), topic.id);
    expect(held.fsrs).toEqual(before.fsrs);
    expect(reviews()).toHaveLength(0);
    // Nothing left to take back.
    expect(await undoGrade(db(), topic.id, "c1")).toBeNull();
  });

  it("suspends and restores a card", async () => {
    const topic = await makeTopic();
    await putCards(db(), FIXTURE_USER_ID, topic.id, [fresh("c1")]);
    await setSuspended(db(), topic.id, ["c1"], true);
    expect((await loadCards(db(), topic.id))[0].suspended).toBe(true);
    await setSuspended(db(), topic.id, ["c1"], false);
    expect((await loadCards(db(), topic.id))[0].suspended).toBeUndefined();
  });
});

describe("deleting a topic", () => {
  it("leaves nothing of it behind", async () => {
    const topic = await makeTopic();
    await putCards(db(), FIXTURE_USER_ID, topic.id, [card("c1", "a")]);
    await putContent(
      db(),
      FIXTURE_USER_ID,
      topic.id,
      { nodeId: "a", kind: "consume" },
      { cacheKey: "deadbeef" },
    );

    await deleteTopic(db(), topic.id);

    for (const table of [
      "topics",
      "nodes",
      "edges",
      "cards",
      "card_reviews",
      "node_content",
    ]) {
      const rows = (seededTables.get(table) ?? []).filter(
        (r) => r.topic_id === topic.id || r.id === topic.id,
      );
      expect({ table, rows }).toEqual({ table, rows: [] });
    }
  });

  it("does not take another topic with it", async () => {
    const first = await makeTopic();
    const second = await makeTopic("Kalman Filters");
    await deleteTopic(db(), first.id);
    const library = await loadLibrary(db());
    expect(library.map((t) => t.subject)).toEqual(["Kalman Filters"]);
    expect((await loadTopic(db(), second.id))?.graph.nodes).toHaveLength(2);
  });
});

describe("generated content", () => {
  it("stores the pointer and the payload, so a version bump cannot empty it", async () => {
    const topic = await makeTopic();
    await putContent(
      db(),
      FIXTURE_USER_ID,
      topic.id,
      { nodeId: "a", kind: "model", variant: "c1:eli5" },
      { cacheKey: "abc123", payload: { beats: [{ title: "one" }] } },
    );
    const [row] = await readContentRows(db(), topic.id, []);
    expect(row).toMatchObject({
      nodeId: "a",
      kind: "model",
      variant: "c1:eli5",
      cacheKey: "abc123",
      payload: { beats: [{ title: "one" }] },
    });
  });

  it("keeps the payload when a later write carries only the pointer", async () => {
    const topic = await makeTopic();
    const at = { nodeId: "a", kind: "consume" };
    await putContent(db(), FIXTURE_USER_ID, topic.id, at, {
      cacheKey: "one",
      payload: { chunks: [{ id: "c1" }] },
    });
    // A warm that found the row already in the shared cache knows the address
    // and nothing else. It must not blank what the topic already owns.
    await putContent(db(), FIXTURE_USER_ID, topic.id, at, { cacheKey: "two" });
    const [row] = await readContentRows(db(), topic.id, []);
    expect(row.cacheKey).toBe("two");
    expect(row.payload).toEqual({ chunks: [{ id: "c1" }] });
  });

  it("replaces the row for an address rather than accumulating them", async () => {
    const topic = await makeTopic();
    for (const key of ["one", "two"])
      await putContent(
        db(),
        FIXTURE_USER_ID,
        topic.id,
        { nodeId: "a", kind: "consume" },
        { cacheKey: key },
      );
    const rows = await readContentRows(db(), topic.id, []);
    expect(rows).toHaveLength(1);
    expect(rows[0].cacheKey).toBe("two");
  });
});
