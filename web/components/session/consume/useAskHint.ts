import { useEffect, useState } from "react";

/** Where the floating "Ask about this" button sits over a section's prose. */
export interface AskHint {
  chunkId: string;
  text: string;
  /** Centre of the selection, relative to the prose box. */
  x: number;
  /** Top of the selection, relative to the prose box. */
  y: number;
}

/**
 * Highlight → ask: a small floating button follows text selection inside any
 * section's prose (an element carrying `data-chunk-id`), instead of a
 * permanent link under every one of them.
 */
export function useAskHint(): [AskHint | null, (h: AskHint | null) => void] {
  const [askHint, setAskHint] = useState<AskHint | null>(null);
  useEffect(() => {
    const onSelectionChange = () => {
      const sel = window.getSelection();
      const text = sel?.toString().trim() ?? "";
      if (!sel || sel.isCollapsed || !text) {
        setAskHint(null);
        return;
      }
      const anchor = sel.anchorNode;
      const el = anchor instanceof Element ? anchor : anchor?.parentElement;
      const prose = el?.closest("[data-chunk-id]") as HTMLElement | null;
      if (!prose) {
        setAskHint(null);
        return;
      }
      const rect = sel.getRangeAt(0).getBoundingClientRect();
      const parentRect = prose.getBoundingClientRect();
      setAskHint({
        chunkId: prose.dataset.chunkId!,
        text,
        x: rect.left - parentRect.left + rect.width / 2,
        y: rect.top - parentRect.top,
      });
    };
    document.addEventListener("selectionchange", onSelectionChange);
    return () => document.removeEventListener("selectionchange", onSelectionChange);
  }, []);
  return [askHint, setAskHint];
}
