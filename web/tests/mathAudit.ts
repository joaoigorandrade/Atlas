// What "the model wrote its math right" means, measured on any pile of model
// strings — shared by tests/math.test.ts (hand-written hard cases) and
// tests/math.eval.test.ts (the live model on hard formal topics).
//
//   formulas   math tokens `Rich` found (lib/rich.ts)
//   typeset    of those, how many temml accepted (lib/mathml.ts)
//   failed     the formulas temml refused — shown as their Unicode reading
//   leaks      LaTeX left OUTSIDE any delimiter: printed raw at the learner
//   dollars    formulas fenced with `$` although the prompt forbids it
//   corrupted  strings with a control character where a backslash was eaten
//              (`\frac` → form feed, `\times` → tab) — the repair missed one

import { tokenizeRich } from "@/lib/rich";
import { mathml } from "@/lib/mathml";

export interface MathAudit {
  strings: number;
  formulas: number;
  typeset: number;
  failed: string[];
  leaks: string[];
  dollars: number;
  corrupted: string[];
}

const LEAK = /\\[A-Za-z]{2,}|[_^]\{|\\[([]/;
const CORRUPT =
  /[\f\b]|\t(?:imes|heta|au|ext|frac|o\b)|\n(?:abla|eq\b|u\b|e\b)|\r(?:ho|ight)/;

/** Every string anywhere inside a parsed payload. */
export function stringsOf(value: unknown, out: string[] = []): string[] {
  if (typeof value === "string") out.push(value);
  else if (Array.isArray(value)) for (const v of value) stringsOf(v, out);
  else if (value && typeof value === "object")
    for (const v of Object.values(value)) stringsOf(v, out);
  return out;
}

export function auditMath(strings: string[]): MathAudit {
  const audit: MathAudit = {
    strings: strings.length,
    formulas: 0,
    typeset: 0,
    failed: [],
    leaks: [],
    dollars: 0,
    corrupted: [],
  };
  for (const s of strings) {
    if (CORRUPT.test(s)) audit.corrupted.push(s.slice(0, 120));
    for (const token of tokenizeRich(s)) {
      if (token.kind === "math") {
        audit.formulas++;
        if (mathml(token.tex ?? "", token.display)) audit.typeset++;
        else audit.failed.push(token.tex ?? "");
        continue;
      }
      if (token.kind === "code" || token.kind === "fence") continue;
      if (LEAK.test(token.text)) audit.leaks.push(token.text.slice(0, 120));
    }
    audit.dollars += (
      s.match(/\$\$[^$]+\$\$|(?<![\\$])\$[^\s$][^$\n]*?[^\s$\\]\$(?!\d)/g) ?? []
    ).length;
  }
  return audit;
}

/** The bar the live eval holds the model to; below it, revert. */
export function verdict(a: MathAudit): { keep: boolean; why: string[] } {
  const why: string[] = [];
  if (a.formulas === 0) why.push("no formulas at all on formal topics");
  const rate = a.formulas ? a.typeset / a.formulas : 0;
  if (rate < 0.95) why.push(`only ${(rate * 100).toFixed(1)}% of formulas typeset`);
  if (a.leaks.length) why.push(`${a.leaks.length} strings print raw LaTeX`);
  if (a.corrupted.length) why.push(`${a.corrupted.length} strings lost a backslash`);
  return { keep: why.length === 0, why };
}
