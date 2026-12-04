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
