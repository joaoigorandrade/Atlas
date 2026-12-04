// LaTeX as readable Unicode: `\frac{dr}{dt} = a\,p^{2}` → `dr/dt = a p²`.
//
// The web typesets math with temml (components/Rich.tsx); this is everything
// that cannot: the voice, which has to *say* the formula, the web's fallback
// when temml refuses a malformed one, and the iOS app, whose `Markdown.swift`
// is a line-for-line port of this file. tests/texUnicode.test.ts is the spec
// both sides follow.
//
// A recursive walk over a forgiving grammar: it never throws, an unknown
// command prints its own name, and an unclosed brace just ends the group.

// prettier-ignore
const SYMBOLS: Record<string, string> = {
  alpha: "α", beta: "β", gamma: "γ", delta: "δ", epsilon: "ε", varepsilon: "ε",
  zeta: "ζ", eta: "η", theta: "θ", vartheta: "ϑ", iota: "ι", kappa: "κ",
  lambda: "λ", mu: "μ", nu: "ν", xi: "ξ", pi: "π", varpi: "ϖ", rho: "ρ",
  varrho: "ϱ", sigma: "σ", varsigma: "ς", tau: "τ", upsilon: "υ", phi: "φ",
  varphi: "φ", chi: "χ", psi: "ψ", omega: "ω", Gamma: "Γ", Delta: "Δ",
  Theta: "Θ", Lambda: "Λ", Xi: "Ξ", Pi: "Π", Sigma: "Σ", Upsilon: "Υ",
  Phi: "Φ", Psi: "Ψ", Omega: "Ω",
  cdot: "·", times: "×", div: "÷", pm: "±", mp: "∓", ast: "∗", star: "⋆",
  circ: "∘", bullet: "•", le: "≤", leq: "≤", ge: "≥", geq: "≥", ne: "≠",
  neq: "≠", approx: "≈", sim: "∼", simeq: "≃", cong: "≅", equiv: "≡",
  propto: "∝", ll: "≪", gg: "≫", lt: "<", gt: ">", infty: "∞",
  partial: "∂", nabla: "∇", sum: "∑", prod: "∏", int: "∫", iint: "∬",
  oint: "∮", forall: "∀", exists: "∃", nexists: "∄", neg: "¬", lnot: "¬",
  land: "∧", wedge: "∧", lor: "∨", vee: "∨", oplus: "⊕", otimes: "⊗",
  in: "∈", notin: "∉", ni: "∋", subset: "⊂", subseteq: "⊆", supset: "⊃",
  supseteq: "⊇", cup: "∪", cap: "∩", setminus: "∖", emptyset: "∅",
  varnothing: "∅", to: "→", rightarrow: "→", leftarrow: "←", gets: "←",
  leftrightarrow: "↔", Rightarrow: "⇒", implies: "⇒", Leftarrow: "⇐",
  Leftrightarrow: "⇔", iff: "⇔", mapsto: "↦", uparrow: "↑", downarrow: "↓",
  mid: "|", vert: "|", lvert: "|", rvert: "|", Vert: "‖", lVert: "‖",
  rVert: "‖", parallel: "∥", perp: "⊥", angle: "∠", triangle: "△",
  langle: "⟨", rangle: "⟩", lfloor: "⌊", rfloor: "⌋", lceil: "⌈",
  rceil: "⌉", ldots: "…", dots: "…", cdots: "⋯", vdots: "⋮", ddots: "⋱",
  therefore: "∴", because: "∵", hbar: "ℏ", ell: "ℓ", Re: "ℜ", Im: "ℑ",
  aleph: "ℵ", prime: "′", degree: "°", top: "⊤", bot: "⊥", dagger: "†",
  "{": "{", "}": "}", "%": "%", "$": "$", "&": "&", "#": "#", _: "_",
  ",": " ", ";": " ", ":": " ", "!": "", " ": " ", quad: " ", qquad: "  ",
  "\\": "; ",
};

