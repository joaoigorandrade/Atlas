import { describe, expect, it } from "vitest";
import { clozeGaps } from "@/components/session/retain/Question";

describe("clozeGaps", () => {
  it("spaces a blank between trimmed halves", () => {
    expect(clozeGaps("a tensão de linha é", "a tensão de fase.")).toEqual([" ", " "]);
  });
  it("adds nothing where the halves already carry it, or punctuation closes", () => {
    expect(clozeGaps("linha é ", " a fase")).toEqual(["", ""]);
    expect(clozeGaps("o valor (", ").")).toEqual(["", ""]);
    expect(clozeGaps("", "é a resposta")).toEqual(["", " "]);
    expect(clozeGaps("a resposta é", "")).toEqual([" ", ""]);
  });
});
