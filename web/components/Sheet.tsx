"use client";

import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { color, font } from "@/lib/theme";

/**
 * A full-screen surface over the map: every session phase, the review queue,
 * the calibration read-out, settings — a leaf of the atlas laid over the
 * chart. It has no motion of its own: arriving and leaving is the screen crossfade
 * (`usePageTurn`), which animates snapshots of both pages on the compositor.
 */
export default function Sheet({
  style,
  children,
  ...rest
}: {
  style?: CSSProperties;
  children: ReactNode;
} & Omit<React.HTMLAttributes<HTMLDivElement>, "style" | "children">) {
  const ref = useRef<HTMLDivElement>(null);
  useSheetFocus(ref);
  return (
    <div
      ref={ref}
      tabIndex={-1}
      // Every surface this shell renders sits over the map and takes the whole
      // screen, so the modal semantics belong here rather than being restated
      // (or forgotten) at each call site. The name comes from the call site —
      // only it knows which phase this is.
      role="dialog"
      aria-modal="true"
      className="at-paper"
      {...rest}
      style={{
        position: "absolute",
        inset: 0,
        color: color.ink,
        display: "flex",
        flexDirection: "column",
        fontFamily: font.serif,
        fontSize: 16,
        zIndex: 30,
        outline: "none",
        ...style,
      }}
    >
      {children}
      {/* Empty until there is a result to say — see `lib/announce.ts`. */}
      <div role="status" className="at-sr" data-announce="" />
    </div>
  );
}

/**
 * Keep the keyboard on the sheet. It opens on the sheet itself; and since an
 * answer usually removes the button that gave it — which drops focus to
 * `<body>`, back at the top of the page — focus then moves to the nearest
 * thing around that button still on screen.
 */
function useSheetFocus(ref: React.RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    const sheet = ref.current;
    if (!sheet) return;
    const before = document.activeElement;
    if (!sheet.contains(before)) sheet.focus({ preventScroll: true });
    /** The last focused element, and everything it sat in. */
    let trail: HTMLElement[] = [];
    const onFocus = (e: FocusEvent) => {
      trail = [];
      for (
        let el = e.target as HTMLElement | null;
        el && el !== sheet;
        el = el.parentElement
      )
        trail.push(el);
    };
    const watch = new MutationObserver(() => {
      // Still there: focus was let go on purpose, by a click on the page.
      if (document.activeElement !== document.body || !trail[0] || trail[0].isConnected)
        return;
      const near = trail.find((el) => el.isConnected && sheet.contains(el)) ?? sheet;
      if (!near.hasAttribute("tabindex")) near.tabIndex = -1;
      near.style.outline = "none";
      near.focus({ preventScroll: true });
    });
    sheet.addEventListener("focusin", onFocus);
    watch.observe(sheet, { childList: true, subtree: true });
    return () => {
      watch.disconnect();
      sheet.removeEventListener("focusin", onFocus);
      const back = before?.isConnected ? before : document.querySelector("[data-screen]");
      if (back instanceof HTMLElement) back.focus({ preventScroll: true });
    };
  }, [ref]);
}
