import { afterEach, describe, expect, it, vi } from "vitest";
import { byProbability, rankSpine } from "@/lib/server/generate/spineRank";
import {
  SPINE_BOUNDS,
  spinePrompt,
  stampSpine,
  validateCandidates,
} from "@/lib/server/generate/spine";

const nth = <T>(n: number, make: (i: number) => T) =>
  Array.from({ length: n }, (_, i) => make(i));
const written = validateCandidates({
  ideas: nth(8, (i) => ({ text: `Idea ${i}.`, why: `Slip ${i}.` })),
  cases: nth(8, (i) => ({ situation: `Case ${i}.` })),
  edges: nth(8, (i) => ({ condition: `When ${i}.`, whatChanges: `Then ${i}.` })),
  traps: nth(5, (i) => ({
    belief: `Belief ${i}.`,
    tempting: `Since ${i}.`,
    fix: `Fix ${i}.`,
  })),
  terms: nth(7, (i) => ({ term: `t${i}`, meaning: `Meaning ${i}.` })),
});
const about = { topic: "Algebra", nodeLabel: "Matrices", level: 1 as const };
const picked = (probabilities: Record<string, number>) => ({
  type: "choice" as const,
  choice: "0",
  confidence: 0.4,
  probabilities,
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("ranking a spine", () => {
  it("orders by probability, the order written breaking ties", () => {
    expect(
      byProbability(
        ["a", "b", "c", "d"],
        picked({ "2": 0.7, "0": 0.1, "1": 0.1, "3": 0.1 }),
      ),
    ).toEqual(["c", "a", "b", "d"]);
  });

  it("keeps the order written without an answer or a clear lead", () => {
    const xs = ["a", "b", "c", "d"];
    expect(byProbability(xs, undefined)).toBe(xs);
    expect(
      byProbability(xs, picked({ "0": 0.24, "1": 0.26, "2": 0.25, "3": 0.25 })),
    ).toBe(xs);
  });

  it("keeps the top of each bucket and stamps ids in rank order", async () => {
    vi.stubEnv("OPENROUTER_API_KEY", "k");
    const fetch = vi.fn(async (_url: string, _init: RequestInit) =>
      Response.json({
        answers: { ideas: picked({ "7": 0.8, "3": 0.1 }), traps: picked({ "4": 0.9 }) },
      }),
    );
    vi.stubGlobal("fetch", fetch);
    const s = stampSpine("n", 1, await rankSpine(about, written));
    expect(s.ideas.map((x) => [x.id, x.text]).slice(0, 3)).toEqual([
      ["K1", "Idea 7."],
      ["K2", "Idea 3."],
      ["K3", "Idea 0."],
    ]);
    expect(s.traps[0]).toMatchObject({ id: "M1", belief: "Belief 4." });
    // A bucket left unanswered keeps the writer's order.
    expect(s.edges[0].condition).toBe("When 0.");
    for (const k of ["ideas", "cases", "edges", "traps", "terms"] as const)
      expect(s[k]).toHaveLength(SPINE_BOUNDS[k].max);
    const { questions } = JSON.parse(fetch.mock.calls[0][1].body as string);
    expect(Object.keys(questions)).toEqual(["ideas", "cases", "edges", "traps"]);
  });

  it("falls back to the order written when the ranking fails", async () => {
    vi.stubEnv("OPENROUTER_API_KEY", "k");
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("no", { status: 500 })),
    );
    vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(await rankSpine(about, written)).toBe(written);
  });

  it("tells a deeper level what is already taught", () => {
    const base = { topic: "Algebra", nodeId: "n~2", nodeLabel: "Matrices II" };
    const taught = [{ id: "K1", text: "A matrix is a map." }];
    expect(spinePrompt({ ...base, level: 2, taught })).toMatch(
      /ALREADY TAUGHT[\s\S]*- A matrix is a map\./,
    );
    expect(spinePrompt({ ...base, level: 1 })).not.toMatch(/ALREADY TAUGHT/);
  });
});
