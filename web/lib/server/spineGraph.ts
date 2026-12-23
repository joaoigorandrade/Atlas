// The map a spine is derived from, as the server knows it.
//
// A spine's request must come out the same whoever caused it — the map build,
// a phase opened on the web, one opened on the phone — so nothing in it is read
// off a request. It is derived from the topic's own rows (its subject, its nodes
// and its edges) through the same `conceptBoundary` the clients use.
//
// One window has no rows: a map that has just been built lives in the client
// until its first save, about a second later, and its first phases are asked for
// inside that second. So the build leaves the graph here (`rememberGraph`), and
// a node that is in neither place is waited for briefly (`mapWith`).

import {
  baseIdOf,
  conceptBoundary,
  spawnDepth,
  type ConceptGraph,
  type ConceptNode,
} from "@/lib/curriculum";
import type { Language } from "@/lib/i18n";
import type { GenerateBody } from "@/lib/server/jobInput";
import type { Db } from "@/lib/server/store/shared";
import { readTopicMap, type TopicMap } from "@/lib/server/store/spineRows";

const byRank = (a: ConceptNode, b: ConceptNode) =>
  a.g - b.g || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/** The graph with its nodes in one order, whatever order the rows came back in. */
export const ranked = (graph: ConceptGraph): ConceptGraph => ({
  nodes: [...graph.nodes].sort(byRank),
  edges: graph.edges,
});

// ---- maps built a moment ago -----------------------------------------------

const FRESH_MS = 5 * 60_000;

/** Pinned to the process: Next bundles each route on its own, and the build that
 *  leaves a graph here is not the only route that reads it. */
const GLOBAL = globalThis as typeof globalThis & {
  __atlasFreshGraphs?: Map<string, { at: number; graph: ConceptGraph }>;
};
const fresh = (GLOBAL.__atlasFreshGraphs ??= new Map());

export function rememberGraph(topicId: string, graph: ConceptGraph): void {
  const now = Date.now();
  for (const [id, held] of fresh) if (now - held.at > FRESH_MS) fresh.delete(id);
  fresh.set(topicId, { at: now, graph });
}

// ---- finding a node --------------------------------------------------------

/**
 * `graph` with `nodeId` in it, or null. A deeper level (`<base>~2`) opened a
 * moment ago has no row yet either, but its base's spec says exactly what it
 * will be, so it is spawned here the way the client spawns it.
 */
export function holding(graph: ConceptGraph, nodeId: string): ConceptGraph | null {
  if (graph.nodes.some((n) => n.id === nodeId)) return graph;
  const base = baseIdOf(nodeId);
  const level = Number(nodeId.split("~")[1]);
  if (base === nodeId || (level !== 2 && level !== 3)) return null;
  const from = level === 2 ? base : `${base}~2`;
  const below = holding(graph, from);
  return below && (spawnDepth(below, { [from]: "mastered" }, from)?.graph ?? null);
}

const POLL_MS = 400;

/** The topic's map holding `nodeId`. `waitMs` is how long a node with no row may
 *  still be on its way from the client. Null when the topic is not the caller's
 *  (RLS answers with nothing); a map without the node when it never arrived. */
export async function mapWith(
  db: Db,
  topicId: string,
  nodeId: string | undefined,
  waitMs = 0,
  read: Promise<TopicMap | null> = readTopicMap(db, topicId),
): Promise<TopicMap | null> {
  const until = Date.now() + waitMs;
  for (;;) {
    const map = await read;
    if (!map) return null;
    // The build's own graph first: a save caught half-way has nodes and no edges.
    const held = fresh.get(topicId);
    const graphs = [
      ...(held && Date.now() - held.at < FRESH_MS ? [held.graph] : []),
      map.graph,
    ];
    if (!nodeId) return { ...map, graph: ranked(graphs[0]) };
    for (const graph of graphs) {
      const found = holding(graph, nodeId);
      if (found) return { ...map, graph: ranked(found) };
    }
    if (Date.now() >= until) return { ...map, graph: ranked(map.graph) };
    await new Promise((r) => setTimeout(r, POLL_MS));
    read = readTopicMap(db, topicId);
  }
}

// ---- the request -----------------------------------------------------------

/** The labels sorted, so no order the rows or a client had reaches the key. */
const sorted = (labels: string[] | undefined) => [...(labels ?? [])].sort();

/** One node's spine request, from the stored map and nothing else. */
export function spineRequest(
  topicId: string,
  map: TopicMap,
  node: ConceptNode,
  language: Language,
): GenerateBody {
  const { priorLabels, laterLabels } = conceptBoundary(map.graph, node.id);
  return {
    kind: "spine",
    topicId,
    topic: map.subject,
    language,
    nodeId: node.id,
    nodeLabel: node.label,
    nodeKind: node.kind,
    domain: node.domain,
    priorLabels: sorted(priorLabels),
    laterLabels: sorted(laterLabels),
    prefetch: true,
  };
}
