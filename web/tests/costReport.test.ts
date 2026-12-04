import { describe, expect, it } from "vitest";
import { buildCostReport, costWindow, isAdminEmail } from "@/lib/costReport";
import { kindOfLabel, modelUsageRow } from "@/lib/server/usageLog";

const row = (over: Record<string, number | string>) => ({
  kind: "consume",
  model_calls: 0,
  hits: 0,
  warm_hits: 0,
  failures: 0,
  prompt_tokens: 0,
  completion_tokens: 0,
  cost_usd: 0,
  unpriced_calls: 0,
  ...over,
});

describe("cost report", () => {
  it("counts warm reads as hits and prices what they saved", () => {
    const r = buildCostReport([
      row({ model_calls: 4, hits: 3, warm_hits: 3, cost_usd: "0.08" }),
    ]);
    const k = r.kinds[0];
    expect(k.hits).toBe(6);
    expect(k.requests).toBe(10);
    expect(k.hitRate).toBeCloseTo(0.6);
    expect(k.costPerCall).toBeCloseTo(0.02);
    expect(k.saved).toBeCloseTo(0.12);
  });

  it("prices per call only over the calls that came back priced", () => {
    const k = buildCostReport([row({ model_calls: 4, unpriced_calls: 2, cost_usd: 1 })])
      .kinds[0];
    expect(k.costPerCall).toBeCloseTo(0.5);
    expect(k.unpriced).toBe(2);
  });

  it("saves nothing where no call was ever priced", () => {
    const k = buildCostReport([row({ hits: 9, model_calls: 1, unpriced_calls: 1 })])
      .kinds[0];
    expect(k.costPerCall).toBeNull();
    expect(k.saved).toBe(0);
  });

  it("sorts most expensive first and totals per kind", () => {
    const r = buildCostReport([
      row({ kind: "explain", model_calls: 1, hits: 1, cost_usd: 0.01 }),
      row({ kind: "exam", model_calls: 2, cost_usd: 0.5 }),
    ]);
    expect(r.kinds.map((k) => k.kind)).toEqual(["exam", "explain"]);
    expect(r.total.cost).toBeCloseTo(0.51);
    expect(r.total.saved).toBeCloseTo(0.01);
    expect(r.total.hitRate).toBeCloseTo(0.25);
  });

  it("has no hit rate without traffic", () => {
    expect(buildCostReport([]).total.hitRate).toBeNull();
  });
});

describe("cost page inputs", () => {
  it("accepts only the offered windows", () => {
    expect(costWindow("30")).toBe(30);
    expect(costWindow("13")).toBe(7);
    expect(costWindow(undefined)).toBe(7);
  });

  it("matches the admin allowlist case-insensitively and nothing else", () => {
    expect(isAdminEmail("A@x.io", " a@x.io , b@y.io")).toBe(true);
    expect(isAdminEmail("c@x.io", "a@x.io")).toBe(false);
    expect(isAdminEmail("a@x.io", undefined)).toBe(false);
    expect(isAdminEmail(null, "a@x.io")).toBe(false);
    expect(isAdminEmail("", ",")).toBe(false);
  });
});

describe("usage rows", () => {
  it("groups a generator's calls under the kind a learner asked for", () => {
    expect(kindOfLabel("consume-stream")).toBe("consume");
    expect(kindOfLabel("exam-topup")).toBe("exam");
    expect(kindOfLabel("curriculum-syllabus")).toBe("curriculum");
    expect(kindOfLabel("card-explain")).toBe("cardExplain");
    expect(kindOfLabel("retain")).toBe("retain");
  });

  it("carries OpenRouter's price when it was reported", () => {
    const r = modelUsageRow("explain", "m", "ok", 900, {
      prompt_tokens: 10,
      completion_tokens: 5,
      cost: 0.003,
    });
    expect(r).toMatchObject({
      kind: "explain",
      source: "model",
      cost_usd: 0.003,
      ms: 900,
    });
    expect(
      modelUsageRow("explain", null, "upstream-error", 1, undefined).cost_usd,
    ).toBeNull();
  });
});
