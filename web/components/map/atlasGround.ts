// The ground under the atlas: land raised under every concept and along every
// road, frayed by seeded noise. Pure, and deterministic — a coast never moves.

import type { AtlasInput } from "@/components/map/atlasTerrain";
import type { Pt } from "@/components/map/mapGeometry";
import { fbm } from "@/components/map/atlasFields";

const SIGMA = 78;
/** The height the sea stands at. */
export const SEA = 0.5;

/** The heightfield on a `w`×`h` grid whose cell (0,0) sits at map point (x0,y0). */
export function heightfield(
  input: AtlasInput,
  x0: number,
  y0: number,
  w: number,
  h: number,
  res: number,
) {
  const { ids, edges, positions, seed } = input;
  const out = new Float32Array(w * h);
  // Separable: exp(-(dx²+dy²)) = exp(-dx²)·exp(-dy²), so one row and one
  // column of exponentials per bump instead of one per pixel.
  const bump = (p: Pt, lift: number, sigma: number) => {
    const cx = (p.x - x0) * res;
    const cy = (p.y - y0) * res;
    const s2 = 2 * (sigma * res) ** 2;
    const r = Math.ceil(sigma * res * 3);
    const i0 = Math.max(0, Math.floor(cx - r));
    const i1 = Math.min(w, Math.ceil(cx + r));
    const row = new Float32Array(Math.max(0, i1 - i0));
    for (let i = i0; i < i1; i++) row[i - i0] = lift * Math.exp(-((i - cx) ** 2) / s2);
    for (let j = Math.max(0, Math.floor(cy - r)); j < Math.min(h, cy + r); j++) {
      const col = Math.exp(-((j - cy) ** 2) / s2);
      const o = j * w + i0;
      for (let i = 0; i < row.length; i++) out[o + i] += row[i] * col;
    }
  };
  for (const id of ids) {
    const p = positions[id];
    if (p) bump(p, 1, SIGMA);
  }
  // Roads become ridges joining their land; a gap's dashed road stays a strait.
  for (const [a, b, dashed] of edges) {
    const pa = positions[a];
    const pb = positions[b];
    if (!pa || !pb || dashed) continue;
    const steps = Math.ceil(Math.hypot(pb.x - pa.x, pb.y - pa.y) / 60);
    for (let k = 1; k < steps; k++) {
      const t = k / steps;
      bump(
        { x: pa.x + (pb.x - pa.x) * t, y: pa.y + (pb.y - pa.y) * t },
        0.45,
        SIGMA * 0.7,
      );
    }
  }
  // Broad noise shapes the land; fine noise frays the coast into coves. Open
  // sea stays flat — no noise, no cost.
  const rough = sampled(w, 2, (i, j) => {
    const x = x0 + i / res;
    const y = y0 + j / res;
    return fbm(x / 340, y / 340, seed) * 0.8 + fbm(x / 70, y / 70, seed + 9) * 0.3;
  });
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const k = j * w + i;
      if (out[k] >= 0.08) out[k] += rough(i, j) * Math.min(1, out[k] * 2);
    }
  return out;
}

/** `f` sampled every `step` cells, only where asked, and blended between — a
 *  field as smooth as the noise under it for a fraction of the noise. */
export function sampled(w: number, step: number, f: (i: number, j: number) => number) {
  const cols = Math.ceil(w / step) + 2;
  const known = new Map<number, Float32Array>();
  const at = (a: number, b: number) => {
    let row = known.get(b);
    if (!row) known.set(b, (row = new Float32Array(cols).fill(NaN)));
    return Number.isNaN(row[a]) ? (row[a] = f(a * step, b * step)) : row[a];
  };
  return (i: number, j: number) => {
    const a = Math.floor(i / step);
    const b = Math.floor(j / step);
    const u = i / step - a;
    const v = j / step - b;
    const top = u ? at(a, b) * (1 - u) + at(a + 1, b) * u : at(a, b);
    if (!v) return top;
    const low = u ? at(a, b + 1) * (1 - u) + at(a + 1, b + 1) * u : at(a, b + 1);
    return top * (1 - v) + low * v;
  };
}
