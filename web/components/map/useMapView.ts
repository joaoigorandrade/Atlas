"use client";

// How the map's transformed layer is held: framed once when it first comes on
// screen, promoted to its own compositor layer only while it moves, and its
// names kept at a readable size at every zoom.

import { useEffect, useMemo, useRef } from "react";
import { layout } from "@/lib/theme";
import {
  legible,
  nameRoom,
  openingView,
  type Bounds,
  type Pt,
  type ViewTransform,
} from "@/components/map/mapGeometry";

/** How long after the last pan or zoom the layer settles. */
const SETTLE_MS = 180;

/**
 * `will-change` keeps a pan off the painter, but a browser may hold a promoted
 * layer at the resolution it was first drawn at — so a map left promoted is
 * soft at every zoom but one. It is promoted while it moves and let go when it
 * stops, which repaints it once, sharp.
 */
export function useSharpLayer(view: ViewTransform) {
  const layer = useRef<HTMLDivElement>(null);
  const first = useRef(true);
  useEffect(() => {
    const el = layer.current;
    if (!el || first.current) {
      first.current = false;
      return;
    }
    el.style.willChange = "transform";
    const id = setTimeout(() => (el.style.willChange = ""), SETTLE_MS);
    return () => clearTimeout(id);
  }, [view]);
  return layer;
}

/** The room each name has, and `--k`: how much to enlarge it at this zoom. */
export function useNames(positions: Record<string, Pt>, ids: string[], scale: number) {
  const { wide, most } = useMemo(() => nameRoom(positions, ids), [positions, ids]);
  return { wide, k: Math.round(legible(scale, most) * 100) / 100 };
}

/**
 * Frame the whole map the first time it is on screen — a reload used to open on
 * a fixed corner of it, half under the plan rail. Opening a fresh map still
 * lands on its lit node: onboarding's `centerOn` runs after this.
 */
export function useFraming(
  live: boolean,
  box: { w: number; h: number },
  bounds: Bounds | null,
  map: {
    ids: string[];
    display: Record<string, string>;
    positions: Record<string, Pt>;
  },
  inset: { left: number; right: number },
  onView: (view: ViewTransform) => void,
) {
  const framed = useRef(false);
  useEffect(() => {
    if (!live || !bounds || !box.w || framed.current) return;
    framed.current = true;
    const insets = { ...inset, top: layout.topBar, bottom: 0 };
    onView(openingView({ ...map, bounds }, box, insets, box.w < layout.phone));
  });
}
