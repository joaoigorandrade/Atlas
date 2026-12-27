import { beforeEach, describe, expect, it, vi } from "vitest";
import type { StreamFrame } from "@/lib/server/stream";

const { generateJson, streamJsonObjects } = vi.hoisted(() => ({
  generateJson: vi.fn(),
  streamJsonObjects: vi.fn(),
}));

vi.mock("@/lib/server/openrouter", () => ({ generateJson, streamJsonObjects }));
// No Jev: each node's band is the floor alone — one section, 7-10 cards.
vi.mock("@/lib/server/generate/jev", () => ({ sizeDeck: async () => null }));

import { generateRetainStream } from "@/lib/server/generate/retain";

const card = (node: string, n: number) => ({
  type: "why",
  node,
  front: `Why ${n}?`,
  back: `Because ${n}.`,
  reExplain: "Look again. What follows?",
});
const cards = (node: string, from: number, count: number) =>
  Array.from({ length: count }, (_, i) => card(node, from + i));

/** The stream mock runs the real per-card validator, like `slots` does. */
function streams(objects: unknown[], dieAfter?: number) {
  streamJsonObjects.mockImplementation(async function* (
    _messages: unknown,
    validate: (raw: unknown, i: number) => unknown,
  ) {
    for (const [i, o] of objects.entries()) {
      if (dieAfter !== undefined && i >= dieAfter) throw new Error("socket hang up");
      yield validate(o, i);
    }
  });
}

const params = {
  topic: "Clocks",
  budgetMin: 8,
  nodes: [{ id: "n0", label: "Hours", state: "learned" }],
};

async function collect(): Promise<StreamFrame[]> {
  const out: StreamFrame[] = [];
  for await (const f of generateRetainStream(params)) out.push(f);
  return out;
}

describe("generateRetainStream", () => {
  beforeEach(() => {
    generateJson.mockReset();
    streamJsonObjects.mockReset();
  });

  it("sends each card as it lands, then the whole deck for the cache", async () => {
    streams(cards("n0", 0, 8));
    generateJson.mockResolvedValue([{ quote: "Because 3.", fix: "Since 3." }]);
    const frames = await collect();
    expect(frames.filter((f) => f.p === "cards")).toHaveLength(8);
    expect(frames[0]).toMatchObject({ p: "cards", i: 0, v: { id: "r1", node: "n0" } });
    const last = frames.at(-1)!;
    expect(last.p).toBe("content");
    expect((last.v as { cards: unknown[] }).cards).toHaveLength(8);
    // Read back once, whole: what the cache stores is the corrected deck.
    expect(generateJson).toHaveBeenCalledTimes(1);
    expect((last.v as { cards: { back: string }[] }).cards[3].back).toBe("Since 3.");
  });

  it("tops a short node up to the floor, telling the model what it has", async () => {
    streams(cards("n0", 0, 10), 3);
    generateJson.mockImplementation(async (messages, validate) => {
      if (JSON.stringify(messages).includes("last reader")) return [];
      expect(JSON.stringify(messages)).toContain("already written");
      return validate({ cards: cards("n0", 100, 4) });
    });
    const frames = await collect();
    const deck = frames.at(-1)!.v as { cards: { id: string }[] };
    expect(deck.cards).toHaveLength(7);
    expect(new Set(deck.cards.map((c) => c.id)).size).toBe(7);
  });

  it("never offers a deck still under the floor to the cache", async () => {
    streams(cards("n0", 0, 10), 2);
    generateJson.mockRejectedValue(new Error("upstream"));
    const seen: StreamFrame[] = [];
    await expect(
      (async () => {
        for await (const f of generateRetainStream(params)) seen.push(f);
      })(),
    ).rejects.toThrow("upstream");
    expect(seen.map((f) => f.p)).toEqual(["cards", "cards"]);
  });
});
