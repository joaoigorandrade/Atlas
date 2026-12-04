// The admin cost page: what generation spends, per kind, and what the shared
// cache and the warm queue save. Server-rendered from `generation_usage`
// (backend/supabase/migrations/20261204025049_generation_usage.sql).
//
// Gated by the `ADMIN_EMAILS` allowlist; anyone else gets a 404, so the route
// does not even confirm it exists. Reads go through the service role because
// the table has no policies — it holds no user data, but it is not theirs.

import { notFound } from "next/navigation";
import { createClient as createServiceClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { supabaseUrl } from "@/lib/supabase/config";
import {
  buildCostReport,
  costWindow,
  isAdminEmail,
  type CostReport,
  type UsageDailyRow,
  type UsageSummaryRow,
} from "@/lib/costReport";
import { logError } from "@/lib/log";
import { priceCutStreams } from "@/lib/server/usageLog";
import { FIXTURES } from "@/lib/fixtureMode";
import CostReportView from "@/components/admin/CostReportView";

export const dynamic = "force-dynamic";

/** Fixture mode has no database: a fixed sample, so the page can be driven
 *  and screenshotted like every other screen (docs/AGENT-TESTING.md). */
const FIXTURE_SUMMARY: UsageSummaryRow[] = [
  {
    kind: "consume",
    model_calls: 42,
    hits: 118,
    warm_hits: 71,
    failures: 1,
    prompt_tokens: 210_000,
    completion_tokens: 160_000,
    cost_usd: "0.4120",
    unpriced_calls: 0,
  },
  {
    kind: "curriculum",
    model_calls: 12,
    hits: 3,
    warm_hits: 0,
    failures: 0,
    prompt_tokens: 48_000,
    completion_tokens: 31_000,
    cost_usd: "0.1180",
    unpriced_calls: 0,
  },
  {
    kind: "judge",
    model_calls: 96,
    hits: 0,
    warm_hits: 0,
    failures: 2,
    prompt_tokens: 80_000,
    completion_tokens: 12_000,
    cost_usd: "0.0610",
    unpriced_calls: 4,
  },
  {
    kind: "explain",
    model_calls: 30,
    hits: 64,
    warm_hits: 52,
    failures: 0,
    prompt_tokens: 60_000,
    completion_tokens: 22_000,
    cost_usd: "0.0540",
    unpriced_calls: 0,
  },
];
const FIXTURE_DAILY: UsageDailyRow[] = [
  { day: "2026-11-28", model_calls: 20, hits: 31, cost_usd: "0.081" },
  { day: "2026-11-29", model_calls: 44, hits: 40, cost_usd: "0.192" },
  { day: "2026-11-30", model_calls: 31, hits: 62, cost_usd: "0.110" },
  { day: "2026-12-01", model_calls: 52, hits: 25, cost_usd: "0.170" },
  { day: "2026-12-02", model_calls: 33, hits: 27, cost_usd: "0.092" },
];

async function loadReport(days: number): Promise<CostReport | null> {
  if (FIXTURES) return buildCostReport(FIXTURE_SUMMARY, FIXTURE_DAILY);
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!secret) return null;
  const db = createServiceClient(supabaseUrl(), secret, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  await priceCutStreams(db);
  const since = new Date(Date.now() - days * 86_400_000).toISOString();
  const [summary, daily] = await Promise.all([
    db.rpc("generation_usage_summary", { since }),
    db.rpc("generation_usage_daily", { since }),
  ]);
  if (summary.error || daily.error) {
    logError("cost_report_failed", summary.error ?? daily.error);
    return null;
  }
  return buildCostReport(
    (summary.data ?? []) as UsageSummaryRow[],
    (daily.data ?? []) as UsageDailyRow[],
  );
}

export default async function CostsPage({
  searchParams,
}: {
  searchParams: Promise<{ days?: string | string[] }>;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!isAdminEmail(user?.email, process.env.ADMIN_EMAILS)) notFound();

  const days = costWindow((await searchParams).days);
  const report = await loadReport(days);
  return <CostReportView days={days} report={report} />;
}
