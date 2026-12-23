"use client";

// A concept's spine on this side of the wire. Clients never ask for one to be
// written — the server makes it with the map, or with the first phase that needs
// it — so all there is to do here is read the row once it is likely to be there:
// when the concept is opened, and again when a phase of it has just landed.

import { useCallback, useEffect, useRef } from "react";
import { spineStanding, type Standing } from "@/lib/curriculum";
import { logWarning } from "@/lib/log";
import { loadContent } from "@/lib/persistence";
import type { RunState } from "@/components/atlas/useRunState";

export function useSpineLoad(run: RunState, nodeId: string | null): void {
  const { topicId, topicIdRef, spineCache, setSpineCache, runLanguage } = run;
  const { consumeCache, explainCache, performCache } = run;
  // Each address is read once: with nothing new behind it, asking again would
  // only be told the same thing.
  const asked = useRef(new Set<string>());
  const phases = nodeId
    ? [consumeCache, explainCache, performCache].filter((c) => c[nodeId]).length
    : 0;
  const missing = !!nodeId && !spineCache[nodeId];
  useEffect(() => {
    if (!topicId || !nodeId || !missing) return;
    const at = `${topicId}:${nodeId}:${runLanguage ?? ""}:${phases}`;
    if (asked.current.has(at)) return;
    asked.current.add(at);
    loadContent(topicId, { nodes: [nodeId], kinds: ["spine"] })
      .then(({ spine }) => {
        if (spine[nodeId] && topicIdRef.current === topicId)
          setSpineCache((p) => ({ ...p, [nodeId]: spine[nodeId] }));
      })
      .catch((err: unknown) => {
        // The panel simply has no ledger; opening the concept again retries.
        asked.current.delete(at);
        logWarning("spine_load_failed", err, { node: nodeId });
      });
  }, [topicId, topicIdRef, nodeId, missing, phases, runLanguage, setSpineCache]);
}

/** Where the learner stands on each item of a node's spine, or undefined while
 *  this device holds no spine for it. Answered from a cache per run state, so a
 *  caller may ask for the same node on every render. */
export function useSpineStanding(
  run: RunState,
): (nodeId: string) => Record<string, Standing> | undefined {
  const { spineCache, consumeCache, consumeProgress, performCache } = run;
  const { phaseProgress, cards } = run;
  const memo = useRef<{ key: unknown[]; of: Map<string, Record<string, Standing>> }>({
    key: [],
    of: new Map(),
  });
  return useCallback(
    (nodeId) => {
      const spine = spineCache[nodeId];
      if (!spine) return undefined;
      const key = [
        spineCache,
        consumeCache,
        consumeProgress,
        performCache,
        phaseProgress,
        cards,
      ];
      if (key.some((k, i) => k !== memo.current.key[i]))
        memo.current = { key, of: new Map() };
      const held = memo.current.of.get(nodeId);
      if (held) return held;
      const standing = spineStanding(spine, {
        chunks: consumeCache[nodeId],
        progress: consumeProgress[nodeId],
        performContent: performCache[nodeId],
        slots: phaseProgress[nodeId],
        cards: cards.filter((c) => c.nodeId === nodeId),
      });
      memo.current.of.set(nodeId, standing);
      return standing;
    },
    [spineCache, consumeCache, consumeProgress, performCache, phaseProgress, cards],
  );
}
