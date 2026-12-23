// The map's geometry as pure functions — the road between two concepts, the
// box the map occupies, the view that frames it, the stage meridians, the arcs
// of a node's phase ring. The canvas, its controls and the seal all draw from
// here, and `tests/mapGeometry.test.ts` pins it without a DOM.

import type { PhaseId } from "@/lib/curriculum";

export interface ViewTransform {
  x: number;
  y: number;
  scale: number;
}

export interface Pt {
  x: number;
  y: number;
}

export interface Bounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

/** How far the canvas zooms in either direction — wheel, buttons and fit. */
export const ZOOM = { min: 0.34, max: 1.7 } as const;

const clampScale = (s: number) => Math.min(ZOOM.max, Math.max(ZOOM.min, s));

/**
 * A road from prerequisite to dependent. The layout runs left to right by
 * depth, so the curve leaves and arrives horizontally — an S between columns,
 * and a gentle arc for a node dragged behind its prerequisite.
 */
export function edgePath(a: Pt, b: Pt): string {
  const dir = b.x >= a.x ? 1 : -1;
  const dx = Math.max(36, Math.abs(b.x - a.x) * 0.5) * dir;
  return `M${a.x},${a.y} C${a.x + dx},${a.y} ${b.x - dx},${b.y} ${b.x},${b.y}`;
}

/** The box every placed node sits in, or null for an empty map. */
export function mapBounds(positions: Record<string, Pt>, ids?: string[]): Bounds | null {
  const pts = (ids ?? Object.keys(positions)).map((id) => positions[id]).filter(Boolean);
  if (!pts.length) return null;
  return {
    minX: Math.min(...pts.map((p) => p.x)),
    minY: Math.min(...pts.map((p) => p.y)),
    maxX: Math.max(...pts.map((p) => p.x)),
    maxY: Math.max(...pts.map((p) => p.y)),
  };
}

/**
 * The view that puts `bounds` in the middle of the part of the canvas the
 * learner can actually see — `insets` are the rails and bars laid over it.
 * Never zooms past 1.1: a two-node map framed at full stretch reads as a
 * mistake, not as a map.
 */
export function fitView(
  bounds: Bounds,
  box: { w: number; h: number },
  insets: { left: number; right: number; top: number; bottom: number },
  /** Frame this point instead of the whole map, at a readable zoom — for a
   *  screen too small to show all of it legibly. */
  focus?: Pt,
  pad = 110,
): ViewTransform {
  if (focus)
    return { x: box.w / 2 - focus.x * 0.8, y: box.h / 2 - focus.y * 0.8, scale: 0.8 };
  const freeW = Math.max(box.w - insets.left - insets.right, 120);
  const freeH = Math.max(box.h - insets.top - insets.bottom, 120);
  const w = bounds.maxX - bounds.minX + pad * 2;
  const h = bounds.maxY - bounds.minY + pad * 2;
  const scale = clampScale(Math.min(freeW / w, freeH / h, 1.1));
  const cx = (bounds.minX + bounds.maxX) / 2;
  const cy = (bounds.minY + bounds.maxY) / 2;
  return {
    x: insets.left + freeW / 2 - cx * scale,
    y: insets.top + freeH / 2 - cy * scale,
    scale,
  };
}

/** The most concepts a phone frames whole. One more and the names, wrapped to
 *  their columns, stop being readable at that size. */
const PHONE_WHOLE = 4;

/**
 * The view a map opens on: all of it, clear of the rails and bars laid over it.
 * A phone can only do that for a small map; a bigger one opens on `phoneFocus`.
 */
export function openingView(
  { ids, display, positions, bounds }: Parameters<typeof phoneFocus>[0],
  box: { w: number; h: number },
  insets: Parameters<typeof fitView>[2],
  phone: boolean,
): ViewTransform {
  if (!phone) return fitView(bounds, box, insets);
  // The invite plate stands at the foot of a phone's chart.
  const clear = { ...insets, bottom: 96 };
  return ids.length <= PHONE_WHOLE
    ? fitView(bounds, box, clear, undefined, 116)
    : fitView(bounds, box, clear, phoneFocus({ ids, display, positions, bounds }));
}

/**
 * How much bigger to set the names and the marks than the map under them, so a
 * name reads the same at arm's length whether the map is framed whole on a
 * phone or zoomed right in. `most` is what the map's own spacing leaves room
 * for (`nameRoom`).
 */
export const legible = (scale: number, most: number) =>
  Math.max(0.74, Math.min(most, scale ** -0.77));

