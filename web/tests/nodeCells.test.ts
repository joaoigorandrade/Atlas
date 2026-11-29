import { beforeEach, describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { FIXTURE_USER_ID, fixtureSupabase } from "@/lib/server/fixtures";
import { resetTables } from "@/lib/server/fixtureTables";
import { resolveJob } from "@/lib/server/job";
import { frontierWarmBody } from "@/lib/server/afterBuild";
import {
  applyNodeDeltas,
  createTopic,
  withNodeCell,
  withTopicAxes,
} from "@/lib/server/store";
import type { ConceptGraph } from "@/lib/curriculum";

// The cell reaches every per-node prompt, so it is a cache-key axis — and the
// server stamps it from the stored row, the way it stamps a continent's
// neighbours, so neither client can key a pass differently from the other.

const db = () => fixtureSupabase() as unknown as SupabaseClient;
const graph: ConceptGraph = {
  nodes: [
    { id: "a", label: "A", state: "unknown", g: 0, week: 0, x: 0, y: 0 },
    {
      id: "b",
      label: "B",
      state: "unknown",
      g: 1,
      week: 0,
      x: 260,
      y: 0,
      importance: "peripheral",
      difficulty: "hard",
    },
  ],
  edges: [["a", "b", false]],
};
const consume = {
  kind: "consume" as const,
  topic: "Calculus",
  nodeLabel: "B",
  prereqLabels: ["A"],
  interests: "",
  language: "en" as const,
};

describe("withNodeCell", () => {
  beforeEach(resetTables);

  it("stamps the stored cell, and drops whatever a client sent", async () => {
    const topic = await createTopic(db(), FIXTURE_USER_ID, { subject: "Calculus" });
    await applyNodeDeltas(db(), FIXTURE_USER_ID, topic.id, graph.nodes);
    const stamped = await withNodeCell(db(), {
      ...consume,
      topicId: topic.id,
      nodeId: "b",
      importance: "core",
      nodeDifficulty: "easy",
    });
    expect([stamped.importance, stamped.nodeDifficulty]).toEqual(["peripheral", "hard"]);
    // No node to look up: nothing forged survives.
    const loose = await withNodeCell(db(), { ...consume, importance: "working" });
    expect(loose).not.toHaveProperty("importance");
  });

  it("addresses the same row as the server-side frontier warm", async () => {
    const topic = await createTopic(db(), FIXTURE_USER_ID, { subject: "Calculus" });
    await applyNodeDeltas(db(), FIXTURE_USER_ID, topic.id, graph.nodes);
    const warm = frontierWarmBody(
      { kind: "curriculum", topic: "Calculus", interests: "", language: "en" },
      graph,
      graph.nodes[1],
    );
    const click = await withNodeCell(db(), { ...warm, topicId: topic.id });
    expect(resolveJob(click).key).toBe(resolveJob(warm).key);
    // …and a different row from the same concept at the default cell.
    expect(resolveJob(click).key).not.toBe(
      resolveJob({ ...warm, importance: undefined, nodeDifficulty: undefined }).key,
    );
  });

  it("keys a quick look's warm with the axes its click is stamped with", async () => {
    // Prod: the warm carried no `quickLook`, the click did, so every glance
    // map's first reading was generated twice.
    const topic = await createTopic(db(), FIXTURE_USER_ID, {
      subject: "Laplace",
      goal: "glance",
    });
    await applyNodeDeltas(db(), FIXTURE_USER_ID, topic.id, graph.nodes);
    const bare = frontierWarmBody(
      { kind: "curriculum", topic: "Laplace", interests: "", language: "en" },
      graph,
      graph.nodes[1],
    );
    const warm = await withTopicAxes(db(), { ...bare, topicId: topic.id });
    const click = await withNodeCell(
      db(),
      await withTopicAxes(db(), { ...bare, topicId: topic.id }),
    );
    expect(warm.quickLook).toBe(true);
    expect(resolveJob(warm).key).toBe(resolveJob(click).key);
    expect(resolveJob(bare).key).not.toBe(resolveJob(click).key);
  });
});

describe("a written map header", () => {
  it("keeps a target language only on a language topic", async () => {
    const { asWrittenMapMeta, asMapMeta } = await import("@/lib/curriculum");
    const header = { domain: "formal", targetLanguage: "es-ES" };
    expect(asWrittenMapMeta(header).targetLanguage).toBeNull();
    expect(asMapMeta(header).targetLanguage).toBe("es-ES"); // a stored row keeps it
    expect(asWrittenMapMeta({ ...header, domain: "performative" }).targetLanguage).toBe(
      "es-ES",
    );
  });
});

describe("the map prompt", () => {
  it("asks for no importance, and offers only when the essentials need more than four", async () => {
    const { mapContext, mapRules } = await import("@/lib/server/generate/mapPrompt");
    expect(mapRules()).not.toMatch(/"importance"/);
    const ask: [number, number] = [1, 4];
    expect(mapContext({ topic: "Cálculo 1", goal: "glance" }, ask)).toMatch(/tooBroad/);
    for (const flag of [{ scoped: true }, { essentials: true }, { outline: "1. Limits" }])
      expect(mapContext({ topic: "Cálculo 1", goal: "glance", ...flag }, ask)).toMatch(
        /Do NOT return "tooBroad"/,
      );
  });
});

describe("restartGuard", () => {
  it("drops one restatement but ends the stream on a map started over", async () => {
    const { restartGuard, validateMapConcept } = await import("@/lib/server/generate");
    const seen = new Map<string, string>();
    const guard = restartGuard((raw, i) => validateMapConcept(raw, i, seen));
    const c = (id: string) => ({ id, label: id.toUpperCase() });
    guard(c("a"), 0);
    guard(c("b"), 1);
    guard(c("c"), 2);
    expect(() => guard(c("a"), 3)).toThrow(/duplicate/); // one slip: dropped
    expect(guard(c("d"), 3)).toMatchObject({ id: "d" }); // and the run resets
    expect(() => guard(c("a"), 4)).toThrow(/duplicate/);
    expect(() => guard(c("b"), 4)).toThrow(/duplicate/);
    expect(guard(c("c"), 4)).toEqual({ restarted: true });
  });
});
