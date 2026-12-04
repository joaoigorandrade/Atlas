// LaTeX inside a JSON string needs every backslash doubled — `"\\frac{a}{b}"`
// — and a model that forgets writes JSON that is either invalid (`"\("` is no
// escape at all, so the whole payload fails to parse) or, worse, valid and
// wrong: `"\frac"` decodes to a form feed and "rac", `"\times"` to a tab and
// "imes", `"\nabla"` to a line break and "abla".
//
// `fixTexEscapes` runs over the raw text before every `JSON.parse` of model
// output and doubles exactly those backslashes, inside string literals only:
//   - one that starts no legal escape at all (`\(`, `\[`, `\alpha`, `\sum`);
//   - one before b/f/n/r/t when the run of letters it starts is a LaTeX
//     command (`\frac`, `\beta`, `\theta`, `\nu`, `\rho`) — never
//     `\nThe`, which is a line break and a word;
//   - and `\u` not followed by four hex digits (`\underline`, `\upsilon`).
// Text with no backslashes, or with them already doubled, comes back as it was.

// Every command a model plausibly writes whose name starts with an escape
// letter. A word missing here decodes as before: wrong, but no worse than now.
// prettier-ignore
const ESCAPE_LETTER_COMMANDS = new Set([
  // b
  "bar", "beta", "begin", "binom", "bigl", "bigr", "big", "Big", "bigg",
  "bmod", "bot", "boldsymbol", "bm", "bullet", "because", "bf", "boxed",
  "backslash", "bigcup", "bigcap", "bigoplus", "bigotimes", "bmatrix",
  // f
  "frac", "forall", "flat", "frak",
  // n
  "nabla", "ne", "neq", "neg", "ni", "nu", "not", "notin", "nexists",
  "nmid", "nleq", "ngeq", "nolimits", "newline", "nsubseteq",
  // r
  "rho", "right", "rangle", "rceil", "rfloor", "rvert", "rVert", "rightarrow",
  "rightleftharpoons", "rm", "rbrace", "rbrack",
  // t
  "tau", "theta", "times", "to", "top", "text", "textbf", "textit", "textrm",
  "tfrac", "tilde", "triangle", "therefore", "tan", "tanh", "textstyle",
  "tr",
]);

const SIMPLE_ESCAPES = new Set(['"', "\\", "/"]);

export function fixTexEscapes(raw: string): string {
  if (!raw.includes("\\")) return raw;
  let out = "";
  let inString = false;
  for (let i = 0; i < raw.length; i++) {
    const c = raw[i];
    if (!inString) {
      if (c === '"') inString = true;
      out += c;
      continue;
    }
    if (c === '"') {
      inString = false;
      out += c;
      continue;
    }
    if (c !== "\\") {
      out += c;
      continue;
    }
    const next = raw[i + 1];
    if (next === undefined) {
      // A stream cut mid-escape: leave it for the next, longer buffer.
      out += c;
      continue;
    }
    if (SIMPLE_ESCAPES.has(next)) {
      out += c + next;
      i++;
      continue;
    }
    if (next === "u" && /^[0-9a-fA-F]{4}$/.test(raw.slice(i + 2, i + 6))) {
      out += raw.slice(i, i + 6);
      i += 5;
      continue;
    }
    if ("bfnrt".includes(next)) {
      const word = /^[A-Za-z]+/.exec(raw.slice(i + 1))?.[0] ?? next;
      // `\t` alone, or `\b` before a space, is the escape; `\theta` is TeX.
      if (word.length === 1 || !ESCAPE_LETTER_COMMANDS.has(word)) {
        out += c + next;
        i++;
        continue;
      }
    }
    // Not a JSON escape (or a TeX command shaped like one): a literal backslash.
    out += "\\\\";
  }
  return out;
}