/** Commands whose argument is shown as it is. */
// prettier-ignore
const PASS = new Set([
  "text", "textrm", "textbf", "textit", "mathrm", "mathbf", "mathit", "mathsf",
  "mathtt", "boldsymbol", "bm", "operatorname", "mbox", "emph", "displaystyle",
  "textstyle", "underline", "overline", "boxed",
]);

/** Accents, as the combining mark after their argument. */
// prettier-ignore
const ACCENTS: Record<string, string> = {
  hat: "̂", widehat: "̂", bar: "̄", vec: "⃗",
  dot: "̇", ddot: "̈", tilde: "̃", widetilde: "̃",
};

// prettier-ignore
const BLACKBOARD: Record<string, string> = {
  R: "ℝ", N: "ℕ", Z: "ℤ", Q: "ℚ", C: "ℂ", P: "ℙ", E: "𝔼",
};

/** Named functions print as their name: `\sin x` → `sin x`. */
// prettier-ignore
const FUNCTIONS = new Set([
  "sin", "cos", "tan", "cot", "sec", "csc", "arcsin", "arccos", "arctan",
  "sinh", "cosh", "tanh", "log", "ln", "lg", "exp", "lim", "liminf", "limsup",
  "max", "min", "sup", "inf", "det", "dim", "ker", "deg", "gcd", "arg", "Pr",
  "mod", "bmod", "rank", "tr",
]);

/** Dropped outright: sizing and spacing that has no Unicode reading. */
// prettier-ignore
const SILENT = new Set([
  "left", "right", "big", "Big", "bigg", "Bigg", "bigl", "bigr", "Bigl", "Bigr",
  "biggl", "biggr", "limits", "nolimits", "middle",
]);

// prettier-ignore
const SUP: Record<string, string> = {
  "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶",
  "7": "⁷", "8": "⁸", "9": "⁹", "+": "⁺", "-": "⁻", "−": "⁻", "=": "⁼",
  "(": "⁽", ")": "⁾", n: "ⁿ", i: "ⁱ", a: "ᵃ", b: "ᵇ", c: "ᶜ", d: "ᵈ",
  e: "ᵉ", f: "ᶠ", g: "ᵍ", h: "ʰ", j: "ʲ", k: "ᵏ", l: "ˡ", m: "ᵐ", o: "ᵒ",
  p: "ᵖ", r: "ʳ", s: "ˢ", t: "ᵗ", u: "ᵘ", v: "ᵛ", w: "ʷ", x: "ˣ", y: "ʸ",
  z: "ᶻ", T: "ᵀ", "′": "′", "*": "*", "∗": "*",
};

// prettier-ignore
const SUB: Record<string, string> = {
  "0": "₀", "1": "₁", "2": "₂", "3": "₃", "4": "₄", "5": "₅", "6": "₆",
  "7": "₇", "8": "₈", "9": "₉", "+": "₊", "-": "₋", "−": "₋", "=": "₌",
  "(": "₍", ")": "₎", a: "ₐ", e: "ₑ", h: "ₕ", i: "ᵢ", j: "ⱼ", k: "ₖ",
  l: "ₗ", m: "ₘ", n: "ₙ", o: "ₒ", p: "ₚ", r: "ᵣ", s: "ₛ", t: "ₜ",
  u: "ᵤ", v: "ᵥ", x: "ₓ",
};

/** `x` with every character raised (or lowered); `^(…)` when one can't be. */
function script(body: string, table: Record<string, string>, mark: string): string {
  const chars = [...body.replace(/\s+/g, "")];
  if (chars.length && chars.every((c) => table[c] !== undefined))
    return chars.map((c) => table[c]).join("");
  return chars.length === 1 ? `${mark}${body}` : `${mark}(${body.trim()})`;
}

