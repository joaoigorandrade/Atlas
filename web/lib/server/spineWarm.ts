// When spines are made ahead of anyone asking (docs/PLAN-FLOW.md §8): the moment
// a map lands, and — as the backstop — when a reading is recorded for a concept
// that has none. Behind the response, best-effort. A phase that gets there first
// makes its own (`withSpine`), and all three share one maker (`makeSpine`).

import { after } from "next/server";
import { graphFromMapNodes, type MapNode } from "@/lib/curriculum";
import type { Language } from "@/lib/i18n";
import { logError } from "@/lib/log";
import type { GenerateBody } from "@/lib/server/jobInput";
import { makeSpine, type SpineScope } from "@/lib/server/makeSpine";
import { mapWith, rememberGraph } from "@/lib/server/spineGraph";
import type { createClient } from "@/lib/supabase/server";

type SupabaseLike = Awaited<ReturnType<typeof createClient>>;

const languageOf = (body: Pick<GenerateBody, "language">): Language =>
  body.language === "pt-BR" ? "pt-BR" : "en";

async function scopeOf(
  supabase: SupabaseLike,
  topicId: string,
  userId: string,
  body: Pick<GenerateBody, "language">,
  nodeId?: string,
): Promise<SpineScope | null> {
  const db = supabase as never;
  const map = await mapWith(db, topicId, nodeId);
  return map && { db, userId, topicId, map, language: languageOf(body), axes: new Map() };
}

/** A finished map: every concept's spine, in parallel, so the phases the client
 *  warms next find theirs made or join it being made. */
export function warmSpines(
  supabase: SupabaseLike,
  body: GenerateBody,
  nodes: unknown,
  userId: string,
): void {
  const { topicId } = body;
  // A too-broad answer has scopes and no map.
  if (!topicId || !Array.isArray(nodes) || !nodes.length) return;
  // The rows are the client's to write, about a second from now.
  rememberGraph(topicId, graphFromMapNodes(nodes as MapNode[]));
  after(async () => {
    try {
      const scope = await scopeOf(supabase, topicId, userId, body);
      if (!scope) return;
      await Promise.all(
        scope.map.graph.nodes.filter((n) => !n.gap).map((n) => makeSpine(scope, n)),
      );
    } catch (err) {
      logError("spine_warm_failed", err, { topic: topicId });
    }
  });
}

/** Nodes this server has already seen to, so a map-open batch that records ten
 *  readings doesn't look for the same spines ten times. */
const seen = new Set<string>();

export function ensureSpine(
  supabase: SupabaseLike,
  topicId: string,
  nodeId: string,
  userId: string,
  body: GenerateBody,
): void {
  // On the stamp there is one already.
  const marker = `${topicId}:${nodeId}:${languageOf(body)}`;
  if (body.spine || seen.has(marker)) return;
  seen.add(marker);
  after(async () => {
    try {
      const scope = await scopeOf(supabase, topicId, userId, body, nodeId);
      const node = scope?.map.graph.nodes.find((n) => n.id === nodeId);
      const made = scope && node && !node.gap ? await makeSpine(scope, node) : true;
      if (!made) seen.delete(marker); // let a later reading try again
    } catch (err) {
      seen.delete(marker);
      logError("spine_warm_failed", err, { topic: topicId, node: nodeId });
    }
  });
}
