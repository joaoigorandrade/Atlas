// The admin cost page's arithmetic, as pure functions over the rows the
// `generation_usage_summary` / `generation_usage_daily` RPCs return. Kept out
// of the page so the numbers it prints are the numbers a test pins.

/** One row of `generation_usage_summary` — Postgres numerics arrive as strings. */
export interface UsageSummaryRow {
  kind: string;
  model_calls: number | string;
  hits: number | string;
  warm_hits: number | string;
  failures: number | string;
  prompt_tokens: number | string;
  completion_tokens: number | string;
  cost_usd: number | string;
  unpriced_calls: number | string;
}

export interface UsageDailyRow {
  day: string;
  model_calls: number | string;
  hits: number | string;
  cost_usd: number | string;
}

export interface KindCost {
  kind: string;
  /** Requests for this kind, however they were answered. */
  requests: number;
  modelCalls: number;
  /** Answered from the cache: `/api/generate` hits plus warm batch reads. */
  hits: number;
  warmHits: number;
  /** hits ÷ (hits + model calls); null with no traffic. */
  hitRate: number | null;
  failures: number;
  tokens: number;
  cost: number;
  /** Average price of one model call; null when none were priced. */
  costPerCall: number | null;
  /** What the hits would have cost at `costPerCall`. */
  saved: number;
  /** Model calls OpenRouter reported no price for — the cost is a floor. */
  unpriced: number;
}

export interface CostReport {
  kinds: KindCost[];
  total: Omit<KindCost, "kind">;
  daily: Array<{ day: string; modelCalls: number; hits: number; cost: number }>;
}

const n = (v: number | string | null | undefined): number => {
  const x = typeof v === "string" ? Number(v) : (v ?? 0);
  return Number.isFinite(x) ? x : 0;
};

function kindCost(r: UsageSummaryRow): KindCost {
  const modelCalls = n(r.model_calls);
  const hits = n(r.hits) + n(r.warm_hits);
  const unpriced = n(r.unpriced_calls);
  const cost = n(r.cost_usd);
  const priced = modelCalls - unpriced;
  const costPerCall = priced > 0 ? cost / priced : null;
  return {
    kind: r.kind,
    requests: modelCalls + hits,
    modelCalls,
    hits,
    warmHits: n(r.warm_hits),
    hitRate: modelCalls + hits > 0 ? hits / (modelCalls + hits) : null,
    failures: n(r.failures),
    tokens: n(r.prompt_tokens) + n(r.completion_tokens),
    cost,
    costPerCall,
    saved: costPerCall === null ? 0 : hits * costPerCall,
    unpriced,
  };
}

/** Per-kind rows, most expensive first, plus the totals line and the trend. */
export function buildCostReport(
  summary: readonly UsageSummaryRow[],
  daily: readonly UsageDailyRow[] = [],
): CostReport {
  const kinds = summary
    .map(kindCost)
    .sort((a, b) => b.cost - a.cost || a.kind.localeCompare(b.kind));
  const sum = (pick: (k: KindCost) => number) => kinds.reduce((s, k) => s + pick(k), 0);
  const modelCalls = sum((k) => k.modelCalls);
  const hits = sum((k) => k.hits);
  const unpriced = sum((k) => k.unpriced);
  const cost = sum((k) => k.cost);
  const priced = modelCalls - unpriced;
  return {
    kinds,
    total: {
      requests: modelCalls + hits,
      modelCalls,
      hits,
      warmHits: sum((k) => k.warmHits),
      hitRate: modelCalls + hits > 0 ? hits / (modelCalls + hits) : null,
      failures: sum((k) => k.failures),
      tokens: sum((k) => k.tokens),
      cost,
      costPerCall: priced > 0 ? cost / priced : null,
      // Summed per kind: a hit on a cheap kind saves a cheap call.
      saved: sum((k) => k.saved),
      unpriced,
    },
    daily: daily.map((d) => ({
      day: String(d.day),
      modelCalls: n(d.model_calls),
      hits: n(d.hits),
      cost: n(d.cost_usd),
    })),
  };
}

/** The windows the page offers, in days. */
export const COST_WINDOWS = [1, 7, 30, 90] as const;
export type CostWindow = (typeof COST_WINDOWS)[number];

export function costWindow(raw: string | string[] | undefined): CostWindow {
  const d = Number(Array.isArray(raw) ? raw[0] : raw);
  return (COST_WINDOWS as readonly number[]).includes(d) ? (d as CostWindow) : 7;
}

/** Whether `email` is on the comma-separated `ADMIN_EMAILS` allowlist. */
export function isAdminEmail(
  email: string | null | undefined,
  allowlist: string | undefined,
): boolean {
  if (!email || !allowlist) return false;
  const want = email.trim().toLowerCase();
  return allowlist
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .some((e) => e && e === want);
}
