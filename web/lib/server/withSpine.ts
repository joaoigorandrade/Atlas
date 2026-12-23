// A phase is written on its concept's spine (docs/PLAN-FLOW.md §2) and on the
// digests of what was taught before it (§3.0). Both are key inputs, and only the
// server supplies them: every path that hashes a phase job comes through
// `withSpine`, which drops whatever a client sent and stamps the topic's own.
//
// `/api/generate` makes what is missing before the phase is written.
// `/api/content` must address the same row without spending a call, so there an
// item whose spines are not all made yet is simply a miss (null).
//
// A spine that cannot be made never fails a phase: it is written without one,
// exactly as it was before spines existed.

import {
  taughtBefore,
  digestOf,
  type ConceptNode,
  type Spine,
  type SpineDigest,
} from "@/lib/curriculum";
import type { Language } from "@/lib/i18n";
import { logError, logEvent } from "@/lib/log";
import type { GenerateBody } from "@/lib/server/jobInput";
import { makeSpine, type SpineScope } from "@/lib/server/makeSpine";
import { mapWith } from "@/lib/server/spineGraph";
import {
  readSpines,
  readTopicMap,
  siblingDigests,
  type TopicMap,
} from "@/lib/server/store/spineRows";
import type { Db } from "@/lib/server/store/shared";

/** The phases written on one concept's spine. Retain is written on several. */
const ON_A_SPINE: ReadonlySet<string> = new Set(["consume", "explain", "perform"]);

/** How many digests a prompt carries: the ancestors closest to the concept, then
 *  the continent's other maps in order. About 300 tokens each. */
export const DIGEST_CAPS = { ancestors: 8, siblings: 12 } as const;

/** A node opened before its first save reaches the server (see `mapWith`). */
const ROW_WAIT_MS = 4_000;
/** The longest a phase waits for spines before it is written without them: less
 *  when a learner is looking at the page than when it is warmed ahead of them. */
const SPINE_WAIT_MS = { warm: 60_000, watched: 20_000 } as const;

interface TopicReads {
  map: Promise<TopicMap | null>;
  spines: Map<Language, Promise<Record<string, Spine>>>;
  siblings: Map<Language, Promise<SpineDigest[]>>;
  axes: SpineScope["axes"];
}
/** One request's reads, shared by its items. */
export type SpineMemo = Map<string, TopicReads>;

function readsOf(db: Db, topicId: string, memo: SpineMemo): TopicReads {
  let reads = memo.get(topicId);
  if (!reads) {
    reads = {
      map: readTopicMap(db, topicId),
      spines: new Map(),
      siblings: new Map(),
      axes: new Map(),
    };
    memo.set(topicId, reads);
  }
  return reads;
}

const once = <K, V>(m: Map<K, Promise<V>>, k: K, make: () => Promise<V>) => {
  const held = m.get(k) ?? make();
  m.set(k, held);
  return held;
};

/** The body without anything about a spine a client may have put on it. */
function stripped(body: GenerateBody): GenerateBody {
  const { spine: _s, digests: _d, ...rest } = body;
  if (!Array.isArray(rest.nodes)) return rest;
  return {
    ...rest,
    nodes: rest.nodes.map((n) => {
      if (!n || typeof n !== "object") return n;
      const { spine: _n, ...node } = n;
      return node;
    }),
  };
}

