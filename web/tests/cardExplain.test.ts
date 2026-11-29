import { describe, expect, it } from "vitest";
import { validateCardExplain } from "@/lib/server/generate/cardExplain";
import { resolveJob } from "@/lib/server/job";

describe("cardExplain", () => {
  it("keeps a gist and its steps", () => {
    expect(
      validateCardExplain({ gist: " Norton: I = Vth/Rth. ", steps: ["In = 9/3 = 3 A."] }),
    ).toEqual({ gist: "Norton: I = Vth/Rth.", steps: ["In = 9/3 = 3 A."] });
  });

  it("rejects an empty or placeholder explanation", () => {
    expect(() => validateCardExplain({ gist: "…", steps: ["x"] })).toThrow();
    expect(() => validateCardExplain({ gist: "x", steps: [] })).toThrow();
  });

  it("is an uncached job that needs the card's question and answer", () => {
    const base = { kind: "cardExplain" as const, topic: "Circuits", nodeLabel: "Norton" };
    expect(() => resolveJob({ ...base, brief: "What current?" })).toThrow(/answer/);
    const job = resolveJob({
      ...base,
      brief: "What current?",
      answer: "1 A",
      cardType: "apply",
    });
    expect(job.kind).toBe("cardExplain");
    expect(job.key).toBeNull();
  });
});
