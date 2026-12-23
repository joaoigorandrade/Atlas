// The survey under the atlas: which territory each cell of the ground is in, how
// far it lies from the coast and the borders, the lines themselves traced as
// vector paths, and where each country's name fits.

import type { AtlasInput, Spot, Survey } from "@/components/map/atlasTerrain";
import { distanceFrom, fbm } from "@/components/map/atlasFields";
import { heightfield, sampled, SEA } from "@/components/map/atlasGround";
import {
  chain,
  contours,
  toPath,
  type Frame,
  type Line,
} from "@/components/map/atlasTrace";

/** Water lines sit this many map units off the coast, opening out seaward. */
const WATER = [6, 13.5, 23, 35, 50, 68];
/** How far past the coast territories are still reckoned, so a border is
 *  traced right up to the coast it ends on. */
const SHELF = 0.12;
/** The most a border strays from the straight one, in map units. */
const STRAY = 70;

/**
 * Surveys the ground on a grid whose cell (0,0) is map point (x0,y0): which
 * territory each cell is in, how far it lies from the coast and the borders,
 * the lines themselves, and where each country's name fits.
 */
export function survey(input: AtlasInput, frame: Frame): Survey {
  const { x0, y0, w, h, res } = frame;
  const hf = heightfield(input, x0, y0, w, h, res);
  const lit = input.ids.filter((id) => input.positions[id]);
  const keys = [...new Set(lit.map((id) => input.region[id]))];
  const px = lit.map((id) => (input.positions[id].x - x0) * res);
  const py = lit.map((id) => (input.positions[id].y - y0) * res);
  const pr = lit.map((id) => keys.indexOf(input.region[id]));

  // Each cell's province is its nearest concept — asked of a point warped by
  // noise first, so borders wander like surveyed ones instead of running as
  // Voronoi straights. The distance to the border falls out of the same sum:
  // the bisector between the nearest and the next.
  const who = new Int16Array(w * h).fill(-1);
  const prov = new Int16Array(w * h).fill(-1);
  const qi = new Float32Array(w * h);
  const qj = new Float32Array(w * h);
  const near = new Float32Array(w * h); // cells to the nearest concept
  const border = new Float32Array(w * h);
  const march = new Float32Array(w * h); // cells to the nearest foreign border
  const stray = (s: number) =>
    sampled(
      w,
      4,
      (i, j) =>
        fbm((x0 + i / res) / 160, (y0 + j / res) / 160, input.seed + s) * STRAY * res,
    );
  const [strayX, strayY] = [stray(3), stray(5)];
  const gaps = Float32Array.from(
    { length: lit.length ** 2 },
    (_, c) =>
      Math.hypot(
        px[c % lit.length] - px[Math.floor(c / lit.length)],
        py[c % lit.length] - py[Math.floor(c / lit.length)],
      ) || 1,
  );
  const TILE = 16;
  // Two cells of a tile are never warped much differently from its middle.
  const reach = 2 * (TILE * 0.71 + STRAY * res * 0.4);
  for (let tj = 0; tj < h; tj += TILE)
    for (let ti = 0; ti < w; ti += TILE) {
      let rivals: number[] | undefined;
      for (let j = tj; j < Math.min(h, tj + TILE); j++)
        for (let i = ti; i < Math.min(w, ti + TILE); i++) {
          const k = j * w + i;
          if (hf[k] < SEA - SHELF) continue;
          if (!rivals) {
            const [ci, cj] = [ti + TILE / 2, tj + TILE / 2];
            const [cx, cy] = [ci + strayX(ci, cj), cj + strayY(ci, cj)];
            rivals = rivalsOf(px, py, pr, cx, cy, reach);
          }
          const x = (qi[k] = i + strayX(i, j));
          const y = (qj[k] = j + strayY(i, j));
          let best = Infinity;
          let p = -1;
          for (const n of rivals) {
            const d = (px[n] - x) ** 2 + (py[n] - y) ** 2;
            if (d < best) [best, p] = [d, n];
          }
          let own = 1e4;
          let foreign = 1e4;
          for (const n of rivals) {
            if (n === p) continue;
            const gap = gaps[n * lit.length + p];
            const d = ((px[n] - x) ** 2 + (py[n] - y) ** 2 - best) / (2 * gap);
            if (d < own) own = d;
            if (d < foreign && pr[n] !== pr[p]) foreign = d;
          }
          who[k] = p;
          border[k] = own;
          march[k] = foreign;
          near[k] = Math.sqrt(best);
          if (hf[k] >= SEA) prov[k] = p;
        }
    }

  const coast = distanceFrom(hf, SEA, w, h);

  // Borders: wherever two neighbouring cells answer to different concepts, the
  // line crosses between them where the two are equally near.
  const spot = new Map<number, [number, number]>();
  const segments: [[number, number][], [number, number][]] = [[], []];
  const crossing = (k: number, n: number, id: number) => {
    const [a, b] = [who[k], who[n]];
    if (a < 0 || b < 0 || a === b || (hf[k] < SEA && hf[n] < SEA)) return -1;
    if (!spot.has(id)) {
      const lead = (c: number) =>
        (px[a] - qi[c]) ** 2 +
        (py[a] - qj[c]) ** 2 -
        (px[b] - qi[c]) ** 2 -
        (py[b] - qj[c]) ** 2;
      const v = lead(k);
      const t = Math.min(1, Math.max(0, v / (v - lead(n) || 1)));
      const down = n - k > 1;
      spot.set(id, [(k % w) + (down ? 0 : t), Math.floor(k / w) + (down ? t : 0)]);
    }
    return id;
  };
  for (let j = 0; j < h - 1; j++)
    for (let i = 0; i < w - 1; i++) {
      const k = j * w + i;
      const a = who[k];
      if (a === who[k + 1] && a === who[k + w] && a === who[k + w + 1]) continue;
      const cuts = [
        crossing(k, k + 1, 2 * k),
        crossing(k + 1, k + w + 1, 2 * k + 3),
        crossing(k + w, k + w + 1, 2 * (k + w)),
        crossing(k, k + w, 2 * k + 1),
      ];
      const met = cuts.filter((c) => c >= 0);
      if (met.length < 2) continue;
      const ends = [
        [k, k + 1],
        [k + 1, k + w + 1],
        [k + w, k + w + 1],
        [k, k + w],
      ];
      const abroad = (e: number) => (pr[who[ends[e][0]]] !== pr[who[ends[e][1]]] ? 0 : 1);
      if (met.length === 2) segments[abroad(cuts.indexOf(met[0]))].push([met[0], met[1]]);
      else {
        // Three territories meet in this cell: their borders do too.
        const mid = met.map((c) => spot.get(c)!);
        spot.set(-k - 1, [
          mid.reduce((s, m) => s + m[0], 0) / mid.length,
          mid.reduce((s, m) => s + m[1], 0) / mid.length,
        ]);
        cuts.forEach((c, e) => c >= 0 && segments[abroad(e)].push([c, -k - 1]));
      }
    }
  const line = (l: Line[], passes?: number, tol?: number) =>
    toPath(l, frame, passes, tol);
  const at = (id: number) => spot.get(id)!;

  const tops = (input.stages ?? []).map((x) => {
    const c = Math.round((x - x0) * res);
    const reach = Math.round(46 * res);
    for (let j = 0; j < h; j++)
      for (let i = Math.max(0, c - reach); i <= Math.min(w - 1, c + reach); i++)
        if (prov[j * w + i] >= 0) return y0 + j / res;
    return y0;
  });

  return {
    frame,
    lit,
    prov,
    coast,
    border,
    tint: pr,
    lines: {
      coast: line(contours(hf, w, h, SEA)),
      // Offsets of the coast: smoother than it is, and drawn finer.
      water: WATER.map((d, n) => line(contours(coast, w, h, -d * res), 3 + n, 0.2)),
      marches: line(chain(segments[0], at)),
      borders: line(chain(segments[1], at)),
    },
    spots: placeNames(input, frame, { prov, pr, keys, near, coast, march }),
    tops,
  };
}

