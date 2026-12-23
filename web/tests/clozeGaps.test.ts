import { mathml } from "@/lib/mathml";
import { describe, expect, it } from "vitest";
import { clozeGaps, clozeInMath } from "@/components/session/retain/Question";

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

describe("clozeInMath", () => {
  const ratio: [string, string] = [
    String.raw`For events A and B, \(P(A\mid B)=\frac{P(A\cap B)}{`,
    String.raw`}\), provided the denominator is positive.`,
  ];
  const tex = (s: string | null) => /\\\((.*)\\\)/.exec(s ?? "")?.[1] ?? "";

  it("draws the blank, then the answer, inside one formula that typesets", () => {
    const blank = clozeInMath(ratio, null);
    const filled = clozeInMath(ratio, "P(B)");
    expect(blank).toContain(String.raw`{\underline{\qquad}}\)`);
    expect(filled).toContain(String.raw`{\underline{P(B)}}\)`);
    expect(mathml(tex(blank), false)).toBeTruthy();
    expect(mathml(tex(filled), false)).toBeTruthy();
  });
  it("sets a worded answer upright and strips an answer's own delimiters", () => {
    expect(clozeInMath([String.raw`\(x=`, String.raw`\)`], "zero")).toContain(
      String.raw`\text{zero}`,
    );
    expect(clozeInMath([String.raw`\(x=`, String.raw`\)`], String.raw`\(y^2\)`)).toBe(
      String.raw`\(x=\underline{y^2}\)`,
    );
  });
  it("leaves a blank in the prose alone", () => {
    expect(clozeInMath([String.raw`In \(P(A)\), A is the`, "."], null)).toBeNull();
    expect(clozeInMath(["The Moon is", "."], null)).toBeNull();
  });
});
