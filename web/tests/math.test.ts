import { describe, expect, it } from "vitest";
import { fixTexEscapes } from "@/lib/server/texJson";
import { closePartialJson } from "@/lib/server/streamingJson";
import { spokenText, tokenizeRich } from "@/lib/rich";
import { mathml } from "@/lib/mathml";
import { texToUnicode } from "@/lib/texUnicode";
import { auditMath, stringsOf, verdict } from "./mathAudit";

/** Raw model text → payload, the way every generator reads it. */
const parse = (raw: string) => JSON.parse(fixTexEscapes(raw)) as unknown;
const audit = (raw: string) => auditMath(stringsOf(parse(raw)));

describe("fixTexEscapes: what the model forgot to double", () => {
  it("leaves correct JSON exactly as it was", () => {
    const raw = String.raw`{"a":"\\(\\frac{a}{b}\\) line\nnext \"q\" é \/ \\\\"}`;
    expect(fixTexEscapes(raw)).toBe(raw);
    expect(fixTexEscapes('{"a":"no backslashes"}')).toBe('{"a":"no backslashes"}');
  });

  it("makes single-backslash LaTeX parse instead of throwing", () => {
    const raw = String.raw`{"body":["Here \(\alpha + \sum_{i=1}^{n} i\) and \[\int_0^1 f\,dx\]"]}`;
    expect(() => JSON.parse(raw)).toThrow();
    expect(parse(raw)).toEqual({
      body: [String.raw`Here \(\alpha + \sum_{i=1}^{n} i\) and \[\int_0^1 f\,dx\]`],
    });
  });

  it("rescues commands that are valid escapes and would decode wrong", () => {
    const raw = String.raw`{"s":"\(\frac{1}{2} \times \theta \to \nabla \beta \rho \nu \neq \tau \begin{pmatrix}a\end{pmatrix} \underline{u}\)"}`;
    const s = (parse(raw) as { s: string }).s;
    expect(s).not.toMatch(/[\f\b\t\n\r]/);
    for (const cmd of [
      "frac",
      "times",
      "theta",
      "to",
      "nabla",
      "beta",
      "rho",
      "nu",
      "neq",
      "tau",
      "begin",
      "underline",
    ])
      expect(s).toContain(`\\${cmd}`);
    expect(mathml(tokenizeRich(s)[0].tex!)).not.toBeNull();
  });

  it("keeps real line breaks and tabs that only look like commands' first letter", () => {
    const s = (
      parse(String.raw`{"s":"One.\nThe next.\tTab \nNote \rest \bad"}`) as { s: string }
    ).s;
    expect(s).toBe("One.\nThe next.\tTab \nNote \rest \bad");
  });

  it("touches nothing outside strings, and a cut stream waits for more", () => {
    expect(fixTexEscapes('{"a": 1, "b": [true]}')).toBe('{"a": 1, "b": [true]}');
    expect(fixTexEscapes('{"a":"x \\')).toBe('{"a":"x \\');
    const partial = closePartialJson(
      String.raw`{"title":"T","body":["the ratio \(\frac{a}{b}`,
    );
    expect(JSON.stringify(partial)).toContain(String.raw`\\frac{a}{b}`);
  });
});

describe("Rich's math tokens", () => {
  it("finds inline and display math, and leaves currency alone", () => {
    const kinds = (s: string) =>
      tokenizeRich(s).map((t) => `${t.kind}${t.display ? "!" : ""}`);
    expect(kinds(String.raw`a \(x^2\) b \[y\] c $$z$$ d $w$`)).toEqual([
      "text",
      "math",
      "text",
      "math!",
      "text",
      "math!",
      "text",
      "math",
    ]);
    expect(kinds("It costs $5 and $10, or $3.50 each.")).toEqual(["text"]);
    expect(kinds("between $x$ and $5")).toEqual(["text", "math", "text"]);
  });

  it("does not read underscores and stars inside a formula as emphasis", () => {
    const t = tokenizeRich(String.raw`see \(a*b*c + x_i y_j\) and *this*`);
    expect(t.map((x) => x.kind)).toEqual(["text", "math", "text", "em"]);
    expect(t[1].tex).toBe("a*b*c + x_i y_j");
  });

  it("speaks the formula as its Unicode reading, not its source", () => {
    expect(spokenText(String.raw`So \(\frac{dr}{dt} = a p^{2}\) holds.`)).toBe(
      "So dr/dt = a p² holds.",
    );
  });

  it("falls back to the reading when temml refuses a malformed formula", () => {
    const [m] = tokenizeRich(String.raw`\(\frac{a}{\)`);
    expect(mathml(m.tex!)).toBeNull();
    expect(m.text).toBe("a/");
    expect(mathml(String.raw`\href{javascript:alert(1)}{x}`) ?? "").not.toMatch(/href=/);
  });
});

