// LaTeX → MathML, for `Rich` to typeset (docs/PLAN-LEARNING.md W7.1): temml
// emits MathML Core, which Chrome, Safari and Firefox lay out natively, so
// there is no math font or stylesheet to ship.
//
// Null when temml refuses the formula — a model's malformed `\frac{a}{` — so
// the caller shows the Unicode reading instead of temml's red error box.
// `trust: false` (the default, said out loud): no `\href`, no `\class`, nothing
// a model's string could turn into markup of its own.

import temml from "temml";

const cache = new Map<string, string | null>();

export function mathml(tex: string, display = false): string | null {
  const key = `${display ? "D" : "I"}${tex}`;
  if (cache.has(key)) return cache.get(key)!;
  let out: string | null;
  try {
    out = temml.renderToString(tex, {
      displayMode: display,
      throwOnError: true,
      trust: false,
    });
  } catch {
    out = null;
  }
  // A long reading pass renders a few hundred formulas, not thousands.
  if (cache.size > 500) cache.clear();
  cache.set(key, out);
  return out;
}
