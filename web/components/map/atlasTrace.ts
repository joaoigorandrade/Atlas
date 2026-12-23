// The engraver's half of the atlas: lines traced out of the fields as smooth
// vector paths, so the coast is a drawn line at any zoom and any pixel density.
// (It used to be painted into a half-resolution bitmap and scaled up, which is
// what made every coast a staircase.) Pure number work, run in the worker.

/** A traced line in grid cells: x0, y0, x1, y1, … */
export interface Line {
  pts: number[];
  closed: boolean;
}

/** Where a grid sits on the map: cell (0,0) at (x0, y0), `res` cells a unit. */
export interface Frame {
  x0: number;
  y0: number;
  w: number;
  h: number;
  res: number;
}

/**
 * Marching squares, each crossing placed by linear interpolation. Segments are
 * oriented (higher ground on one side), so every crossing has one way out and
 * the loops are followed in a single pass.
 */
export function contours(f: Float32Array, w: number, h: number, level: number): Line[] {
  // An edge is named by its first corner: 2k runs right of it, 2k+1 runs down.
  const next = new Map<number, number>();
  const into = new Set<number>();
  const link = (a: number, b: number) => (next.set(a, b), into.add(b));
  for (let j = 0; j < h - 1; j++) {
    // The right-hand corners of one cell are the left-hand ones of the next.
    let left = (f[j * w] >= level ? 1 : 0) | (f[j * w + w] >= level ? 8 : 0);
    for (let i = 0; i < w - 1; i++) {
      const k = j * w + i;
      const right = (f[k + 1] >= level ? 2 : 0) | (f[k + w + 1] >= level ? 4 : 0);
      const code = left | right;
      left = ((right & 2) >> 1) | ((right & 4) << 1);
      if (code === 0 || code === 15) continue;
      const [N, E, S, W] = [2 * k, 2 * k + 3, 2 * (k + w), 2 * k + 1];
      const high = f[k] + f[k + 1] + f[k + w] + f[k + w + 1] >= level * 4;
      if (code === 1) link(N, W);
      else if (code === 2) link(E, N);
      else if (code === 3) link(E, W);
      else if (code === 4) link(S, E);
      else if (code === 6) link(S, N);
      else if (code === 7) link(S, W);
      else if (code === 8) link(W, S);
      else if (code === 9) link(N, S);
      else if (code === 11) link(E, S);
      else if (code === 12) link(W, E);
      else if (code === 13) link(N, E);
      else if (code === 14) link(W, N);
      // The two saddles, settled by the middle of the cell.
      else if (code === 5) (link(N, high ? E : W), link(S, high ? W : E));
      else (link(E, high ? S : N), link(W, high ? N : S));
    }
  }
  const push = (pts: number[], e: number) => {
    const k = e >> 1;
    const n = e & 1 ? k + w : k + 1;
    const t = (level - f[k]) / (f[n] - f[k] || 1);
    pts.push((k % w) + (e & 1 ? 0 : t), Math.floor(k / w) + (e & 1 ? t : 0));
  };
  const out: Line[] = [];
  const walk = (start: number) => {
    const pts: number[] = [];
    let e: number | undefined = start;
    while (e !== undefined) {
      push(pts, e);
      const to: number | undefined = next.get(e);
      next.delete(e);
      if (to === start) return out.push({ pts, closed: true });
      e = to;
    }
    return out.push({ pts, closed: false });
  };
  for (const e of [...next.keys()]) if (next.has(e) && !into.has(e)) walk(e);
  for (const e of [...next.keys()]) if (next.has(e)) walk(e);
  return out;
}

/** Loose segments joined end to end; a line stops wherever three meet. */
export function chain(
  segments: [number, number][],
  at: (id: number) => [number, number],
) {
  const near = new Map<number, number[]>();
  const add = (a: number, b: number) => {
    const l = near.get(a);
    if (l) l.push(b);
    else near.set(a, [b]);
  };
  for (const [a, b] of segments) (add(a, b), add(b, a));
  const out: Line[] = [];
  const cut = (a: number, b: number) => {
    const l = near.get(a)!;
    l.splice(l.indexOf(b), 1);
  };
  const degree = new Map([...near].map(([k, l]) => [k, l.length]));
  const walk = (from: number) => {
    const pts = [...at(from)];
    let a = from;
    for (;;) {
      const b = near.get(a)![0];
      if (b === undefined) break;
      cut(a, b);
      cut(b, a);
      if (b === from) return out.push({ pts, closed: true });
      pts.push(...at(b));
      a = b;
      if (degree.get(b) !== 2) break;
    }
    return out.push({ pts, closed: false });
  };
  for (const [k, n] of degree) if (n !== 2) while (near.get(k)!.length) walk(k);
  for (const k of near.keys()) if (near.get(k)!.length) walk(k);
  return out;
}