export async function withSpine(
  db: Db,
  userId: string,
  body: GenerateBody,
  opts: { generate?: boolean; memo?: SpineMemo } = {},
): Promise<GenerateBody | null> {
  const { generate = true, memo = new Map() as SpineMemo } = opts;
  const bare = stripped(body);
  const { topicId, kind } = bare;
  const wanted =
    kind === "retain" && Array.isArray(bare.nodes)
      ? bare.nodes.map((n) => n?.id).filter((id): id is string => typeof id === "string")
      : ON_A_SPINE.has(kind) && typeof bare.nodeId === "string" && bare.nodeId
        ? [bare.nodeId]
        : [];
  if (!topicId || !wanted.length) return bare;

  try {
    const reads = readsOf(db, topicId, memo);
    const map = await mapWith(
      db,
      topicId,
      wanted[0],
      generate ? ROW_WAIT_MS : 0,
      reads.map,
    );
    // Not the caller's topic: nothing of it is read, and nothing filed.
    if (!map) return bare;
    const language: Language = bare.language === "pt-BR" ? "pt-BR" : "en";
    const scope: SpineScope = { db, userId, topicId, map, language, axes: reads.axes };
    const stored = await once(reads.spines, language, () =>
      readSpines(db, topicId, language),
    );
    const spinesOf = async (nodes: ConceptNode[]) => {
      const all = nodes.map((n) => stored[n.id]);
      if (all.every(Boolean)) return all;
      if (!generate) return null;
      const late = tooLate(bare.prefetch ? SPINE_WAIT_MS.warm : SPINE_WAIT_MS.watched);
      return Promise.all(
        nodes.map(
          (n, i) => all[i] ?? Promise.race([makeSpine(scope, n, given(n)), late.over]),
        ),
      ).finally(late.cancel);
    };
    /** A node with no row and no spec is derived from what the caller says of
     *  it, through the same boundary the rows would have given. */
    const given = (n: ConceptNode) =>
      map.graph.nodes.includes(n) ? undefined : askedFor(bare, map.subject, language);

    const nodeOf = (id: string) => map.graph.nodes.find((n) => n.id === id);

    if (kind === "retain") {
      const nodes = wanted.map(nodeOf).filter((n): n is ConceptNode => !!n && !n.gap);
      const spines = await spinesOf(nodes);
      if (!spines) return null;
      const by = new Map(nodes.map((n, i) => [n.id, spines[i]]));
      return {
        ...bare,
        nodes: bare.nodes!.map((n) => {
          const spine = by.get(n?.id);
          return spine ? { ...n, spine } : n;
        }),
      };
    }

    const node = nodeOf(wanted[0]);
    // A gap is one learner's misconception, not a concept with an inventory.
    if (node?.gap) return bare;
    if (!node && !generate && !stored[wanted[0]]) return null;
    const self = node ?? ({ id: wanted[0], label: bare.nodeLabel ?? "" } as ConceptNode);
    const before = taughtBefore(map.graph, self.id).slice(-DIGEST_CAPS.ancestors);
    const [spines, siblings] = await Promise.all([
      spinesOf([self, ...before]),
      once(reads.siblings, language, () =>
        siblingDigests(db, topicId, map.continentId, language, DIGEST_CAPS.siblings),
      ),
    ]);
    if (!spines) return null;
    const [spine, ...earlier] = spines;
    const digests = [
      ...before.flatMap((n, i) => {
        const s = earlier[i];
        return s ? [digestOf(n.label, s)] : [];
      }),
      ...siblings,
    ];
    return {
      ...bare,
      ...(spine ? { spine } : null),
      ...(digests.length ? { digests } : null),
    };
  } catch (err) {
    logError("with_spine_failed", err, { topic: topicId, kind });
    return generate ? bare : null;
  }
}

/** Null, once a phase has waited long enough. What it gave up on is still made
 *  and filed for the next one. */
function tooLate(ms: number): { over: Promise<null>; cancel: () => void } {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const over = new Promise<null>((resolve) => {
    timer = setTimeout(() => {
      logEvent("spine_wait_over", { ms });
      resolve(null);
    }, ms);
  });
  return { over, cancel: () => clearTimeout(timer) };
}

function askedFor(body: GenerateBody, topic: string, language: Language): GenerateBody {
  const sorted = (v: unknown) =>
    (Array.isArray(v) ? v : []).filter((x) => typeof x === "string").sort();
  return {
    kind: "spine",
    topicId: body.topicId,
    topic,
    language,
    nodeId: body.nodeId,
    nodeLabel: body.nodeLabel,
    nodeKind: body.nodeKind,
    domain: body.domain,
    priorLabels: sorted(body.priorLabels),
    laterLabels: sorted(body.laterLabels),
    prefetch: true,
  };
}
