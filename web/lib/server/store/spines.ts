// The exam's spines: what each concept on the map was taught as, read from the
// topic's own `node_content` (written by `ensureSpine`) and stamped onto the
// exam request by the server. A client's `spines` is always dropped — it is a
// prompt input, and only the server may say what a concept's spine is.

import type { SupabaseClient } from "@supabase/supabase-js";
import { spineItems, type Spine, type SpineItem } from "@/lib/curriculum";
import type { GenerateBody } from "@/lib/server/jobInput";
import { readContentRows } from "./content";
import { ownsTopic } from "./topics";

/** The items a stored spine row carries, or none for a malformed one. */
export function itemsOf(payload: unknown): SpineItem[] {
  const p = payload as { spine?: Spine } & Partial<Spine>;
  const spine = (p?.spine ?? p) as Partial<Spine> | undefined;
  if (!spine || !Array.isArray(spine.ideas)) return [];
  try {
    return spineItems({
      ideas: spine.ideas,
      cases: spine.cases ?? [],
      edges: spine.edges ?? [],
      traps: spine.traps ?? [],
    }).filter((i) => typeof i.id === "string" && typeof i.text === "string");
  } catch {
    return [];
  }
}

export async function withSpines<T extends GenerateBody>(
  db: SupabaseClient,
  body: T,
): Promise<T> {
  const { spines: _dropped, ...rest } = body;
  if (body.kind !== "exam" || !body.topicId || !Array.isArray(body.pool))
    return rest as T;
  if (!(await ownsTopic(db, body.topicId))) return rest as T;
  const ids = body.pool
    .map((p) => p?.id)
    .filter((id): id is string => typeof id === "string");
  if (ids.length === 0) return rest as T;
  const rows = await readContentRows(
    db,
    body.topicId,
    ids.map((nodeId) => ({ nodeId, kind: "spine" })),
  );
  const spines: Record<string, SpineItem[]> = {};
  for (const r of rows) {
    if (r.kind !== "spine" || !ids.includes(r.nodeId)) continue;
    const items = itemsOf(r.payload);
    if (items.length) spines[r.nodeId] = items;
  }
  return (Object.keys(spines).length ? { ...rest, spines } : rest) as T;
}