/** The concepts that could be nearest, next nearest, or the nearest foreign one
 *  anywhere in a tile centred on (x, y). Keeps the per-cell sum short. */
function rivalsOf(
  px: number[],
  py: number[],
  pr: number[],
  x: number,
  y: number,
  reach: number,
) {
  const d = px.map((p, n) => Math.hypot(p - x, py[n] - y));
  const order = d.map((_, n) => n).sort((a, b) => d[a] - d[b]);
  const next = order[1] ?? order[0];
  const foreign = order.find((n) => pr[n] !== pr[order[0]]) ?? next;
  const far = Math.max(d[next], d[foreign]) + reach;
  return order.filter((n) => d[n] <= far);
}

/** Each named country's name, laid out clear of its cities, its edges and every
 *  name already set. */
function placeNames(
  input: AtlasInput,
  { x0, y0, w, res }: Frame,
  at: {
    prov: Int16Array;
    pr: number[];
    keys: string[];
    near: Float32Array;
    coast: Float32Array;
    march: Float32Array;
  },
): Record<string, Spot> {
  const { prov, pr, keys, near, coast, march } = at;
  if (!keys.some((k) => input.names[k])) return {};
  const country = (p: number) => (p < 0 ? -1 : pr[p]);
  const extent: Record<string, [number, number]> = {};
  for (let k = 0; k < prov.length; k++) {
    const key = keys[country(prov[k])];
    if (!key || !input.names[key]) continue;
    const x = x0 + (k % w) / res;
    const e = (extent[key] ??= [x, x]);
    if (x < e[0]) e[0] = x;
    if (x > e[1]) e[1] = x;
  }
  // A country's name goes where there is most room both from its cities and
  // from its edges, so it reads inside the country, not across the coast —
  // and clear of every name already set. Widest countries choose first.
  const spots: Record<string, Spot> = {};
  const taken: { x: number; y: number; hw: number; hh: number }[] = [];
  const order = Object.keys(extent).sort(
    (a, b) => extent[b][1] - extent[b][0] - (extent[a][1] - extent[a][0]),
  );
  // Each country's roomiest points, best first — tried in order below.
  const room: Record<string, number[]> = {};
  for (let k = 0; k < prov.length; k += 5) {
    const key = keys[country(prov[k])];
    if (key && extent[key]) (room[key] ??= []).push(k);
  }
  const roomAt = new Float32Array(prov.length);
  for (const key in room) {
    for (const k of room[key])
      roomAt[k] = Math.min(near[k], coast[k] * 2.2, march[k] * 2.2);
    room[key].sort((a, b) => roomAt[b] - roomAt[a]);
  }
  for (const key of order) {
    // Largest type first; a name that fits nowhere whole steps down a size.
    let placed: { spot: Spot; hw: number; hh: number } | undefined;
    for (const scale of [1, 0.72, 0.5]) {
      const label = labelFor(
        input.names[key] ?? "",
        (extent[key][1] - extent[key][0]) * scale,
      );
      let fitted = false;
      for (const k of room[key] ?? []) {
        const x = x0 + (k % w) / res;
        const y = y0 + Math.floor(k / w) / res;
        const clash = taken.some(
          (t) =>
            Math.abs(t.x - x) < t.hw + label.hw + 12 &&
            Math.abs(t.y - y) < t.hh + label.hh + 8,
        );
        // Nor over a city: its name is set just under it.
        if (clash || near[k] / res < label.hh + 28) continue;
        // The whole baseline must lie in this country; a name spilling over a
        // border reads as the neighbour's.
        fitted = [-1, -0.5, 0.5, 1].every((f) => {
          const i = Math.round((x + f * label.hw - x0) * res);
          return i >= 0 && i < w && keys[country(prov[k - (k % w) + i])] === key;
        });
        const spot = { x, y, size: label.size, spacing: label.spacing };
        if (fitted) placed = { spot, hw: label.hw, hh: label.hh };
        if (fitted) break;
      }
      if (fitted) break;
    }
    if (!placed) continue;
    spots[key] = placed.spot;
    taken.push({ ...placed.spot, hw: placed.hw, hh: placed.hh });
  }

  return spots;
}

/**
 * Spaced capitals sized to the country: spread to about 60% of its width, but
 * never so loose a short name falls apart. Returns the label's half-extents.
 */
function labelFor(name: string, width: number) {
  const size = Math.max(13, Math.min(40, width / 14));
  const n = Math.max(1, name.length);
  const spacing = Math.max(
    size * 0.3,
    Math.min(size * 1.1, (width * 0.6 - n * size * 0.72) / n),
  );
  return { size, spacing, hw: (n * (size * 0.72 + spacing)) / 2, hh: size * 0.7 };
}