/** Relax a line toward its own neighbours: takes the grid's tremor out of it. */
function relax({ pts, closed }: Line, passes: number): number[] {
  const n = pts.length / 2;
  let a = pts;
  for (let p = 0; p < passes && n > 2; p++) {
    const b = a.slice();
    for (let i = closed ? 0 : 1; i < (closed ? n : n - 1); i++) {
      const l = ((i - 1 + n) % n) * 2;
      const r = ((i + 1) % n) * 2;
      b[i * 2] = a[i * 2] / 2 + (a[l] + a[r]) / 4;
      b[i * 2 + 1] = a[i * 2 + 1] / 2 + (a[l + 1] + a[r + 1]) / 4;
    }
    a = b;
  }
  return a;
}

/** Drop the points a straight stretch doesn't need, keeping the shape to `tol`. */
function thin(pts: number[], tol: number): number[] {
  const n = pts.length / 2;
  const keep = new Uint8Array(n);
  keep[0] = keep[n - 1] = 1;
  const stack: [number, number][] = [[0, n - 1]];
  while (stack.length) {
    const [a, b] = stack.pop()!;
    const dx = pts[b * 2] - pts[a * 2];
    const dy = pts[b * 2 + 1] - pts[a * 2 + 1];
    const len = Math.hypot(dx, dy);
    let far = 0;
    let at = -1;
    for (let i = a + 1; i < b; i++) {
      const px = pts[i * 2] - pts[a * 2];
      const py = pts[i * 2 + 1] - pts[a * 2 + 1];
      const d = len ? Math.abs(px * dy - py * dx) / len : Math.hypot(px, py);
      if (d > far) [far, at] = [d, i];
    }
    if (far > tol) ((keep[at] = 1), stack.push([a, at], [at, b]));
  }
  const out: number[] = [];
  for (let i = 0; i < n; i++) if (keep[i]) out.push(pts[i * 2], pts[i * 2 + 1]);
  return out;
}

/**
 * The lines as one SVG path in map units: a quadratic through the midpoints, so
 * every joint is smooth. `least` drops specks shorter than that many points.
 */
export function toPath(lines: Line[], fr: Frame, passes = 2, tol = 0.12, least = 4) {
  let d = "";
  const c = (v: number) => (Math.round(v * 10) / 10).toString();
  for (const line of lines) {
    if (line.pts.length / 2 < least) continue;
    const soft = relax(line, passes);
    // A loop is thinned as an open line from its first point back to it.
    const p = thin(line.closed ? [...soft, soft[0], soft[1]] : soft, tol);
    const X = (i: number) => fr.x0 + p[i * 2] / fr.res;
    const Y = (i: number) => fr.y0 + p[i * 2 + 1] / fr.res;
    const n = p.length / 2 - (line.closed ? 1 : 0);
    if (n < 2) continue;
    const mid = (i: number, j: number) =>
      `${c((X(i) + X(j)) / 2)} ${c((Y(i) + Y(j)) / 2)}`;
    if (line.closed) {
      d += `M${mid(n - 1, 0)}`;
      for (let i = 0; i < n; i++) d += `Q${c(X(i))} ${c(Y(i))} ${mid(i, (i + 1) % n)}`;
      d += "Z";
    } else {
      d += `M${c(X(0))} ${c(Y(0))}`;
      for (let i = 1; i < n - 1; i++) d += `Q${c(X(i))} ${c(Y(i))} ${mid(i, i + 1)}`;
      d += `L${c(X(n - 1))} ${c(Y(n - 1))}`;
    }
  }
  return d;
}

/**
 * Hachures: short parallel strokes along a diagonal wherever `inside` says so,
 * as one path. Spacing and stroke are in cells.
 */
export function hatch(fr: Frame, spacing: number, inside: (k: number) => boolean) {
  const { w, h } = fr;
  const c = (v: number) => (Math.round(v * 10) / 10).toString();
  let d = "";
  for (let s = spacing; s < w + h; s += spacing) {
    let from = -1;
    for (let i = Math.max(0, s - h + 1); i <= Math.min(s, w); i++) {
      const on = i < w && i < s && inside((s - i) * w + i);
      if (on && from < 0) from = i;
      else if (!on && from >= 0) {
        if (i - from > 2)
          d += `M${c(fr.x0 + from / fr.res)} ${c(fr.y0 + (s - from) / fr.res)}l${c((i - 1 - from) / fr.res)} ${c(-(i - 1 - from) / fr.res)}`;
        from = -1;
      }
    }
  }
  return d;
}
