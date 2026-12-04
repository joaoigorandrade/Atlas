"use client";

import { useRef } from "react";
import type { AltKey, ConsumeChunk, ConsumeModelBeat } from "@/lib/curriculum";
import { ModelView } from "./ModelView";
import type { ConsumeSession } from "./shared";

/**
 * The open lens. Mounted last and fixed-positioned by the caller's tree, so
 * the section it belongs to is still there — and still scrolled where the
 * learner left it — the moment this closes. Keyed on section + lens so
 * switching lenses restarts the cascade rather than continuing the previous
 * one's count.
 */
export function OpenLens({
  model,
  chunks,
  beats,
  streaming,
  onClose,
}: {
  model: ConsumeSession["model"];
  chunks: ConsumeChunk[];
  beats: ConsumeModelBeat[] | undefined;
  streaming: boolean;
  onClose: () => void;
}) {
  // The section the open lens belongs to, looked up rather than carried in
  // session state: while the pass is still streaming a section can be replaced
  // in place, and the view must render the copy that is actually on screen.
  const chunk = model ? chunks.find((c) => c.id === model.chunkId) : undefined;
  // The lens dialog animates out after `model` has already cleared, so the
  // last open one is held back for those frames.
  const last = useRef<{ key: string; lens: AltKey; chunk: ConsumeChunk } | null>(null);
  const open = Boolean(model && chunk);
  if (model && chunk) {
    last.current = { key: `${model.chunkId}:${model.lens}`, lens: model.lens, chunk };
  }
  const shown = last.current;
  if (!shown) return null;
  return (
    <ModelView
      key={shown.key}
      open={open}
      lens={shown.lens}
      chunk={shown.chunk}
      beats={beats ?? []}
      streaming={streaming}
      onClose={onClose}
    />
  );
}
