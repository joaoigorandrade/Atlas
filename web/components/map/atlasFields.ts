// The numeric fields under the atlas: seeded value noise for the coast and the
// borders, and a sub-cell distance to the coast for the washes and water lines.

export const seedOf = (ids: string[]) => {
  let h = 2166136261;
  for (const c of ids.join("|")) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
};

const hash2 = (x: number, y: number, s: number) => {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

const smooth = (t: number) => t * t * (3 - 2 * t);

function valueNoise(x: number, y: number, s: number) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const u = smooth(x - xi);
  const v = smooth(y - yi);
  const a = hash2(xi, yi, s);
  const b = hash2(xi + 1, yi, s);
  const c = hash2(xi, yi + 1, s);
  const d = hash2(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

/** Four octaves of value noise, roughly in [-0.5, 0.5]. */
export function fbm(x: number, y: number, s: number) {
  let sum = 0;
  let amp = 0.5;
  for (let o = 0; o < 4; o++, amp /= 2, x *= 2.03, y *= 2.03) {
    sum += amp * (valueNoise(x, y, s + o) - 0.5);
  }
  return sum * 1.9;
}

/**
 * Exact squared distance along one line (Felzenszwalb & Huttenlocher): the lower
 * envelope of the parabolas rooted at `f`, written back over it.
 */
function envelope(f: Float32Array, n: number, d: Float32Array, v: Int32Array) {
  const z = new Float32Array(n + 1);
  let k = 0;
  v[0] = 0;
  z[0] = -Infinity;
  z[1] = Infinity;
  for (let q = 1; q < n; q++) {
    let s = 0;
    do {
      const r = v[k];
      s = (f[q] + q * q - (f[r] + r * r)) / (2 * q - 2 * r);
    } while (s <= z[k] && --k > -1);
    k++;
    v[k] = q;
    z[k] = s;
    z[k + 1] = Infinity;
  }
  for (let q = 0, j = 0; q < n; q++) {
    while (z[j + 1] < q) j++;
    d[q] = (q - v[j]) ** 2 + f[v[j]];
  }
}

/**
 * Distance in cells from every cell to where `field` crosses `level`, negative
 * below it. Seeded with the sub-cell distance to the crossing itself, so the
 * contours of the result are offset curves of the coast and not staircases.
 */
export function distanceFrom(field: Float32Array, level: number, w: number, h: number) {
  const FAR = 1e8;
  const g = new Float32Array(w * h).fill(FAR);
  for (let j = 1; j < h - 1; j++)
    for (let i = 1; i < w - 1; i++) {
      const k = j * w + i;
      const v = field[k] - level;
      const cross = (n: number) => v < 0 !== field[n] - level < 0;
      if (!cross(k - 1) && !cross(k + 1) && !cross(k - w) && !cross(k + w)) continue;
      const slope = Math.hypot(field[k + 1] - field[k - 1], field[k + w] - field[k - w]);
      g[k] = Math.min(1, Math.abs(v) / (slope / 2 || 1)) ** 2;
    }
  const n = Math.max(w, h);
  const line = new Float32Array(n);
  const d = new Float32Array(n);
  const v = new Int32Array(n);
  for (let i = 0; i < w; i++) {
    for (let j = 0; j < h; j++) line[j] = g[j * w + i];
    envelope(line, h, d, v);
    for (let j = 0; j < h; j++) g[j * w + i] = d[j];
  }
  for (let j = 0; j < h; j++) {
    line.set(g.subarray(j * w, j * w + w));
    envelope(line, w, d, v);
    for (let i = 0; i < w; i++) {
      const k = j * w + i;
      g[k] = Math.sqrt(d[i]) * (field[k] < level ? -1 : 1);
    }
  }
  return g;
}
