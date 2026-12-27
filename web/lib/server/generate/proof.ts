// ---- reading a finished text back for errors ---------------------------------
// The closed items were always checked (`verify.ts`); the prose around them, a
// run's answer key and a card's hint never were. So a lesson could call 77.4%
// "well below 40%", and a lesson on an electrical code could teach a wrong,
// dangerous limit.
//
// Two checks. `proofread` reads anything already written and returns exact
// corrections, applied in place, so the text keeps its shape. `verifiedLines` is
// for a topic a country's law or technical standard governs: each line of the
// spine is looked up, and one no source confirms is dropped before any phase is
// written on it.

import type { Language } from "@/lib/i18n";
import { logEvent, logWarning } from "@/lib/log";
import { generateJson } from "@/lib/server/openrouter";
import { arr, languageNote, obj, user } from "./common";
import type { SpineCandidates } from "./spineRank";

export interface Fix {
  quote: string;
  fix: string;
}

interface About {
  topic: string;
  nodeLabel: string;
  language?: Language;
  /** Set on a topic whose rules are a country's (`stampTopicMeta`): the check
   *  then looks them up instead of trusting a model's memory. */
  locale?: string;
}

/** Shorter than this a quote can match somewhere it was not meant for. */
const MIN_QUOTE = 6;

/** Fields that name things rather than say them. */
const NOT_PROSE = new Set(["id", "node", "nodeId", "nodeLabel", "kicker", "check"]);

/** `value` with every correction applied to the text inside it. */
export function amend<T>(value: T, fixes: readonly Fix[]): T {
  if (!fixes.length) return value;
  const walk = (v: unknown): unknown => {
    if (typeof v === "string")
      return fixes.reduce((s, f) => s.split(f.quote).join(f.fix), v);
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === "object")
      return Object.fromEntries(
        Object.entries(v).map(([k, x]) => [k, NOT_PROSE.has(k) ? x : walk(x)]),
      );
    return v;
  };
  return walk(value) as T;
}

/**
 * What is wrong in `text`, as exact replacements. Fails open: with the checker
 * down the text ships as written, as it always did.
 */
export async function proofread(p: About & { text: string }): Promise<Fix[]> {
  try {
    const fixes = await generateJson(
      user(`You are the last reader before this text on "${p.nodeLabel}" (topic: ${p.topic}) reaches a learner who will trust every word of it. Find what is WRONG in it.

Check, one by one:
- every calculation, and every comparison against its own numbers ("77% is well below 40%" is wrong);
- every statement of fact, definition, cause and rule;
- whether any sentence contradicts another, and whether each hint or explanation leads to the answer it belongs to.${
        p.locale
          ? `\n- every limit, rating, size, colour, distance or clause attributed to a law or a technical standard: look it up in the current rules of the country ${p.locale}. Correct one a source contradicts, and take the figure out of one no source confirms.`
          : ""
      }

Report only what you are sure is wrong. Style, omissions and simplifications a teacher would accept are not errors, and a text with no error gets an empty list.

<text>
${p.text}
</text>

Reply with JSON: {"errors": [{"why": "what is wrong, under 20 words", "quote": "the shortest passage that holds the error, copied from the text character for character", "fix": "the same passage, corrected, so it reads right in its place"}]}${languageNote(p.language ?? "en")}`),
      (raw) =>
        arr(obj(raw, "payload").errors, "errors", 0, 30).flatMap((v, i): Fix[] => {
          const e = obj(v, `errors[${i}]`);
          const { quote, fix } = e;
          return typeof quote === "string" &&
            typeof fix === "string" &&
            fix.trim() &&
            quote.trim().length >= MIN_QUOTE &&
            quote !== fix &&
            p.text.includes(quote)
            ? [{ quote, fix }]
            : [];
        }),
      { label: "proofread", role: p.locale ? "search" : "verify" },
    );
    if (fixes.length)
      logEvent("proofread_fixed", { node: p.nodeLabel, fixes: fixes.length });
    return fixes;
  } catch (err) {
    logWarning("proofread_failed", err, { node: p.nodeLabel });
    return [];
  }
}

/** Every line of a spine on a regulated topic, checked against a source. The
 *  writer over-generates, so a line that fails is dropped rather than repaired.
 *  Fails CLOSED: with no check there is no spine, and a phase written without
 *  one states no regulated figure at all (`topicNote`). */
export async function verifiedLines(
  p: About & { locale: string },
  c: SpineCandidates,
): Promise<SpineCandidates> {
  const buckets = ["ideas", "edges", "traps", "terms"] as const;
  const lines = buckets.flatMap((b) =>
    c[b].map((x, i) => `${b}.${i}: ${Object.values(x).join(" | ")}`),
  );
  const good = await generateJson(
    user(`Each line below is about to be taught as fact in a course on "${p.nodeLabel}" (topic: ${p.topic}), under the rules of the country ${p.locale}. People act on it, and a wrong one can injure someone. Look up the current law or technical standard and rule each line:
- "true": a source you found confirms it, or it is plain physics or arithmetic you have checked.
- "false": a source contradicts it, or it leaves out a condition that makes it unsafe to follow.
- "unsure": anything else.
In a "traps" line the first part is a belief stated as wrong on purpose: judge only its correction, the last part.

${lines.join("\n")}

Reply with JSON, one entry per line: {"lines": [{"id": "ideas.0", "why": "the source or the reason, under 15 words", "verdict": "true"}]}`),
    (raw) => {
      const rows = arr(obj(raw, "payload").lines, "lines", 1, 80);
      return new Set(
        rows.flatMap((v, i) => {
          const r = obj(v, `lines[${i}]`);
          return r.verdict === "true" && typeof r.id === "string" ? [r.id] : [];
        }),
      );
    },
    { label: "spine-verify", role: "search" },
  );
  const kept = <T>(b: (typeof buckets)[number], xs: T[]) =>
    xs.filter((_, i) => good.has(`${b}.${i}`));
  const out = {
    ideas: kept("ideas", c.ideas),
    cases: c.cases,
    edges: kept("edges", c.edges),
    traps: kept("traps", c.traps),
    terms: kept("terms", c.terms),
  };
  logEvent("spine_verified", { node: p.nodeLabel, lines: lines.length, kept: good.size });
  return out;
}
