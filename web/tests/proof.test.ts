import { beforeEach, describe, expect, it, vi } from "vitest";

const { generateJson } = vi.hoisted(() => ({ generateJson: vi.fn() }));
vi.mock("@/lib/server/openrouter", () => ({ generateJson }));

import type { ReviewCard } from "@/lib/curriculum";
import {
  deckProblems,
  reusesTheLesson,
  shortSections,
} from "@/lib/server/generate/deckRules";
import { amend, proofread, verifiedLines } from "@/lib/server/generate/proof";
import { modelChain } from "@/lib/server/modelChain";

/** A model that answers `reply`, through the caller's own validator. */
const answers = (reply: unknown) =>
  generateJson.mockImplementation(async (_m, validate) => validate(reply));

beforeEach(() => {
  generateJson.mockReset();
});

describe("proofread", () => {
  const about = { topic: "Bayes", nodeLabel: "Prior" };
  const text = "O resultado é 77,4%, bem abaixo dos 40%.";

  it("keeps only corrections whose quote is really in the text", async () => {
    answers({
      errors: [
        { quote: "bem abaixo dos 40%", fix: "bem acima dos 40%" },
        { quote: "never written anywhere", fix: "x" },
        { quote: "77,4%", fix: "" },
      ],
    });
    const fixes = await proofread({ ...about, text });
    expect(fixes).toEqual([{ quote: "bem abaixo dos 40%", fix: "bem acima dos 40%" }]);
    expect(amend({ id: "c1", body: [text] }, fixes)).toEqual({
      id: "c1",
      body: ["O resultado é 77,4%, bem acima dos 40%."],
    });
  });

  it("ships the text as written when the checker is down", async () => {
    generateJson.mockRejectedValue(new Error("down"));
    expect(await proofread({ ...about, text })).toEqual([]);
  });
});

describe("verifiedLines", () => {
  const idea = (text: string) => ({ text, why: "w" });
  const spine = {
    ideas: [idea("right"), idea("wrong"), idea("unsure"), idea("skipped")],
    cases: [{ situation: "s" }],
    edges: [],
    traps: [],
    terms: [],
  };
  const about = { topic: "NBR", nodeLabel: "TT", locale: "BR" };

  it("keeps the lines a source confirms, and no other", async () => {
    answers({
      lines: [
        { id: "ideas.0", verdict: "true" },
        { id: "ideas.1", verdict: "false" },
        { id: "ideas.2", verdict: "unsure" },
      ],
    });
    const out = await verifiedLines(about, spine);
    expect(out.ideas.map((i) => i.text)).toEqual(["right"]);
    expect(out.cases).toHaveLength(1);
  });

  it("fails closed: no check, no spine", async () => {
    generateJson.mockRejectedValue(new Error("down"));
    await expect(verifiedLines(about, spine)).rejects.toThrow("down");
  });
});

describe("a deck's floor and its cases", () => {
  const card = (over: Partial<ReviewCard>, i = 0) =>
    ({
      id: `r${i}`,
      type: "why",
      node: "a",
      front: `Why ${i}?`,
      back: "b",
      ...over,
    }) as ReviewCard;
  const node = { id: "a", label: "A", state: "learning", takeaways: ["x", "y"] };

  it("counts seven per section, not per concept", () => {
    const deck = Array.from({ length: 14 }, (_, i) =>
      card({ section: i < 10 ? "c1" : "c2" }, i),
    );
    expect(shortSections(node, deck)).toEqual([{ section: 2, missing: 3 }]);
    expect(deckProblems(deck, node)).toMatch(/section 2 is 3 card\(s\) short/);
  });

  it("refuses the reading's own case, and the same question twice", () => {
    const reading = "Com prevalência de 0,01 e sensibilidade de 0,95, dá 9%.";
    const reused = card({
      type: "apply",
      front: "Prevalência 0.01, sensibilidade 0,95?",
    });
    expect(reusesTheLesson(reused, reading)).toBe(true);
    expect(
      reusesTheLesson(
        card({ type: "apply", front: "Prevalência 0,03 e 0,95?" }),
        reading,
      ),
    ).toBe(false);
    expect(deckProblems([card({}, 1), card({}, 1)], { ...node, takeaways: [] })).toMatch(
      /cards\[1\] asks the very question/,
    );
  });
});

describe("modelChain", () => {
  it("always ends on a live default, and every search model searches", () => {
    vi.stubEnv("OPENROUTER_MODEL", "a/one");
    vi.stubEnv("OPENROUTER_FALLBACK_MODEL", "gone/slug, a/one");
    expect(modelChain("content")).toEqual([
      "a/one",
      "gone/slug",
      "deepseek/deepseek-chat",
    ]);
    expect(modelChain("search").every((m) => m.endsWith(":online"))).toBe(true);
    vi.unstubAllEnvs();
  });
});