describe("texToUnicode: the reading iOS and the voice get", () => {
  it.each([
    [String.raw`\frac{dr}{dt} = a\,p^{2}`, "dr/dt = a p²"],
    [String.raw`\sum_{i=1}^{n} x_i^2 \le \sqrt{\alpha + \beta}`, "∑ᵢ₌₁ⁿ xᵢ² ≤ √(α + β)"],
    [String.raw`\begin{pmatrix} a & b \\ c & d \end{pmatrix}`, "[a b; c d]"],
    [
      String.raw`\int_0^\infty e^{-x^2}\,dx = \frac{\sqrt{\pi}}{2}`,
      "∫₀^∞ e^(-x²) dx = √π/2",
    ],
    [String.raw`\mathbb{R}^n \to \mathbb{R}^m`, "ℝⁿ → ℝᵐ"],
    [
      String.raw`P(A \mid B) = \frac{P(B \mid A) P(A)}{P(B)}`,
      "P(A | B) = (P(B | A) P(A))/P(B)",
    ],
    [String.raw`\nabla \cdot \vec{E} = \frac{\rho}{\varepsilon_0}`, "∇ · E⃗ = ρ/ε₀"],
    [String.raw`x_{\text{max}}`, "xₘₐₓ"],
    [String.raw`\left( \frac{a}{b} \right)^{k+1}`, "( a/b )ᵏ⁺¹"],
    [String.raw`\sqrt[3]{x}`, "³√x"],
    [String.raw`\unknowncmd{q}`, "unknowncmdq"],
  ])("%s → %s", (tex, want) => expect(texToUnicode(tex)).toBe(want));
});

describe("hard texts, end to end", () => {
  // What a model writes on hard formal topics: correct, sloppy, and mixed.
  const CASES: Record<string, string> = {
    correct: String.raw`{"chunks":[{"body":["The eigenvalues solve \\(\\det(A - \\lambda I) = 0\\).","\\[A = Q \\Lambda Q^{-1}\\]","For \\(A = \\begin{pmatrix} 2 & 1 \\\\ 1 & 2 \\end{pmatrix}\\), \\(\\lambda \\in \\{1, 3\\}\\)."]}]}`,
    sloppy: String.raw`{"chunks":[{"body":["Maxwell: \(\nabla \times \vec{B} = \mu_0 \vec{J} + \mu_0 \varepsilon_0 \frac{\partial \vec{E}}{\partial t}\).","\[\oint_{\partial \Sigma} \vec{E} \cdot d\vec{\ell} = -\frac{d}{dt} \iint_\Sigma \vec{B} \cdot d\vec{S}\]"]}]}`,
    mixed: String.raw`{"q":"Qual é \\(\\int_0^1 x^2\\,dx\\)?","opts":["\(\frac{1}{3}\)","\\(\\tfrac{1}{2}\\)","\(1\)","\(\theta\)"],"explain":"Pela regra da potência, \\(\\frac{x^3}{3}\\Big|_0^1 = \\frac{1}{3}\\). Custa R$ 5 e $10."}`,
    ito: String.raw`{"body":["By Itô: \(dX_t = \mu X_t\,dt + \sigma X_t\,dW_t\) gives \[X_t = X_0 \exp\left(\left(\mu - \tfrac{\sigma^2}{2}\right)t + \sigma W_t\right)\]"]}`,
  };

  it.each(Object.entries(CASES))(
    "%s: every formula typesets, nothing leaks",
    (_, raw) => {
      const a = audit(raw);
      expect(a.failed).toEqual([]);
      expect(a.leaks).toEqual([]);
      expect(a.corrupted).toEqual([]);
      expect(verdict(a).keep).toBe(true);
    },
  );

  it("the audit catches what the prompt is meant to prevent", () => {
    const leaky = auditMath([String.raw`x_{max} grows like \frac{1}{n}`, "a\fb"]);
    expect(leaky.leaks).toHaveLength(1);
    expect(leaky.corrupted).toHaveLength(1);
    expect(verdict(leaky).keep).toBe(false);
    expect(auditMath(["$x^2$ and $$y$$"]).dollars).toBe(2);
  });
});
