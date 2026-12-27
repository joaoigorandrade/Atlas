"use client";

// Pan, zoom and node drag for the map canvas — the view transform, the node
// positions it moves, and the window listeners that drive both. Split out of
// AtlasApp (Phase 2.1); everything it needs from the run arrives as arguments.

import { useCallback, useEffect, useRef, useState } from "react";
import { layout } from "@/lib/theme";
import { zoomAt, type ViewTransform } from "@/components/map/mapGeometry";
import type { NodeState } from "@/lib/curriculum";
import { useLanguage } from "@/lib/i18n";
import { TOAST_STRINGS } from "@/lib/toastCopy";

/** How long a move to a node takes. */
const GLIDE_MS = 380;

/** Zoom per wheel step, by how far it travelled: a trackpad sends dozens of
 *  small deltas where a mouse sends one of ~100, and a fixed step per event
 *  made the trackpad race. A pinch (`ctrlKey`) reports far smaller ones. */
export function wheelFactor(
  e: Pick<WheelEvent, "deltaX" | "deltaY" | "deltaMode" | "ctrlKey">,
): number {
  if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return 1;
  const px = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1);
  const step = -px * (e.ctrlKey ? 0.01 : 0.0012);
  return Math.exp(Math.max(-0.25, Math.min(0.25, step)));
}

interface DragState {
  id: string;
  startX: number;
  startY: number;
  originX: number;
  originY: number;
  /** Set once the pointer has travelled far enough to be a drag rather than a
   *  click — a click selects, a drag never does. */
  moved: boolean;
}

interface PanState {
  startX: number;
  startY: number;
  originX: number;
  originY: number;
  /** The territory pressed on, selected if the press never became a pan. */
  id?: string;
}

/** The part of the window no panel covers once a node is selected. */
function freeBand() {
  const { innerWidth: w, innerHeight: h } = window;
  const phone = w < layout.phone;
  return {
    left: w >= layout.railsMin ? layout.leftRail : 0,
    right: phone ? w : w - layout.nodePanel,
    bottom: phone ? h * 0.45 : h,
  };
}

