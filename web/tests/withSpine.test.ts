import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { FIXTURE_USER_ID, fixtureSupabase } from "@/lib/server/fixtures";
import { resetTables, seededTables, seedTable } from "@/lib/server/fixtureTables";
import { spineFixture } from "@/lib/server/fixturesSpine";
import { resolveJob, type GenerateBody } from "@/lib/server/job";
import { applyNodeDeltas, createTopic, withTopicAxes } from "@/lib/server/store";
import type { SpineParams } from "@/lib/server/generate/spine";
import { withSpine, DIGEST_CAPS } from "@/lib/server/withSpine";
import { rememberGraph } from "@/lib/server/spineGraph";
import { warmSpines } from "@/lib/server/spineWarm";
import type { ConceptGraph, ConceptNode, MapNode } from "@/lib/curriculum";

// A phase and the warm before it must read one spine, or they write two passes.

const model = vi.hoisted(() => ({
  calls: [] as SpineParams[],
  run: null as null | ((p: SpineParams) => Promise<unknown>),
  after: [] as Promise<unknown>[],
}));
vi.mock("next/server", async (original) => ({
  ...(await original<typeof import("next/server")>()),
  after: (f: () => Promise<unknown>) => void model.after.push(f()),
}));
vi.mock("@/lib/server/generate/spine", async (original) => ({
  ...(await original<typeof import("@/lib/server/generate/spine")>()),
  generateSpine: (p: SpineParams) => {
    model.calls.push(p);
    return model.run!(p);
  },
}));

const db = () => fixtureSupabase() as unknown as SupabaseClient;
const node = (id: string, g: number, more: Partial<ConceptNode> = {}): ConceptNode => ({
  id,
  label: id.toUpperCase(),
  state: "unknown",
  g,
  week: 0,
  x: 0,
  y: 0,
  ...more,
});
// Rows out of order on purpose: the digests' order may not depend on it.
const graph: ConceptGraph = {
  nodes: [
    node("c", 2, { deeper: [{ label: "C II", summary: "More." }] }),
    node("b", 1),
    node("a", 0),
    node("z", 0),
    node("gap", 2, { gap: true }),
  ],
  edges: [
    ["a", "b", false],
    ["b", "c", false],
    ["c", "gap", true],
  ],
};

async function seedMap(subject = "Calculus", of: ConceptGraph = graph) {
  const topic = await createTopic(db(), FIXTURE_USER_ID, { subject, language: "en" });
  await applyNodeDeltas(
    db(),
    FIXTURE_USER_ID,
    topic.id,
    of.nodes.map((n) => ({ ...n, isGap: !!n.gap })),
  );
  seedTable(
    "edges",
    of.edges.map(([from_id, to_id, dashed]) => ({
      topic_id: topic.id,
      from_id,
      to_id,
      dashed: !!dashed,
    })),
  );
  return topic.id;
}
const storeSpine = (topicId: string, nodeId: string, mark = "stored") =>
  seedTable("node_content", [
    {
      topic_id: topicId,
      node_id: nodeId,
      kind: "spine",
      variant: "",
      payload: { spine: { ...spineFixture({ nodeId, nodeLabel: mark }) } },
    },
  ]);
const spineRows = () =>
  (seededTables.get("node_content") ?? []).filter((r) => r.kind === "spine");
const ask = (topicId: string, over: Partial<GenerateBody> = {}): GenerateBody =>
  ({
    kind: "consume",
    topicId,
    topic: "Calculus",
    nodeId: "c",
    nodeLabel: "C",
    prereqLabels: ["B"],
    interests: "",
    language: "en",
    ...over,
  }) as GenerateBody;
const stamp = (body: GenerateBody, generate = true) =>
  withSpine(db(), FIXTURE_USER_ID, body, { generate });