/** How wide each concept's name may run before it wraps — its column, less a
 *  gutter — and how far names may be enlarged before two rows of them touch. */
export function nameRoom(positions: Record<string, Pt>, ids: string[]) {
  const wide: Record<string, number> = {};
  let most = 2.4;
  for (const id of ids) {
    const p = positions[id];
    if (!p) continue;
    let dx = 280;
    for (const other of ids) {
      const q = positions[other];
      if (other === id || !q) continue;
      const [x, y] = [Math.abs(q.x - p.x), Math.abs(q.y - p.y)];
      if (y < 74 && x > 24) dx = Math.min(dx, x);
      else if (x < 200 && y >= 74) most = Math.min(most, y / 74);
    }
    wide[id] = Math.max(110, dx * 0.9);
    most = Math.min(most, Math.max(1, wide[id] / 90));
  }
  return { wide, most: Math.max(1, most) };
}

/** Where a phone opens the map: the lit node, else one in progress, else (a
 *  finished map) the map's middle — framing all of it at phone width shrank the
 *  names past reading and the seals to 9px. */
export function phoneFocus({
  ids,
  display,
  positions,
  bounds,
}: {
  ids: string[];
  display: Record<string, string>;
  positions: Record<string, Pt>;
  bounds: Bounds;
}): Pt {
  const lit =
    ids.find((id) => display[id] === "frontier") ??
    ids.find((id) => ["learning", "shaky", "gap"].includes(display[id] ?? ""));
  return (
    (lit && positions[lit]) || {
      x: (bounds.minX + bounds.maxX) / 2,
      y: (bounds.minY + bounds.maxY) / 2,
    }
  );
}

/** Zoom by `factor`, keeping the canvas point under (`px`, `py`) where it is. */
export function zoomAt(view: ViewTransform, factor: number, px: number, py: number) {
  const scale = clampScale(view.scale * factor);
  return {
    x: px - (px - view.x) * (scale / view.scale),
    y: py - (py - view.y) * (scale / view.scale),
    scale,
  };
}

const ROMAN: [number, string][] = [
  [10, "X"],
  [9, "IX"],
  [5, "V"],
  [4, "IV"],
  [1, "I"],
];

export function roman(n: number): string {
  let out = "";
  for (const [v, s] of ROMAN) {
    while (n >= v) {
      out += s;
      n -= v;
    }
  }
  return out;
}

/**
 * One meridian per depth stage (`node.g`), at the mean x of the nodes in it —
 * so it follows the learner's drags instead of pinning the layout's columns.
 */
export function stageBands(
  nodes: { id: string; g: number }[],
  positions: Record<string, Pt>,
): { g: number; x: number; label: string }[] {
  const byG = new Map<number, number[]>();
  for (const n of nodes) {
    const p = positions[n.id];
    if (p) byG.set(n.g, [...(byG.get(n.g) ?? []), p.x]);
  }
  return [...byG.entries()]
    .sort(([a], [b]) => a - b)
    .map(([g, xs], i) => ({
      g,
      x: xs.reduce((s, x) => s + x, 0) / xs.length,
      // Numbered by rank, not by `g`: depth starts at 0 on some maps and 1 on
      // others, and a stage called "" is worse than one called by its place.
      label: roman(i + 1),
    }));
}

/** An SVG arc on a circle of radius `r` centred on (`c`, `c`), angles in degrees
 *  clockwise from twelve o'clock. */
function arc(c: number, r: number, from: number, to: number): string {
  const at = (deg: number) => {
    const rad = ((deg - 90) * Math.PI) / 180;
    return `${(c + r * Math.cos(rad)).toFixed(2)},${(c + r * Math.sin(rad)).toFixed(2)}`;
  };
  return `M${at(from)} A${r},${r} 0 ${to - from > 180 ? 1 : 0} 1 ${at(to)}`;
}

/**
 * A node's phase ring: one segment per phase of its plan, in plan order from
 * twelve o'clock, each marked done or not. The gap between segments is what
 * makes it read as rungs rather than as a progress bar.
 */
export function phaseArcs(
  plan: readonly PhaseId[],
  done: readonly PhaseId[] = [],
  c: number,
  r: number,
): { d: string; done: boolean }[] {
  const n = plan.length;
  if (!n) return [];
  const span = 360 / n;
  const gap = n > 1 ? Math.min(14, span * 0.28) : 0;
  return plan.map((phase, i) => ({
    d: arc(c, r, i * span + gap / 2, (i + 1) * span - gap / 2 - (n === 1 ? 0.01 : 0)),
    done: done.includes(phase),
  }));
}
