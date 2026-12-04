// Does the LIVE model write its math right? (docs/PLAN-LEARNING.md W7.1)
// Gated like the content panel, so `npm test` stays offline:
//
//   RUN_EVAL=1 node --env-file=.env.local node_modules/vitest/vitest.mjs run tests/math.eval.test.ts
//
// Hard formal concepts, en and pt-BR, through the real generators (no cache):
// every string of every Consume pass is audited (tests/mathAudit.ts), and two
// maps are checked for math markup in labels and summaries, which the map
// draws as plain text. The verdict line says KEEP or REVERT; the bar is
// `verdict()` — 95% of formulas typeset, nothing printed raw, no lost
// backslashes. The report lands in `scratch/eval/`.

import { mkdirSync, writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { generateConsume, generateMap } from "@/lib/server/generate";
import type { Language } from "@/lib/i18n";
import { auditMath, stringsOf, verdict, type MathAudit } from "./mathAudit";

const live = !!process.env.RUN_EVAL && !!process.env.OPENROUTER_API_KEY;

const HARD: Array<{ topic: string; nodeLabel: string; language: Language }> = [
  {
    topic: "Linear algebra",
    nodeLabel: "Eigendecomposition and diagonalization",
    language: "en",
  },
  {
    topic: "Electromagnetism",
    nodeLabel: "Maxwell's equations in differential form",
    language: "en",
  },
  { topic: "Stochastic calculus", nodeLabel: "Itô's lemma", language: "en" },
  { topic: "Orbital mechanics", nodeLabel: "The vis-viva equation", language: "en" },
  { topic: "Thermodynamics", nodeLabel: "Entropy and the second law", language: "en" },
  {
    topic: "Probabilidade",
    nodeLabel: "Teorema de Bayes e distribuições a posteriori",
    language: "pt-BR",
  },
  { topic: "Sinais e sistemas", nodeLabel: "Transformada de Fourier", language: "pt-BR" },
  { topic: "Cálculo", nodeLabel: "Integrais múltiplas e o jacobiano", language: "pt-BR" },
];

const MAPS: Array<{ topic: string; language: Language }> = [
  { topic: "Linear algebra", language: "en" },
  { topic: "Cálculo vetorial", language: "pt-BR" },
];

const MARKUP = /\\[A-Za-z(\[]|\$|[_^]\{/;

function merge(audits: MathAudit[]): MathAudit {
  return audits.reduce(
    (m, a) => ({
      strings: m.strings + a.strings,
      formulas: m.formulas + a.formulas,
      typeset: m.typeset + a.typeset,
      failed: [...m.failed, ...a.failed],
      leaks: [...m.leaks, ...a.leaks],
      dollars: m.dollars + a.dollars,
      corrupted: [...m.corrupted, ...a.corrupted],
    }),
    {
      strings: 0,
      formulas: 0,
      typeset: 0,
      failed: [],
      leaks: [],
      dollars: 0,
      corrupted: [],
    },
  );
}

describe.skipIf(!live)("math eval (W7.1)", () => {
  it("the model writes LaTeX that typesets", { timeout: 1_800_000 }, async () => {
    const perTopic = await Promise.all(
      HARD.map(async (t) => {
        try {
          const chunks = await generateConsume({
            ...t,
            domain: "formal",
            prereqLabels: [],
            interests: "",
          } as never);
          return { ...t, audit: auditMath(stringsOf(chunks)) };
        } catch (err) {
          return { ...t, error: String(err) };
        }
      }),
    );
    const labelMarkup = (
      await Promise.all(
        MAPS.map(async (m) => {
          try {
            const map = await generateMap({ ...m, goal: "glance" } as never);
            const nodes = "nodes" in map ? map.nodes : [];
            return nodes
              .flatMap((n) => [n.label, n.summary ?? ""])
              .filter((s) => MARKUP.test(s));
          } catch {
            return [];
          }
        }),
      )
    ).flat();

    const audits = perTopic.flatMap((r) => ("audit" in r && r.audit ? [r.audit] : []));
    const total = merge(audits);
    const v = verdict(total);
    if (labelMarkup.length)
      v.why.push(`${labelMarkup.length} map labels/summaries carry markup`);
    const errors = perTopic.filter((r) => "error" in r).length;
    if (errors > HARD.length / 4)
      v.why.push(`${errors} of ${HARD.length} generations failed`);
    const keep = v.why.length === 0;

    const report = {
      at: new Date().toISOString(),
      model: process.env.OPENROUTER_MODEL,
      verdict: keep ? "KEEP" : "REVERT",
      why: v.why,
      total: {
        ...total,
        failed: total.failed.slice(0, 20),
        leaks: total.leaks.slice(0, 20),
      },
      labelMarkup,
      topics: perTopic.map((r) =>
        "audit" in r && r.audit
          ? {
              topic: r.nodeLabel,
              formulas: r.audit.formulas,
              typeset: r.audit.typeset,
              leaks: r.audit.leaks.length,
              dollars: r.audit.dollars,
              corrupted: r.audit.corrupted.length,
            }
          : { topic: r.nodeLabel, error: "error" in r ? r.error : "?" },
      ),
    };
    mkdirSync("scratch/eval", { recursive: true });
    writeFileSync(
      `scratch/eval/math-${report.at.slice(0, 10)}.json`,
      JSON.stringify(report, null, 2),
    );
    console.log(JSON.stringify(report, null, 2));
    console.log(
      `\nMATH VERDICT: ${report.verdict}${keep ? "" : ` — ${v.why.join("; ")}`}`,
    );
    expect(report.verdict).toBe("KEEP");
  });
});