export function useCanvas(opts: {
  /** Selecting is the map's business, not the canvas's — a click lands here. */
  setSelectedId: (id: string | null) => void;
  /** Displayed (not stored) node states, for the locked-node nudge. */
  displayRef: React.RefObject<Record<string, NodeState>>;
  showToast: (message: string, kicker?: string) => void;
  /** Node positions live on the run — they are persisted, and a drag is an
   *  edit to the saved map, not to a view-local copy. The canvas moves them;
   *  it does not own them. */
  positionsRef: React.RefObject<Record<string, { x: number; y: number }>>;
  setPositions: React.Dispatch<
    React.SetStateAction<Record<string, { x: number; y: number }>>
  >;
}) {
  const { setSelectedId, displayRef, showToast, positionsRef, setPositions } = opts;
  const { language } = useLanguage();

  const [view, commitView] = useState<ViewTransform>({ x: 40, y: 30, scale: 0.72 });

  // The view moves on every pointer event of a pan or a wheel, and a mouse can
  // fire several of those a frame; each used to be a full render of the app.
  // The ref takes every step at once (so wheel deltas compound correctly) and
  // React sees at most one commit per frame.
  const viewRef = useRef(view);
  const frame = useRef(0);
  const glide = useRef(0);
  const moveTo = useCallback((next: React.SetStateAction<ViewTransform>) => {
    viewRef.current = typeof next === "function" ? next(viewRef.current) : next;
    if (frame.current) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = 0;
      commitView(viewRef.current);
    });
  }, []);
  /** Any other move — a pan, a wheel, a fit — takes over from a glide. */
  const setView = useCallback(
    (next: React.SetStateAction<ViewTransform>) => {
      cancelAnimationFrame(glide.current);
      moveTo(next);
    },
    [moveTo],
  );
  const glideTo = useCallback(
    (to: ViewTransform) => {
      cancelAnimationFrame(glide.current);
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches)
        return moveTo(to);
      const from = viewRef.current;
      const start = performance.now();
      const step = (now: number) => {
        const t = Math.min(1, Math.max(0, (now - start) / GLIDE_MS));
        const k = 1 - Math.pow(1 - t, 3);
        const at = (key: keyof ViewTransform) => from[key] + (to[key] - from[key]) * k;
        moveTo(t < 1 ? { x: at("x"), y: at("y"), scale: at("scale") } : to);
        if (t < 1) glide.current = requestAnimationFrame(step);
      };
      glide.current = requestAnimationFrame(step);
    },
    [moveTo],
  );
  useEffect(() => () => cancelAnimationFrame(glide.current), []);
  const dragRef = useRef<DragState | null>(null);
  const panRef = useRef<PanState | null>(null);

  const onWheel = useCallback(
    (e: WheelEvent) => {
      e.preventDefault();
      setView(zoomAt(viewRef.current, wheelFactor(e), e.clientX, e.clientY));
    },
    [setView],
  );

  const onCanvasDown = useCallback(
    (e: React.MouseEvent, id?: string) => {
      panRef.current = {
        startX: e.clientX,
        startY: e.clientY,
        originX: viewRef.current.x,
        originY: viewRef.current.y,
        id,
      };
      setSelectedId(null);
    },
    [setSelectedId],
  );

  const onNodeDown = useCallback(
    (e: React.MouseEvent, id: string) => {
      e.stopPropagation();
      const pos = positionsRef.current[id];
      dragRef.current = {
        id,
        startX: e.clientX,
        startY: e.clientY,
        originX: pos.x,
        originY: pos.y,
        moved: false,
      };
    },
    [positionsRef],
  );

  /**
   * Bring a node into view — into the *free* band, not the middle of the
   * window. The plan rail (262) and the node detail (356) are opaque and
   * always up above 1280, so centring on `innerWidth / 2` parked the node the
   * learner had just selected underneath one of them; the lit node of a fresh
   * map opened behind the rail every time. Below that the detail still opens
   * with the selection. On a phone it is a sheet over the bottom half, so the
   * free band is the top of the screen.
   */
  const centerOn = useCallback(
    (id: string, scale = 0.85) => {
      const pos = positionsRef.current[id];
      if (!pos) return;
      const { left, right, bottom } = freeBand();
      glideTo({
        x: (left + right) / 2 - pos.x * scale,
        y: layout.topBar + (bottom - layout.topBar) / 2 - pos.y * scale,
        scale,
      });
    },
    [positionsRef, glideTo],
  );

  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      const drag = dragRef.current;
      if (drag) {
        const scale = viewRef.current.scale;
        const dx = (e.clientX - drag.startX) / scale;
        const dy = (e.clientY - drag.startY) / scale;
        if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true;
        setPositions((prev) => ({
          ...prev,
          [drag.id]: { x: drag.originX + dx, y: drag.originY + dy },
        }));
        return;
      }
      const pan = panRef.current;
      if (pan) {
        setView((prev) => ({
          ...prev,
          x: pan.originX + (e.clientX - pan.startX),
          y: pan.originY + (e.clientY - pan.startY),
        }));
      }
    };
    const onUp = (e: MouseEvent) => {
      const drag = dragRef.current;
      const pan = panRef.current;
      const still =
        pan && Math.abs(e.clientX - pan.startX) + Math.abs(e.clientY - pan.startY) <= 3;
      const id = drag && !drag.moved ? drag.id : still ? pan.id : undefined;
      if (id) {
        setSelectedId(id);
        // The panel this opens may cover what was just clicked.
        const { left, right } = freeBand();
        if (e.clientX < left || e.clientX > right) centerOn(id, viewRef.current.scale);
        if (displayRef.current[id] === "unknown")
          showToast(TOAST_STRINGS[language].locked);
      }
      dragRef.current = null;
      panRef.current = null;
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    return () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
  }, [showToast, setSelectedId, displayRef, setPositions, language, setView, centerOn]);

  /** A tap on a touch screen: select what it landed on, keeping the zoom the
   *  learner pinched to, or clear the selection on open ground. */
  const onTap = useCallback(
    (id: string | null) => {
      setSelectedId(id);
      if (!id) return;
      centerOn(id, viewRef.current.scale);
      if (displayRef.current[id] === "unknown") showToast(TOAST_STRINGS[language].locked);
    },
    [setSelectedId, centerOn, displayRef, showToast, language],
  );

  return {
    view,
    setView,
    viewRef,
    onWheel,
    onCanvasDown,
    onNodeDown,
    centerOn,
    onTap,
  };
}