/** A fraction's part, bracketed when it is more than one term. */
function part(s: string): string {
  const t = s.trim();
  return /[\s+\-−=/,·×<>≤≥]/.test(t) && !/^\(.*\)$/.test(t) ? `(${t})` : t;
}

class Walker {
  i = 0;
  constructor(private readonly src: string) {}

  /** Everything up to `stop` (a closing brace, or the end). */
  run(stop?: string): string {
    let out = "";
    while (this.i < this.src.length) {
      const c = this.src[this.i];
      if (stop && c === stop) {
        this.i++;
        return out;
      }
      out += this.atom();
    }
    return out;
  }

  /** One argument: a braced group, a command, or a single character. */
  arg(): string {
    while (this.src[this.i] === " ") this.i++;
    if (this.i >= this.src.length) return "";
    if (this.src[this.i] === "{") {
      this.i++;
      return this.run("}");
    }
    return this.atom();
  }

  /** `[n]` after `\sqrt`, if there is one. */
  optional(): string | null {
    if (this.src[this.i] !== "[") return null;
    const end = this.src.indexOf("]", this.i);
    if (end < 0) return null;
    const body = new Walker(this.src.slice(this.i + 1, end)).run();
    this.i = end + 1;
    return body;
  }

  atom(): string {
    const c = this.src[this.i++];
    if (c === "{") return this.run("}");
    if (c === "}") return "";
    if (c === "^") return script(this.arg(), SUP, "^");
    if (c === "_") return script(this.arg(), SUB, "_");
    if (c === "~") return " ";
    if (c === "&") return " ";
    if (c !== "\\") return c;
    const word = /^[A-Za-z]+/.exec(this.src.slice(this.i))?.[0];
    const name = word ?? this.src[this.i] ?? "";
    this.i += name.length;
    return this.command(name);
  }

  command(name: string): string {
    if (name === "frac" || name === "dfrac" || name === "tfrac" || name === "cfrac") {
      const num = this.arg();
      const den = this.arg();
      return `${part(num)}/${part(den)}`;
    }
    if (name === "binom") {
      const n = this.arg();
      return `C(${n.trim()}, ${this.arg().trim()})`;
    }
    if (name === "sqrt") {
      const n = this.optional();
      const body = part(this.arg());
      return `${n ? script(n, SUP, "^") : ""}√${body}`;
    }
    if (name === "begin") {
      const env = this.arg();
      const end = `\\end{${env}}`;
      const stop = this.src.indexOf(end, this.i);
      const body = this.src.slice(this.i, stop < 0 ? undefined : stop);
      this.i = stop < 0 ? this.src.length : stop + end.length;
      const rows = body
        .split(/\\\\/)
        .map((r) => new Walker(r).run().replace(/\s+/g, " ").trim())
        .filter(Boolean);
      if (/matrix/.test(env)) return `[${rows.join("; ")}]`;
      return rows.join("; ");
    }
    if (name === "end") {
      this.arg();
      return "";
    }
    if (name === "mathbb" || name === "Bbb") {
      const body = this.arg();
      return [...body].map((ch) => BLACKBOARD[ch] ?? ch).join("");
    }
    if (name === "mathcal" || name === "mathscr" || name === "mathfrak")
      return this.arg();
    if (PASS.has(name)) return this.arg();
    if (ACCENTS[name]) {
      const body = this.arg();
      return [...body].length === 1 ? body + ACCENTS[name] : `${body}${ACCENTS[name]}`;
    }
    if (FUNCTIONS.has(name)) return name === "bmod" ? " mod " : name;
    if (SILENT.has(name)) return "";
    if (SYMBOLS[name] !== undefined) return SYMBOLS[name];
    // Unknown: the name is still more readable than the backslash.
    return name;
  }
}

/** A LaTeX formula as plain Unicode text. Never throws. */
export function texToUnicode(tex: string): string {
  return new Walker(tex)
    .run()
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}
