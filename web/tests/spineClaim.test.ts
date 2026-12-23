// One spine, two servers: the second asks who is making it and waits.
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ConceptNode } from "@/lib/curriculum";
import { spineFixture } from "@/lib/server/fixturesSpine";
import { FIXTURE_USER_ID, fixtureSupabase } from "@/lib/server/fixtures";
import { resetTables } from "@/lib/server/fixtureTables";
import { makeSpine, type SpineScope } from "@/lib/server/makeSpine";

const cache = vi.hoisted(() => ({
  claimed: true,
  row: null as unknown,
  released: 0,
  made: 0,
  looks: 0,
}));
vi.mock("@/lib/server/contentCache", async (original) => ({
  ...(await original<typeof import("@/lib/server/contentCache")>()),
  claimContent: async () => cache.claimed,
  releaseContent: async () => void cache.released++,
  readContent: async () => {
    cache.looks++;
    return cache.row;
  },
  writeContent: async () => {},
}));
vi.mock("@/lib/server/generate/spine", async (original) => ({
  ...(await original<typeof import("@/lib/server/generate/spine")>()),
  generateSpine: async (p: { nodeId: string; nodeLabel: string }) => {
    cache.made++;
    return spineFixture(p);
  },
}));

const node = { id: "a", label: "A", state: "unknown", g: 0, week: 0, x: 0, y: 0 };
const scope = (topicId: string): SpineScope => ({
  db: fixtureSupabase() as unknown as SupabaseClient as never,
  userId: FIXTURE_USER_ID,
  topicId,
  language: "en",
  map: {
    subject: "Calculus",
    language: "en",
    continentId: null,
    graph: { nodes: [node as ConceptNode], edges: [] },
  },
  axes: new Map(),
});

beforeEach(() => {
  resetTables();
  Object.assign(cache, { claimed: true, row: null, released: 0, made: 0, looks: 0 });
  vi.useFakeTimers();
  return () => vi.useRealTimers();
});

describe("a spine another server is making", () => {
  it("is waited for, not made again", async () => {
    cache.claimed = false;
    const spine = makeSpine(scope("t1"), node as ConceptNode);
    await vi.advanceTimersByTimeAsync(3_000);
    cache.row = {
      spine: spineFixture({ nodeId: "a", nodeLabel: "theirs" }),
      language: "en",
    };
    await vi.advanceTimersByTimeAsync(1_000);
    expect((await spine)?.ideas[0].text).toMatch(/^theirs/);
    expect(cache.made).toBe(0);
    expect(cache.released).toBe(0);
  });

  it("is made here when it never lands", async () => {
    cache.claimed = false;
    const spine = makeSpine(scope("t2"), node as ConceptNode);
    await vi.advanceTimersByTimeAsync(25_000);
    expect(await spine).toBeTruthy();
    expect(cache.made).toBe(1);
  });

  it("is made at once by the one holding the claim, which lets it go", async () => {
    expect(await makeSpine(scope("t3"), node as ConceptNode)).toBeTruthy();
    expect(cache.made).toBe(1);
    expect(cache.released).toBe(1);
  });
});
