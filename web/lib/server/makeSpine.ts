// One concept-level's spine, made once.
//
// Everything that needs a spine comes through here — a phase about to be written
// on it, a map that has just landed, a reading recorded without one — so all of
// them end on the same row: a spine already stored is the answer, one being made
// is joined, and one that lands second gives way to the first (`fileSpine`).

import {
  taughtBefore,
  baseIdOf,
  spineItems,
  type ConceptNode,
  type Spine,
} from "@/lib/curriculum";
import type { Language } from "@/lib/i18n";
import { logError, logEvent } from "@/lib/log";
import {
  claimContent,
  readContent,
  releaseContent,
  writeContent,
} from "@/lib/server/contentCache";
import { resolveJob, type GenerateBody } from "@/lib/server/job";
import { logGenerationCalls } from "@/lib/server/modelCalls";
import { spineRequest } from "@/lib/server/spineGraph";
import { withTopicAxes } from "@/lib/server/store/topicAxes";
import {
  fileSpine,
  readSpines,
  spineOf,
  type TopicMap,
} from "@/lib/server/store/spineRows";
import type { Db } from "@/lib/server/store/shared";

/** Who is asking, about which map. The caller has read the map through the
 *  learner's own client, which is what says the topic is theirs. */
export interface SpineScope {
  db: Db;
  userId: string;
  topicId: string;
  map: TopicMap;
  language: Language;
  /** The topic axes, read once however many spines the scope makes. */
  axes: NonNullable<Parameters<typeof withTopicAxes>[2]>;
}

/** How long to look for a spine another server is making before making it here
 *  (one takes about 11s), and how often. */
const JOIN_MS = 20_000;
const LOOK_MS = 800;

/** Pinned to the process: Next bundles each route on its own, and the build's
 *  warm and the phase that follows it are not always the same one. */
const GLOBAL = globalThis as typeof globalThis & {
  __atlasSpinesInFlight?: Map<string, Promise<Spine | null>>;
};
const inFlight = (GLOBAL.__atlasSpinesInFlight ??= new Map<
  string,
  Promise<Spine | null>
>());

/** The node's spine: stored, being made, or made now. Null when it could not be
 *  made — logged here, and never the caller's failure. */
export function makeSpine(
  scope: SpineScope,
  node: ConceptNode,
  /** The request, when the map has no row to derive it from (`withSpine`). */
  given?: GenerateBody,
): Promise<Spine | null> {
  const at = `${scope.topicId}:${node.id}:${scope.language}`;
  const running = inFlight.get(at);
  if (running) return running;
  const made = make(scope, node, given)
    .catch((err: unknown) => {
      logError("spine_failed", err, { topic: scope.topicId, node: node.id });
      return null;
    })
    .finally(() => inFlight.delete(at));
  inFlight.set(at, made);
  return made;
}

/** What another server is making, once it lands; null if it never does. */
async function landed(look: () => Promise<Spine | null>): Promise<Spine | null> {
  for (const until = Date.now() + JOIN_MS; Date.now() < until;) {
    await new Promise((r) => setTimeout(r, LOOK_MS));
    const spine = await look();
    if (spine) return spine;
  }
  return null;
}

async function make(
  scope: SpineScope,
  node: ConceptNode,
  given?: GenerateBody,
): Promise<Spine> {
  const { db, userId, topicId, map, language } = scope;
  // Read again even when the caller just did: the one that was being made then
  // may have landed since.
  const stored = (await readSpines(db, topicId, language))[node.id];
  if (stored) return stored;

  const bare = given ?? spineRequest(topicId, map, node, language);
  const body = await withTopicAxes(db, bare, scope.axes);
  const job = resolveJob({ ...body, ...(await taughtBelow(scope, node)) });
  const shared = async () =>
    job.key ? spineOf(await readContent<unknown>(job.key), language) : null;

  const generated = async (): Promise<Spine> => {
    await logGenerationCalls(db as never, job, { jobId: crypto.randomUUID(), topicId });
    const started = Date.now();
    const payload = await job.run();
    // Another learner's map may have written the shared row meanwhile: theirs
    // stands, so the phases of both maps key on one spine.
    const theirs = await shared();
    if (theirs) return theirs;
    const made = spineOf(payload);
    if (job.key) await writeContent(job.key, job.kind, payload);
    if (!made) throw new Error("the spine came back without its lists");
    logEvent("spine_made", { topic: topicId, node: node.id, ms: Date.now() - started });
    return made;
  };

  let spine = await shared();
  if (!spine) {
    const claimed = !job.key || (await claimContent(job.key));
    try {
      // Claimed: whoever held it before may have landed since. Not: theirs is
      // on its way, and is made here only if it never comes.
      spine = (claimed ? await shared() : await landed(shared)) ?? (await generated());
    } finally {
      if (claimed && job.key) await releaseContent(job.key);
    }
  }
  // The shared row was written for the same concept under the same id, so its
  // `nodeId` is this node's.
  try {
    return await fileSpine(db, userId, topicId, { spine, language, cacheKey: job.key });
  } catch (err) {
    // Unfiled, it is still this phase's spine: the next one makes or finds it.
    logError("spine_unfiled", err, { topic: topicId, node: node.id });
    return spine;
  }
}

/** What a level's lower levels taught, so it starts where they stopped. */
async function taughtBelow(
  scope: SpineScope,
  node: ConceptNode,
): Promise<Pick<GenerateBody, "spines">> {
  const base = baseIdOf(node.id);
  if (base === node.id) return {};
  const below = taughtBefore(scope.map.graph, node.id).filter(
    (n) => baseIdOf(n.id) === base,
  );
  const made = await Promise.all(below.map((n) => makeSpine(scope, n)));
  const spines = Object.fromEntries(
    below.flatMap((n, i) => (made[i] ? [[n.id, spineItems(made[i])] as const] : [])),
  );
  return Object.keys(spines).length ? { spines } : {};
}
