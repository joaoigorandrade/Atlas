"use client";

import { useEffect } from "react";

/** The canvas's wheel and trackpad zoom, handed on as wheel events. */
export function useWheelZoom(
  elRef: React.RefObject<HTMLElement | null>,
  on: React.RefObject<{ onWheel: (e: WheelEvent) => void }>,
): void {
  useEffect(() => {
    const el = elRef.current;
    if (!el) return;
    const handler = (e: WheelEvent) => on.current.onWheel(e);
    el.addEventListener("wheel", handler, { passive: false });
    // Desktop Safari reports a trackpad pinch as gesture events, not as the
    // ctrl+wheel every other browser sends: say it as one. A touch screen's
    // pinch is its own handler's.
    let scale = 1;
    const gesture = (e: Event) => {
      if (navigator.maxTouchPoints > 0) return;
      e.preventDefault();
      const g = e as MouseEvent & { scale: number };
      if (e.type === "gesturestart") scale = 1;
      const { clientX, clientY } = g;
      const deltaY = -Math.log(g.scale / scale) * 100;
      scale = g.scale;
      handler(new WheelEvent("wheel", { deltaY, ctrlKey: true, clientX, clientY }));
    };
    el.addEventListener("gesturestart", gesture);
    el.addEventListener("gesturechange", gesture);
    return () => {
      el.removeEventListener("wheel", handler);
      el.removeEventListener("gesturestart", gesture);
      el.removeEventListener("gesturechange", gesture);
    };
  }, [elRef, on]);
}
