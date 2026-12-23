// The batch warm. The client posts the same request bodies it would send to
// /api/generate; this route answers only from `content_cache` and never calls
// a model, so it is cheap enough to fire on every map open.
//
// One round-trip fills the whole neighbourhood the learner is about to walk
// through — every phase of theirs (or anyone's) that has been generated before
// opens with no overlay at all. Misses come back as misses; the warm queue
// then generates them in the background, ahead of the click.

import { NextResponse } from "next/server";
import { logError } from "@/lib/log";
import {
  apiError,
  apiErrorFrom,
  newRequestId,
  withRequestId,
} from "@/lib/server/apiError";
import { recordContent } from "@/lib/server/afterBuild";
import { recordUsage } from "@/lib/server/usageLog";
import { readManyContent } from "@/lib/server/contentCache";
import { BadRequest, resolveJob, type GenerateBody } from "@/lib/server/job";
import { withNodeCell, withTopicAxes } from "@/lib/server/store";
import { withSpine, type SpineMemo } from "@/lib/server/withSpine";
import { createClient } from "@/lib/supabase/server";

/** A pure cache read — bounded so one request can't sweep the table.
 *
 *  The bound is a real cost, not just a guard: an item dropped here comes back
 *  as a miss, and the client's warm queue answers a miss by *generating*. The
 *  map's warm pass now asks for each node's rail sentence alongside its phases,
 *  so a 16-node map's batch runs past two dozen items on the first open — with
 *  the old bound, the overflow was paid for at the model instead of read from
 *  Postgres. Forty keys is still one bounded RPC. */
const MAX_ITEMS = 40;

interface ContentBody {
  items?: GenerateBody[];
}

export async function POST(request: Request) {
  const requestId = newRequestId();

  const supabase = await createClient();
  const { data: claims, error: authError } = await supabase.auth.getClaims();
  // An outage is not a sign-out — see the same guard in /api/generate.
  if (authError) {
    logError("auth_unavailable", authError, { req: requestId, at: "content" });
    return apiError("upstream", { requestId, status: 503 });
  }
  const userId = claims?.claims?.sub;
  if (!userId) return apiError("auth", { requestId });

  let body: ContentBody;
  try {
    body = (await request.json()) as ContentBody;
  } catch {
    return apiError("invalid", { requestId, reason: "body" });
  }

  const raw = Array.isArray(body.items) ? body.items.slice(0, MAX_ITEMS) : [];
  // Stamped exactly as /api/generate stamps them, or a warm and the click after
  // it hash different rows. One read per topic, however many items share it.
  const memo: Parameters<typeof withTopicAxes>[2] = new Map();
  const cells: Parameters<typeof withNodeCell>[2] = new Map();
  const spines: SpineMemo = new Map();
  const items = await Promise.all(
    raw.map((item) =>
      withTopicAxes(supabase as never, item, memo)
        .then((b) => withNodeCell(supabase as never, b, cells))
        // Never generates: an item whose spine is not made yet is a miss.
        .then((b) =>
          withSpine(supabase as never, userId, b, { generate: false, memo: spines }),
        )
        .catch((err: unknown) => {
          logError("content_neighbours_failed", err, { req: requestId });
          return null;
        }),
    ),
  );
  // Map each item to its cache key, dropping anything malformed or uncacheable
  // rather than failing the batch — a warm is best-effort by nature.
  const keyed = items.map((item, index) => {
    if (!item) return null;
    try {
      const job = resolveJob(item);
      return job.key ? { index, key: job.key, item, job } : null;
    } catch (err) {
      // A malformed item is dropped — a warm is best-effort by nature. Anything
      // else used to escape as an uncaught 500 and fail the whole batch.
      if (err instanceof BadRequest) return null;
      logError("content_resolve_failed", err, { req: requestId });
      return null;
    }
  });

  const keys = [...new Set(keyed.filter((k) => k !== null).map((k) => k!.key))];
  let found: Record<string, unknown>;
  try {
    found = await readManyContent(keys);
  } catch (err) {
    logError("content_read_failed", err, { req: requestId });
    return apiErrorFrom(err, { requestId });
  }

  // Answer positionally: the client posted an ordered list and knows which
  // index is which screen.
  const hits: Record<number, unknown> = {};
  for (const entry of keyed) {
    if (!entry) continue;
    const payload = found[entry.key];
    if (payload === undefined) continue;
    hits[entry.index] = payload;
    recordUsage({ kind: entry.job.kind, source: "warm-hit" });
    // A hit here is content the learner now has, exactly as it is on
    // /api/generate's fast path — so the topic has to own it, or the only
    // record of it is this browser's memory. Without this a warm-served phase
    // was absent from `node_content`, and the next load regenerated it the
    // moment its cache key had moved on (Connect's pool, Crucible's mastered
    // set, a version bump).
    recordContent(
      supabase,
      entry.item,
      entry.job,
      userId,
      payload as Record<string, unknown>,
    );
  }
  return withRequestId(NextResponse.json({ hits }), requestId);
}
