// Which spine items this learner has missed (docs/PLAN-FLOW.md §7), from what
// the store already holds: the signals each phase filed with its attempt, and
// the cards that lapsed. The latest evidence on an item is the one that counts,
// so a trap missed in Consume and handled in Perform is no longer weak.

import {
  cardEvidence,
  latestEvidence,
  signalEvidence,
  spineBucket,
  type SpineEvidence,
  type SpineSignal,
} from "@/lib/curriculum";
import type { StoredFsrsState } from "@/lib/fsrs";
import { readAll, type Db } from "./shared";

/** `detail.signals` as written by the clients, or nothing: `detail` is a
 *  learner's own row, so its shape is checked, never trusted. */
export function signalsOf(detail: unknown): SpineSignal[] {
  const signals = (detail as { signals?: unknown } | null)?.signals;
  if (!Array.isArray(signals)) return [];
  return signals.filter(
    (s): s is SpineSignal =>
      !!s && typeof s.passed === "boolean" && Array.isArray(s.spine),
  );
}

/** Weak item ids per node. */
export async function weakSpines(
  db: Db,
  topicId: string,
  nodeIds: string[],
): Promise<Map<string, Set<string>>> {
  const [attempts, cards] = await Promise.all([
    readAll<{ node_id: string; detail: unknown; at: string }>(
      (a, b) =>
        db
          .from("phase_attempts")
          .select("node_id, detail, at")
          .eq("topic_id", topicId)
          .in("node_id", nodeIds)
          .order("at", { ascending: true })
          .range(a, b),
      "weakSpines/attempts",
    ),
    readAll<{
      node_id: string;
      source: string;
      content: { spine?: string[] } | null;
      fsrs: StoredFsrsState | null;
    }>(
      (a, b) =>
        db
          .from("cards")
          .select("node_id, source, content, fsrs")
          .eq("topic_id", topicId)
          .in("node_id", nodeIds)
          .range(a, b),
      "weakSpines/cards",
    ),
  ]);
  const evidence = new Map<string, SpineEvidence[]>();
  const add = (nodeId: string, es: SpineEvidence[]) =>
    evidence.set(nodeId, [...(evidence.get(nodeId) ?? []), ...es]);
  for (const a of attempts)
    add(a.node_id, signalEvidence(signalsOf(a.detail), Date.parse(a.at)));
  for (const c of cards)
    if (c.fsrs)
      add(
        c.node_id,
        cardEvidence({ source: c.source, spine: c.content?.spine, fsrs: c.fsrs }),
      );
  const out = new Map<string, Set<string>>();
  for (const [nodeId, es] of evidence) {
    const missed = [...latestEvidence(es).values()].filter(
      (e) => !e.held && spineBucket(e.id),
    );
    if (missed.length) out.set(nodeId, new Set(missed.map((e) => e.id)));
  }
  return out;
}
