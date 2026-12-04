// Every concept a learner reads gets its spine (docs/PLAN-FLOW.md §2), made by
// the server and never asked for by a client.
//
// The trigger is a Consume pass landing for a node — generated, or served from
// the cache, or read by the map-open batch. By the time a map is finished, and
// its exam is open, every concept on it has been read, so every one of them has
// a spine the exam can write its questions against (`withSpines`).
//
// Behind the response, best-effort, like the rest of the bookkeeping: a missing
// spine only means the exam tags fewer questions with what they test.

import { after } from "next/server";
import { logError } from "@/lib/log";
import { readContent, writeContent } from "@/lib/server/contentCache";
import { ownsTopic, putContent, readContentRows } from "@/lib/server/store";
import { resolveJob, type GenerateBody } from "@/lib/server/job";
import type { createClient } from "@/lib/supabase/server";

type SupabaseLike = Awaited<ReturnType<typeof createClient>>;

/** Nodes this server instance has already seen to, so a map-open batch that
 *  records ten passes doesn't read the same spine rows ten times. */
const seen = new Set<string>();

/** The request a node's spine is generated from: the Consume request it rode
 *  in on, re-kinded. `spineJob` keeps only what the spine prompt reads. */
export function spineBody(consume: GenerateBody): GenerateBody {
  return { ...consume, kind: "spine", prefetch: true };
}

export function ensureSpine(
  supabase: SupabaseLike,
  consume: GenerateBody,
  userId: string,
  onModelCall?: (job: ReturnType<typeof resolveJob>) => Promise<void>,
): void {
  const { topicId, nodeId } = consume;
  if (consume.kind !== "consume" || !topicId || !nodeId) return;
  const marker = `${topicId}:${nodeId}`;
  if (seen.has(marker)) return;
  seen.add(marker);
  after(async () => {
    try {
      if (!(await ownsTopic(supabase as never, topicId))) return;
      const held = await readContentRows(supabase as never, topicId, [
        { nodeId, kind: "spine" },
      ]);
      if (held.some((r) => r.kind === "spine" && r.nodeId === nodeId)) return;
      const job = resolveJob(spineBody(consume));
      const record = (payload: unknown) =>
        putContent(
          supabase as never,
          userId,
          topicId,
          { nodeId, kind: "spine" },
          { ...(job.key ? { cacheKey: job.key } : null), payload },
        );
      const hit = job.key ? await readContent(job.key) : null;
      if (hit) return void (await record(hit));
      await onModelCall?.(job);
      const payload = await job.run();
      if (job.key) await writeContent(job.key, job.kind, payload);
      await record(payload);
    } catch (err) {
      // Let a later pass over the same node try again.
      seen.delete(marker);
      logError("spine_warm_failed", err, { node: nodeId });
    }
  });
}
