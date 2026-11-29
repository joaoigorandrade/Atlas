import { beforeEach, describe, expect, it, vi } from "vitest";

const { generateJson } = vi.hoisted(() => ({ generateJson: vi.fn() }));
vi.mock("@/lib/server/openrouter", () => ({ generateJson }));

import { judgeOnce } from "@/lib/server/generate/judgeStream";

type Judgement = { quality: string; response: string };
const messages = [{ role: "user" as const, content: "Judge this answer." }];
const full = (raw: unknown) => raw as Judgement;

describe("judgeOnce", () => {
  beforeEach(() => vi.resetAllMocks());

  it("tells the LLM Jev's ruling, fenced, and pins it over the reply", async () => {
    // The LLM disagrees; the pinned ruling still wins.
    generateJson.mockResolvedValue({ quality: "near", response: "Not quite." });
    const got = await judgeOnce(
      messages,
      full,
      "test-judge",
      Promise.resolve({
        verdict: { quality: "correct" },
        tell: '"quality" is "correct".',
      }),
    );
    expect(got).toEqual({ quality: "correct", response: "Not quite." });
    const told = generateJson.mock.calls[0][0][0].content as string;
    expect(told).toContain("<fixed_ruling>");
    expect(told).toContain('"quality" is "correct".');
  });

  it("runs the plain judge when Jev has no ruling", async () => {
    generateJson.mockResolvedValue({ quality: "near", response: "Not quite." });
    const got = await judgeOnce(messages, full, "test-judge", Promise.resolve(null));
    expect(got).toEqual({ quality: "near", response: "Not quite." });
    expect(generateJson.mock.calls[0][0]).toEqual(messages);
  });
});
