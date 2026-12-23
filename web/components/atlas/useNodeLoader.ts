"use client";

import { useCallback } from "react";
import type { ConceptNode } from "@/lib/curriculum";

const never = () => false;

/**
 * One surface's loader: fetch it, put it in the run's cache, hand it back.
 *
 * Thirteen of these were the same eight lines with three names changed. That is
 * transport, which is the half the phases are meant to share — the reducers,
 * content shapes and gates stay purpose-built per phase, and nothing here
 * touches any of them.
 *
 * `prev[node.id] ? prev` is load-bearing: a warm that lands after the learner
 * has already opened the surface must not replace what they are reading.
 */
export function useNodeLoader<P, T>(
  fetcher: (p: P, o?: { prefetch: true }) => Promise<T>,
  params: (node: ConceptNode) => P,
  set: React.Dispatch<React.SetStateAction<Record<string, T>>>,
  /** Nodes on screen from another request: a warm landing late is not theirs. */
  isHeld: (nodeId: string) => boolean = never,
) {
  return useCallback(
    async (node: ConceptNode, prefetch = false) => {
      const content = await fetcher(
        params(node),
        prefetch ? { prefetch: true } : undefined,
      );
      if (!isHeld(node.id))
        set((prev) => (prev[node.id] ? prev : { ...prev, [node.id]: content }));
      return content;
    },
    [fetcher, params, set, isHeld],
  );
}
