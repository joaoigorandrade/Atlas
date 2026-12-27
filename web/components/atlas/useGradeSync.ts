"use client";

import { useEffect, useRef } from "react";
import { createGradeSync, type GradeSync } from "@/components/atlas/gradeSync";
import type { ReviewStore } from "@/components/atlas/useReviewStore";

/** Grades go to the server as grades (`gradeSync`); the store's copy is the
 *  server's to write. When it overrules ours — a stale copy refused, an undo
 *  answered — its card replaces the local one. */
export function useGradeSync(
  storeRef: React.RefObject<ReviewStore>,
  forgetUndoRef: React.RefObject<(cardId: string) => void>,
) {
  const syncRef = useRef<GradeSync | null>(null);
  useEffect(() => {
    const sync = createGradeSync((topicId, card, refused) => {
      const id = storeRef.current.adopt(topicId, card);
      // A refused grade wrote nothing: its undo would take back another's.
      if (id && refused) forgetUndoRef.current(id);
    });
    syncRef.current = sync;
    return () => {
      sync.dispose();
      syncRef.current = null;
    };
  }, [storeRef, forgetUndoRef]);
  return syncRef;
}
