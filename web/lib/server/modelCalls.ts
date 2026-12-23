// The one write to `generation_log`: every model call this server makes, whether a
// learner asked for it, a warm did, or a phase needed its spine first.

import { logError } from "@/lib/log";
import type { Job } from "@/lib/server/job";
import type { createClient } from "@/lib/supabase/server";

type SupabaseLike = Awaited<ReturnType<typeof createClient>>;

/** Record the job's model calls in `generation_log`, stamped with the topic
 *  that caused them. Non-fatal but loudly logged. */
export async function logGenerationCalls(
  supabase: SupabaseLike,
  job: Job,
  opts: { jobId: string; requestId?: string; topicId?: string },
): Promise<void> {
  const calls = Math.max(1, job.cost ?? 1);
  const { error } = await supabase.from("generation_log").insert(
    Array.from({ length: calls }, () => ({
      kind: job.kind.slice(0, 40),
      job_id: opts.jobId,
      // Spend, attributable to the topic that caused it. Nulled rather than
      // deleted when that topic goes — the log outlives the learning data.
      topic_id: opts.topicId ?? null,
    })),
  );
  if (error) logError("generation_log_insert_failed", error, { req: opts.requestId });
}
