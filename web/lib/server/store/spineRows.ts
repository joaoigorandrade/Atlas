// A topic's spines as rows, and the map they are derived from.
//
// A spine is one `node_content` row per concept-level, filed once: every phase
// of the concept keys on it, so the row that is there wins over one that lands
// after it (`fileSpine`).

import {
  digestOf,
  isCore,
  type ConceptGraph,
  type ConceptNode,
  type DepthSpec,
  type Domain,
  type NodeKind,
  type Spine,
  type SpineDigest,
} from "@/lib/curriculum";
import type { Language } from "@/lib/i18n";
import { putContent } from "./content";
import { fail, readAll, type Db } from "./shared";

/** What a spine's request is derived from: the topic's subject, and its graph. */
export interface TopicMap {
  subject: string;
  language: Language | null;
  continentId: string | null;
  graph: ConceptGraph;
}

interface NodeRow {
  topic_id: string;
  id: string;
  label: string;
  g: number;
  kind: NodeKind | null;
  domain: Domain | null;
  is_gap: boolean | null;
  deeper: DepthSpec[] | null;
  depth: 2 | 3 | null;
}
const NODE_FIELDS = "topic_id, id, label, g, kind, domain, is_gap, deeper, depth";

const toNode = (n: NodeRow): ConceptNode =>
  ({
    id: n.id,
    label: n.label,
    state: "unknown",
    g: n.g,
    week: 0,
    x: 0,
    y: 0,
    ...(n.kind ? { kind: n.kind } : null),
    ...(n.domain ? { domain: n.domain } : null),
    ...(n.is_gap ? { gap: true } : null),
    ...(n.deeper?.length ? { deeper: n.deeper } : null),
    ...(n.depth ? { depth: n.depth } : null),
  }) as ConceptNode;

/** The topic's map, or null when it is not the caller's: RLS answers a foreign
 *  topic with nothing, so this read is the ownership check as well. */
export async function readTopicMap(db: Db, topicId: string): Promise<TopicMap | null> {
  const [topic, nodes, edges] = await Promise.all([
    db
      .from("topics")
      .select("subject, language, continent_id")
      .eq("id", topicId)
      .maybeSingle(),
    db.from("nodes").select(NODE_FIELDS).eq("topic_id", topicId),
    db.from("edges").select("from_id, to_id, dashed").eq("topic_id", topicId),
  ]);
  if (topic.error) fail("readTopicMap", topic.error);
  if (!topic.data) return null;
  if (nodes.error) fail("readTopicMap/nodes", nodes.error);
  if (edges.error) fail("readTopicMap/edges", edges.error);
  const row = topic.data as {
    subject: string;
    language: Language | null;
    continent_id: string | null;
  };
  return {
    subject: row.subject,
    language: row.language ?? null,
    continentId: row.continent_id ?? null,
    graph: {
      nodes: ((nodes.data ?? []) as NodeRow[]).map(toNode),
      edges: (
        (edges.data ?? []) as { from_id: string; to_id: string; dashed: boolean }[]
      ).map((e) => [e.from_id, e.to_id, !!e.dashed] as const),
    },
  };
}

const LISTS = ["ideas", "cases", "edges", "traps"] as const;

/** The spine a stored payload carries — enveloped as the job wrote it, or bare —
 *  or null for a malformed one, and for one in another language. */
export function spineOf(payload: unknown, language?: Language): Spine | null {
  const p = payload as ({ spine?: Spine; language?: Language } & Partial<Spine>) | null;
  if (!p || typeof p !== "object") return null;
  // Rows written before the envelope named one were in the map's own language.
  if (language && p.language && p.language !== language) return null;
  const spine = (p.spine ?? p) as Partial<Spine>;
  if (!spine.nodeId || LISTS.some((k) => !Array.isArray(spine[k]))) return null;
  return { ...spine, terms: spine.terms ?? [] } as Spine;
}

/** Every spine the topic holds in this language, by node id. */
export async function readSpines(
  db: Db,
  topicId: string,
  language: Language,
): Promise<Record<string, Spine>> {
  const { data, error } = await db
    .from("node_content")
    .select("node_id, payload")
    .eq("topic_id", topicId)
    .eq("kind", "spine");
  if (error) fail("readSpines", error);
  const out: Record<string, Spine> = {};
  for (const r of (data ?? []) as { node_id: string; payload: unknown }[]) {
    const spine = spineOf(r.payload, language);
    if (spine) out[r.node_id] = spine;
  }
  return out;
}

/**
 * File a spine, and return the one the topic holds. First writer wins: two
 * servers that made the same concept's spine at once must both write its phases
 * on one of them. A row that is unusable, or in the language the run was
 * switched from, is replaced.
 */
export async function fileSpine(
  db: Db,
  userId: string,
  topicId: string,
  made: { spine: Spine; language: Language; cacheKey?: string | null },
): Promise<Spine> {
  const { spine, language, cacheKey } = made;
  const { nodeId } = spine;
  const payload = { spine, language };
  const { error } = await db.from("node_content").upsert(
    {
      topic_id: topicId,
      node_id: nodeId,
      kind: "spine",
      variant: "",
      user_id: userId,
      cache_key: cacheKey ?? null,
      payload,
    },
    { onConflict: "topic_id,node_id,kind,variant", ignoreDuplicates: true },
  );
  if (error) fail("fileSpine", error);
  const held = (await readSpines(db, topicId, language))[nodeId];
  if (held) return held;
  await putContent(
    db,
    userId,
    topicId,
    { nodeId, kind: "spine" },
    { ...(cacheKey ? { cacheKey } : null), payload },
  );
  return spine;
}

/**
 * The digests of this topic's continent siblings, from the spines they already
 * have. One that is missing is never made here: its concept is still named by
 * the label-only `neighbours`. Ordered by map, then by place on it.
 */
export async function siblingDigests(
  db: Db,
  topicId: string,
  continentId: string | null,
  language: Language,
  cap: number,
): Promise<SpineDigest[]> {
  if (!continentId) return [];
  const { data: maps, error } = await db
    .from("topics")
    .select("id, subject")
    .eq("continent_id", continentId)
    .neq("id", topicId);
  if (error) fail("siblingDigests", error);
  const subjects = new Map(
    ((maps ?? []) as { id: string; subject: string }[]).map((m) => [m.id, m.subject]),
  );
  if (!subjects.size) return [];
  const ids = [...subjects.keys()];
  const [nodes, rows] = await Promise.all([
    readAll<NodeRow>(
      (a, b) => db.from("nodes").select(NODE_FIELDS).in("topic_id", ids).range(a, b),
      "siblingDigests/nodes",
    ),
    readAll<{ topic_id: string; node_id: string; payload: unknown }>(
      (a, b) =>
        db
          .from("node_content")
          .select("topic_id, node_id, payload")
          .in("topic_id", ids)
          .eq("kind", "spine")
          .range(a, b),
      "siblingDigests/spines",
    ),
  ]);
  const at = (n: NodeRow) =>
    `${subjects.get(n.topic_id)} ${String(n.g).padStart(4, "0")} ${n.id}`;
  const held = new Map(rows.map((r) => [`${r.topic_id}/${r.node_id}`, r.payload]));
  return nodes
    .filter((n) => !n.is_gap && isCore(toNode(n)))
    .sort((a, b) => (at(a) < at(b) ? -1 : 1))
    .flatMap((n) => {
      const spine = spineOf(held.get(`${n.topic_id}/${n.id}`), language);
      return spine ? [digestOf(n.label, spine, subjects.get(n.topic_id))] : [];
    })
    .slice(0, cap);
}
