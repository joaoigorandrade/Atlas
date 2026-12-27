// The daily limit on what one learner may have generated.
//
// Counted off `generation_log`, which every paid request already writes, in
// distinct jobs (`generation_jobs_today`), so what one request fans out to is
// one unit. Only work that costs money is refused: content already generated
// opens as it always did.

import { logError, logEvent } from "@/lib/log";
import type { createClient } from "@/lib/supabase/server";

type Db = Awaited<ReturnType<typeof createClient>>;

/** Well past real use (the heaviest day so far was 209 jobs) and still a
 *  bound on what one account, or one runaway client, can spend. */
export const DAILY_LIMIT = Number(process.env.GENERATION_DAILY_LIMIT || 500);

/** Fails open: a counter that cannot be read must not lock a learner out. */
export async function overDailyLimit(db: Db, userId: string): Promise<boolean> {
  if (process.env.ATLAS_FIXTURES === "1") return false;
  try {
    const { data, error } = await db.rpc("generation_jobs_today");
    if (error) throw error;
    const over = Number(data) >= DAILY_LIMIT;
    if (over) logEvent("daily_limit", { user: userId, jobs: Number(data) });
    return over;
  } catch (err) {
    logError("daily_limit_unread", err);
    return false;
  }
}

/** One paid request outside `/api/generate` (speech, a picture), counted. */
export async function countPaid(db: Db, kind: string): Promise<void> {
  const { error } = await db
    .from("generation_log")
    .insert({ kind, job_id: crypto.randomUUID() });
  if (error) logError("generation_log_insert_failed", error, { kind });
}
