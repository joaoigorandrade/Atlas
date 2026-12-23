// The `exam` job: a mock exam over a finished map. Its own module because
// `job.ts` resolves the per-node kinds, and this one belongs to no node — it
// spans the whole pool.

import {
  asExamDifficulty,
  asExamSize,
  spineBucket,
  type SpineItem,
} from "@/lib/curriculum";
import type { Language } from "@/lib/i18n";
import { generateExam, generateExamStream } from "@/lib/server/generate/exam";
import { badRequest, poolOf, type GenerateBody } from "./jobInput";
import type { Job } from "./job";

const BUCKETS = ["K", "C", "E", "M"] as const;
const PER_CONCEPT = 10;

/**
 * Which of a concept's items a paper may be written on: the ones this learner
 * missed first within each bucket, then the bucket's own rank, taken from the
 * buckets in turn so a full spine never crowds out its edges and traps.
 */
export function targets(items: SpineItem[]): SpineItem[] {
  const queues = BUCKETS.map((b) => {
    const own = items.filter((i) => spineBucket(String(i?.id)) === b);
    return [...own.filter((i) => i.weak), ...own.filter((i) => !i.weak)];
  });
  const taken = BUCKETS.map(() => 0);
  for (let n = 0, spare = true; n < PER_CONCEPT && spare;) {
    spare = false;
    for (let b = 0; b < queues.length && n < PER_CONCEPT; b++)
      if (taken[b] < queues[b].length) {
        taken[b]++;
        n++;
        spare = true;
      }
  }
  return queues.flatMap((q, b) => q.slice(0, taken[b]));
}

/** At most ten items per concept, each a line long. */
export function capSpines(
  spines: Record<string, SpineItem[]>,
  pool: Array<{ id: string }>,
): Record<string, SpineItem[]> {
  const out: Record<string, SpineItem[]> = {};
  for (const { id } of pool)
    if (Array.isArray(spines[id]))
      out[id] = targets(spines[id]).map((i) => ({
        id: String(i.id).slice(0, 4),
        text: String(i.text).slice(0, 240),
        ...(i.weak ? { weak: true } : null),
      }));
  return out;
}

export function examJob(
  body: GenerateBody,
  base: { topic: string; interests: string; language: Language },
): Job {
  const pool = poolOf(body);
  if (pool.length === 0) throw badRequest("pool must list the map's concepts");
  const params = {
    ...base,
    goal: "glance" as const,
    pool,
    count: asExamSize(body.count),
    difficulty: asExamDifficulty(body.difficulty),
    // Server-stamped (`withSpines`); only the pool's concepts, capped like any prompt text.
    ...(body.spines ? { spines: capSpines(body.spines, pool) } : null),
  };
  // Never cached: a retake is meant to be a new paper, and a cached one would
  // hand the same learner the questions they just saw the answers to.
  return {
    kind: "exam",
    key: null,
    run: async () => ({ questions: await generateExam(params) }),
    // One frame per question, so the learner starts on question 1 while the
    // rest are written. The generator tops up whatever its stream dropped, so
    // a complete paper is exactly the size asked for.
    stream: () => generateExamStream(params),
    shape: { questions: { min: params.count, max: params.count } },
  };
}
