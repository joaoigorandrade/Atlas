// Do the phases written on a spine keep to it? (docs/PLAN-FLOW.md, WS3)
// Gated like the content panel, so `npm test` stays offline:
//
//   RUN_EVAL=1 node --env-file=.env.local node_modules/vitest/vitest.mjs run tests/spine.eval.test.ts
//
// Four learners whose subjects share nothing — a formal one, a language, an
// interpretive one, a practical one — each through a real spine and all four
// phases, no cache. A validator already refuses or retries most of what is
// counted here; the point is what still gets through, and the form faults that
// are too fuzzy to refuse on: filler, a key that is the longest option. The
// report lands in `scratch/eval/`; compare it with the one from before a
// prompt change.

import { mkdirSync, writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { spineIds, type Domain, type NodeKind } from "@/lib/curriculum";
import type { Language } from "@/lib/i18n";
import {
  generateConsume,
  generateExplain,
  generatePerform,
  generateRetain,
} from "@/lib/server/generate";
import { generateSpine } from "@/lib/server/generate/spine";
import { uncovered } from "@/lib/server/generate/spineNote";

const live = !!process.env.RUN_EVAL && !!process.env.OPENROUTER_API_KEY;

interface Persona {
  topic: string;
  nodeLabel: string;
  nodeKind: NodeKind;
  domain: Domain;
  language: Language;
}

const PERSONAS: Persona[] = [
  {
    topic: "Linear algebra",
    nodeLabel: "Linear independence",
    nodeKind: "concept",
    domain: "formal",
    language: "en",
  },
  {
    topic: "Spanish for beginners",
    nodeLabel: "Ser and estar",
    nodeKind: "concept",
    domain: "performative",
    language: "en",
  },
  {
    topic: "Church history",
    nodeLabel: "The Council of Nicaea",
    nodeKind: "principle",
    domain: "interpretive",
    language: "en",
  },
  {
    topic: "Finanças pessoais",
    nodeLabel: "Juros compostos",
    nodeKind: "principle",
    domain: "general",
    language: "pt-BR",
  },
];

const FILLER =
  /it'?s (?:important|worth) (?:to note|noting)|let'?s dive|in today'?s world|crucial role|é importante (?:ressaltar|notar)|vale (?:destacar|ressaltar)|vamos mergulhar|papel (?:crucial|fundamental)/i;
/** An id where a learner would read it. */
const LEAKED_ID = /\b[KEM][1-9]\b/;

/** Every string in a payload a learner reads, id fields aside. */
function prose(v: unknown): string[] {
  if (typeof v === "string") return [v];
  if (Array.isArray(v)) return v.flatMap(prose);
  if (!v || typeof v !== "object") return [];
  return Object.entries(v).flatMap(([k, x]) =>
    ["spine", "covers", "atoms", "id", "nodeId"].includes(k) ? [] : prose(x),
  );
}

/** Is the key strictly the longest option? By chance, one time in `opts`. */
const keyLongest = (opts: readonly { label: string; correct: boolean }[]) => {
  const key = opts.find((o) => o.correct)?.label.length ?? 0;
  return opts.every((o) => o.correct || o.label.length < key);
};

async function measure(p: Persona) {
  const spine = await generateSpine({ ...p, nodeId: "n" });
  const ids = spineIds(spine);
  const params = { ...p, nodeId: "n", prereqLabels: [], interests: "", spine };
  const [consume, explain, perform, retain] = await Promise.all([
    generateConsume(params),
    generateExplain(params),
    generatePerform(params),
    generateRetain({
      topic: p.topic,
      budgetMin: 8,
      language: p.language,
      nodes: [{ id: "n", label: p.nodeLabel, state: "learned", spine }],
    }),
  ]);
  const text = prose([consume, explain, perform, retain]);
  const items = [
    ...consume.flatMap((c) => (c.check ? [c.check.opts] : [])),
    explain.listener.replies,
  ];
  return {
    persona: `${p.topic} / ${p.nodeLabel}`,
    missedByConsume: uncovered(
      ids,
      consume.map((c) => c.covers),
      "KCEM",
    ),
    untaggedSteps: perform.steps.filter((s) => s.loadBearing && !s.spine).length,
    missedByRetain: uncovered(
      ids,
      retain.cards.map((c) => c.spine),
      "KEM",
    ),
    cards: retain.cards.length,
    keyLongest: `${items.filter(keyLongest).length}/${items.length}`,
    filler: text.filter((t) => FILLER.test(t)),
    leakedIds: text.filter((t) => LEAKED_ID.test(t)),
  };
}

describe.skipIf(!live)("live spine coverage and form", () => {
  it("measures four personas", { timeout: 900_000 }, async () => {
    const rows = await Promise.all(PERSONAS.map(measure));
    mkdirSync("scratch/eval", { recursive: true });
    const report = JSON.stringify(rows, null, 2);
    writeFileSync(`scratch/eval/spine-${Date.now()}.json`, report);
    console.log(report);
    for (const r of rows) {
      const lost = r.missedByConsume.filter((id) => id.startsWith("K"));
      expect(lost, r.persona).toEqual([]);
      expect(r.missedByRetain, r.persona).toEqual([]);
    }
  });
});

describe("spine eval counters", () => {
  it("read filler, leaked ids and a longest key, and not their look-alikes", () => {
    expect(FILLER.test("It's important to note that rates move.")).toBe(true);
    expect(FILLER.test("The note is important to the melody.")).toBe(false);
    expect(prose({ covers: ["K1"], body: ["see K1"] })).toEqual(["see K1"]);
    expect(
      keyLongest([
        { label: "long one", correct: true },
        { label: "short", correct: false },
      ]),
    ).toBe(true);
  });
});
