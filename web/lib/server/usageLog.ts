// The operations ledger behind the admin cost page: one `generation_usage` row
// per model call as it actually ended, and one per request the cache answered.
//
// Written behind the response and never awaited by a caller — a learner must
// not wait on bookkeeping, and a failed insert costs a row, not a screen. No
// user, no topic, no prompt: the table is aggregate operations data only.

import { after } from "next/server";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { supabaseUrl } from "@/lib/supabase/config";
import { logError } from "@/lib/log";
import type { Usage } from "./generationLog";

export type UsageSource = "model" | "hit" | "warm-hit";

export interface UsageRow {
  kind: string;
  label?: string | null;
  source: UsageSource;
  model?: string | null;
  outcome?: string | null;
  prompt_tokens?: number | null;
  completion_tokens?: number | null;
  cached_tokens?: number | null;
  cost_usd?: number | null;
  ms?: number | null;
  generation_id?: string | null;
}

/**
 * A generator label as the `/api/generate` kind it spends for. Labels name the
 * call (`consume-stream`, `exam-topup`, `curriculum-syllabus`); the page groups
 * by the kind a learner asked for, so a streamed and a single-shot call — and a
 * build's syllabus and map passes — land on one row.
 */
export function kindOfLabel(label: string): string {
  const base = label.replace(/-(stream|topup)$/, "");
  const ALIASES: Record<string, string> = {
    "curriculum-map": "curriculum",
    "curriculum-syllabus": "curriculum",
    "concept-summary": "summary",
    "card-explain": "cardExplain",
    "continent-links": "continentLinks",
    "judge-perform": "judge",
    "verify-method": "verify",
  };
  return ALIASES[base] ?? base;
}

/** The row a finished model call writes. */
export function modelUsageRow(
  label: string,
  model: string | null,
  outcome: string,
  ms: number,
  usage: Usage | undefined,
): UsageRow {
  return {
    kind: kindOfLabel(label),
    label,
    source: "model",
    model,
    outcome,
    ms,
    prompt_tokens: usage?.prompt_tokens ?? null,
    completion_tokens: usage?.completion_tokens ?? null,
    cached_tokens: usage?.prompt_tokens_details?.cached_tokens ?? null,
    cost_usd: typeof usage?.cost === "number" ? usage.cost : null,
    generation_id: usage?.id ?? null,
  };
}

let client: SupabaseClient | null | undefined;

function admin(): SupabaseClient | null {
  if (client !== undefined) return client;
  const secret = process.env.SUPABASE_SECRET_KEY;
  // Fixture mode answers from memory and has no database to write to.
  client =
    secret && process.env.ATLAS_FIXTURES !== "1"
      ? createClient(supabaseUrl(), secret, {
          auth: { autoRefreshToken: false, persistSession: false },
        })
      : null;
  return client;
}

async function insert(row: UsageRow): Promise<void> {
  const db = admin();
  if (!db) return;
  const { error } = await db.from("generation_usage").insert(row);
  // A missing table (the migration not yet applied) is logged, not thrown.
  if (error) logError("generation_usage_insert_failed", error, { kind: row.kind });
}

/** Record one row behind the response. Outside a request scope (a test, a
 *  script) `after` throws, and the write simply runs un-awaited. */
export function recordUsage(row: UsageRow): void {
  const write = () => insert(row).catch(() => undefined);
  try {
    after(write);
  } catch {
    void write();
  }
}

/** OpenRouter's record of one generation — the fields a ledger row needs. */
interface GenerationStats {
  total_cost?: number;
  native_tokens_prompt?: number;
  native_tokens_completion?: number;
  native_tokens_cached?: number;
}

/**
 * Price the rows whose stream was cut short. A consumer that stops reading once
 * it has enough (`exam`'s full paper, a judge's complete verdict) aborts the
 * call before the usage chunk, so the row lands with no tokens and no cost.
 * OpenRouter still bills the cancelled call and publishes it under the
 * generation id, but minutes later (~3 min measured), so the cost page prices
 * them when it loads rather than a learner's request waiting on it.
 */
export async function priceCutStreams(
  db: SupabaseClient,
  fetcher: typeof fetch = fetch,
): Promise<void> {
  const key = process.env.OPENROUTER_API_KEY;
  if (!key) return;
  const base = process.env.OPENROUTER_BASE_URL ?? "https://openrouter.ai/api/v1";
  // ponytail: newest 50 per page load; a generation OpenRouter never publishes
  // stays unpriced and is retried — move this to the daily cron if that piles up.
  const { data, error } = await db
    .from("generation_usage")
    .select("id, generation_id")
    .is("cost_usd", null)
    .not("generation_id", "is", null)
    .lt("created_at", new Date(Date.now() - 4 * 60_000).toISOString())
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) return logError("price_cut_streams_failed", error);
  await Promise.all(
    (data ?? []).map(async (row: { id: number; generation_id: string }) => {
      const url = `${base}/generation?id=${encodeURIComponent(row.generation_id)}`;
      const res = await fetcher(url, { headers: { Authorization: `Bearer ${key}` } });
      if (!res.ok) return;
      const g = ((await res.json()) as { data?: GenerationStats }).data;
      if (typeof g?.total_cost !== "number") return;
      await db
        .from("generation_usage")
        .update({
          cost_usd: g.total_cost,
          prompt_tokens: g.native_tokens_prompt ?? null,
          completion_tokens: g.native_tokens_completion ?? null,
          cached_tokens: g.native_tokens_cached ?? null,
        })
        .eq("id", row.id);
    }),
  ).catch((err) => logError("price_cut_streams_failed", err));
}