beforeEach(() => {
  resetTables();
  model.calls = [];
  model.after = [];
  model.run = async (p) => {
    await new Promise((r) => setTimeout(r, 5));
    return spineFixture(p);
  };
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("withSpine", () => {
  it("stamps what is stored, and drops what a client sent", async () => {
    const id = await seedMap();
    for (const n of ["a", "b", "c"]) storeSpine(id, n);
    const forged = spineFixture({ nodeId: "c", nodeLabel: "forged" });
    const out = await stamp(
      ask(id, { spine: forged, digests: [{ label: "forged", ideas: [], terms: [] }] }),
    );
    expect(model.calls).toEqual([]);
    expect(out!.spine!.ideas[0].text).toMatch(/^stored/);
    // The ancestors, in map order; never the unrelated concept or the gap.
    expect(out!.digests!.map((d) => d.label)).toEqual(["A", "B"]);
  });

  it("makes and files what is missing, once for three phases asking at once", async () => {
    const id = await seedMap();
    const kinds = ["consume", "explain", "perform"] as const;
    const out = await Promise.all(kinds.map((kind) => stamp(ask(id, { kind }))));
    expect(model.calls.map((p) => p.nodeId).sort()).toEqual(["a", "b", "c"]);
    expect(spineRows()).toHaveLength(3);
    expect(new Set(out.map((b) => JSON.stringify([b!.spine, b!.digests]))).size).toBe(1);
  });

  it("prefers a row another server filed while this one was writing", async () => {
    const id = await seedMap();
    for (const n of ["a", "b"]) storeSpine(id, n);
    model.run = async (p) => {
      storeSpine(id, "c", "theirs");
      return spineFixture(p);
    };
    expect((await stamp(ask(id)))!.spine!.ideas[0].text).toMatch(/^theirs/);
    expect(spineRows()).toHaveLength(3);
  });

  it("derives a spine from the topic's rows, not from what the caller says", async () => {
    const id = await seedMap();
    await stamp(ask(id, { topic: "Lies", nodeLabel: "Lies", priorLabels: ["Lies"] }));
    const c = model.calls.find((p) => p.nodeId === "c")!;
    expect(c).toMatchObject({ topic: "Calculus", nodeLabel: "C", level: 1 });
    expect(c.priorLabels).toEqual(["A", "B"]);
  });

  it("writes the phase without a spine when none can be made", async () => {
    const id = await seedMap();
    model.run = async () => {
      throw new Error("down");
    };
    const out = await stamp(ask(id));
    expect(out).toEqual(ask(id));
    expect(resolveJob(out!).key).toBe(resolveJob(ask(id)).key);
  });

  it("answers /api/content with the click's key, or a miss — never a model call", async () => {
    const id = await seedMap();
    expect(await stamp(ask(id), false)).toBeNull();
    for (const n of ["b", "c"]) storeSpine(id, n);
    // An ancestor's digest is a key input too.
    expect(await stamp(ask(id), false)).toBeNull();
    expect(model.calls).toEqual([]);
    const click = resolveJob((await stamp(ask(id)))!).key;
    const read = await stamp(ask(id), false);
    expect(resolveJob(read!).key).toBe(click);
    expect(click).not.toBe(resolveJob(ask(id)).key);
  });

  it("gives an older client that sends no boundary the same spine", async () => {
    const id = await seedMap();
    const web = await stamp(ask(id, { priorLabels: ["A", "B"], prefetch: true }));
    const ios = await stamp(ask(id));
    expect(ios!.spine).toEqual(web!.spine);
    expect(ios!.digests).toEqual(web!.digests);
  });

  it("leaves a gap alone, and another account's topic unread", async () => {
    const id = await seedMap();
    storeSpine(id, "c");
    expect(await stamp(ask(id, { nodeId: "gap" }))).not.toHaveProperty("spine");
    expect(await stamp(ask("someone-elses"))).not.toHaveProperty("spine");
    expect(model.calls).toEqual([]);
  });

  it("starts a deeper level where the level below stopped, before it has a row", async () => {
    const id = await seedMap();
    for (const n of ["a", "b", "c"]) storeSpine(id, n);
    const out = await stamp(ask(id, { nodeId: "c~2", nodeLabel: "C II" }));
    expect(model.calls).toHaveLength(1);
    expect(model.calls[0]).toMatchObject({ nodeId: "c~2", nodeLabel: "C II", level: 2 });
    expect(model.calls[0].taught!.map((i) => i.id)).toContain("K1");
    expect(out!.digests!.map((d) => d.label)).toEqual(["A", "B", "C"]);
  });

  it("stamps each concept of a Retain draft with its own spine", async () => {
    const id = await seedMap();
    storeSpine(id, "a");
    const forged = spineFixture({ nodeId: "b", nodeLabel: "forged" });
    const out = await stamp(
      ask(id, {
        kind: "retain",
        nodes: [
          { id: "a", label: "A", state: "mastered" },
          { id: "b", label: "B", state: "mastered", spine: forged },
        ],
      }),
    );
    expect(out!.nodes!.map((n) => n.spine!.nodeId)).toEqual(["a", "b"]);
    expect(out!.nodes![1].spine!.ideas[0].text).toMatch(/^B/);
    expect(out).not.toHaveProperty("digests");
  });

  it("adds the continent's other maps from what they hold, making none", async () => {
    const id = await seedMap();
    for (const n of ["a", "b", "c"]) storeSpine(id, n);
    const many = {
      nodes: Array.from({ length: 15 }, (_, i) =>
        node(`s${String(i).padStart(2, "0")}`, i),
      ),
      edges: [],
    };
    const sibling = await seedMap("Algebra", many);
    for (const n of many.nodes.slice(1)) storeSpine(sibling, n.id);
    for (const t of seededTables.get("topics")!) t.continent_id = "k1";
    const digests = (await stamp(ask(id)))!.digests!;
    expect(model.calls).toEqual([]);
    expect(digests.slice(0, 3).map((d) => [d.label, d.map])).toEqual([
      ["A", undefined],
      ["B", undefined],
      ["S01", "Algebra"], // s00 has no spine: `neighbours` still names it
    ]);
    expect(digests).toHaveLength(2 + DIGEST_CAPS.siblings);
  });
});

describe("a map that has just landed", () => {
  const built = [
    { id: "a", label: "A", week: 1, prereqs: [], summary: "" },
    { id: "b", label: "B", week: 1, prereqs: ["a"], summary: "" },
  ].map((n, g) => ({ ...n, state: "unknown", g, x: 0, y: 0 })) as MapNode[];
  const curriculum = { kind: "curriculum", topic: "Fresh", language: "en" } as const;

  it("gets every concept's spine, before the client has saved a row of it", async () => {
    const id = await seedMap("Fresh", { nodes: [], edges: [] });
    warmSpines(
      fixtureSupabase() as never,
      { ...curriculum, topicId: id } as GenerateBody,
      built,
      FIXTURE_USER_ID,
    );
    // The first phase is asked for while the warm is still running.
    const first = await stamp(ask(id, { nodeId: "b", nodeLabel: "B" }));
    await Promise.all(model.after);
    expect(model.calls.map((p) => p.nodeId).sort()).toEqual(["a", "b"]);
    expect(first!.digests!.map((d) => d.label)).toEqual(["A"]);
    expect(spineRows()).toHaveLength(2);
    // …and once the rows are there, they ask for the same thing.
    const keyOf = async (p: SpineParams) =>
      resolveJob(await withTopicAxes(db(), { ...p, kind: "spine", topicId: id } as never))
        .key;
    const [warm] = model.calls.filter((p) => p.nodeId === "b");
    resetTables();
    const again = await seedMap("Fresh", {
      nodes: [node("a", 0), node("b", 1)],
      edges: [["a", "b", false]],
    });
    await stamp(ask(again, { nodeId: "b", nodeLabel: "B" }));
    const fromRows = model.calls.filter((p) => p.nodeId === "b")[1];
    expect(await keyOf(fromRows)).toBe(await keyOf(warm));
  });

  it("makes nothing for an answer with no map, or for nobody's topic", async () => {
    const call = (topicId: string | undefined, nodes: unknown) =>
      warmSpines(
        fixtureSupabase() as never,
        { ...curriculum, topicId } as GenerateBody,
        nodes,
        FIXTURE_USER_ID,
      );
    call("t", undefined);
    call(undefined, built);
    call("someone-elses", built);
    await Promise.all(model.after);
    expect(model.calls).toEqual([]);
    rememberGraph("t", { nodes: [], edges: [] });
  });
});
