// Writes the atlas's paper textures into public/. Run by hand after editing:
//
//   node scripts/textures.mjs
//
// The outputs are committed. They are static on purpose — Safari runs SVG
// filters and blend modes on the CPU every frame, so the grain, the marbling
// and the torn edge are pixels painted once here, never live effects.
// No dependencies: PNGs are encoded with node:zlib (deflate + crc32).

import fs from "node:fs";
import { crc32, deflateSync } from "node:zlib";

const OUT = new URL("../public/", import.meta.url);
fs.mkdirSync(OUT, { recursive: true });

// ---- PNG encoding ---------------------------------------------------------

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

/** `px` is RGBA (channels 4) or RGB (channels 3), row-major. */
function png(w, h, channels, px) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = channels === 4 ? 6 : 2;
  const stride = w * channels;
  const raw = Buffer.alloc((stride + 1) * h);
  for (let y = 0; y < h; y++) {
    // Filter 1 (Sub): neighbouring pixels are alike, so deltas compress.
    raw[y * (stride + 1)] = 1;
    for (let x = 0; x < stride; x++) {
      const v = px[y * stride + x];
      const left = x >= channels ? px[y * stride + x - channels] : 0;
      raw[y * (stride + 1) + 1 + x] = (v - left) & 255;
    }
  }
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

/** `px` is one palette index per pixel; unfiltered, since indices aren't tones. */
function pngIndexed(w, h, palette, px) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 3;
  const raw = Buffer.alloc((w + 1) * h);
  for (let y = 0; y < h; y++) raw.set(px.subarray(y * w, (y + 1) * w), y * (w + 1) + 1);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("PLTE", Buffer.from(palette.flat().map(Number))),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// ---- deterministic randomness & tileable noise ----------------------------

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Value noise on a lattice of `period` cells that wraps — so it tiles. */
function periodicNoise(period, seed) {
  const r = rng(seed);
  const lattice = Array.from({ length: period * period }, r);
  const at = (i, j) =>
    lattice[
      (((j % period) + period) % period) * period + (((i % period) + period) % period)
    ];
  const smooth = (t) => t * t * (3 - 2 * t);
  return (u, v) => {
    // u, v in [0, 1) across one tile.
    const x = u * period;
    const y = v * period;
    const i = Math.floor(x);
    const j = Math.floor(y);
    const fx = smooth(x - i);
    const fy = smooth(y - j);
    const a = at(i, j) + (at(i + 1, j) - at(i, j)) * fx;
    const b = at(i, j + 1) + (at(i + 1, j + 1) - at(i, j + 1)) * fx;
    return a + (b - a) * fy;
  };
}

/** Gradient (Perlin) noise on a wrapping lattice, about -0.7 to 0.7. Rounder
 *  than `periodicNoise`, whose lattice shows as boxes once it is contoured. */
function gradientNoise(period, seed) {
  const r = rng(seed);
  const turn = Array.from({ length: period * period }, () => r() * Math.PI * 2);
  const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
  return (u, v) => {
    const x = u * period;
    const y = v * period;
    const i = Math.floor(x);
    const j = Math.floor(y);
    const fx = x - i;
    const fy = y - j;
    const dot = (a, b) => {
      const t = turn[((j + b) % period) * period + ((i + a) % period)];
      return Math.cos(t) * (fx - a) + Math.sin(t) * (fy - b);
    };
    const top = dot(0, 0) + (dot(1, 0) - dot(0, 0)) * fade(fx);
    const low = dot(0, 1) + (dot(1, 1) - dot(0, 1)) * fade(fx);
    return top + (low - top) * fade(fy);
  };
}

// ---- paper grain: iron-gall specks, fibres and mottling over transparency --

// `ink` is the speck colour; the dark sheet takes bone specks at `weight`.
function paperGrain(INK = [43, 33, 24], weight = 1) {
  // Drawn at 512 and shown at 256: a 128px tile read as wallpaper, its one dark
  // fleck repeating every inch, and was soft on a retina screen.
  const N = 512;
  const px = new Uint8Array(N * N * 4);
  const alpha = new Float32Array(N * N);
  const mottle = [periodicNoise(5, 11), periodicNoise(48, 12)];
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const m = 0.4 * mottle[0](x / N, y / N) + 0.6 * mottle[1](x / N, y / N);
      alpha[y * N + x] = Math.max(0, m - 0.5) * 14;
    }
  const r = rng(7);
  const put = (x, y, a) => {
    const i = (((y % N) + N) % N) * N + (((x % N) + N) % N);
    alpha[i] = Math.min(255, alpha[i] + a);
  };
  // Specks: most faint, a few dark — ink flecks caught in the rag.
  for (let k = 0; k < 900; k++) {
    const x = Math.floor(r() * N);
    const y = Math.floor(r() * N);
    const a = r() < 0.02 ? 26 + r() * 20 : 6 + r() * 12;
    put(x, y, a);
    if (r() < 0.3) put(x + 1, y, a * 0.5);
  }
  // Fibres: short, faint, slightly curved strokes.
  for (let k = 0; k < 170; k++) {
    let x = r() * N;
    let y = r() * N;
    let dir = r() * Math.PI * 2;
    const len = 10 + r() * 30;
    for (let s = 0; s < len; s++) {
      put(Math.round(x), Math.round(y), 9);
      dir += (r() - 0.5) * 0.5;
      x += Math.cos(dir);
      y += Math.sin(dir);
    }
  }
  for (let i = 0; i < N * N; i++) {
    px.set(INK, i * 4);
    // Quantise: fewer distinct alphas, smaller file, no visible difference.
    px[i * 4 + 3] = Math.round(Math.min(255, alpha[i] * weight) / 3) * 3;
  }
  return png(N, N, 4, px);
}

// ---- marbled endpaper: ink drawn out on water, seamless ---------------------
//
// The paper a binder would paste inside the cover of an atlas. Ink floated on
// a still bath and pulled once by a stylus settles into long nested bands, the
// way soundings nest round a coast. So: a slow field, folded through itself
// twice, cut into many thin levels; each level takes an ink and a few carry a
// thread of bone. Two close greens, an ink, a breath of oxblood: a page this
// large only stays quiet if its inks do. Every lattice wraps, so no seam.

function endpaper() {
  const N = 1280; // shown at 900: crisp on a retina screen, and rarely repeats
  const INKS = [
    [22, 33, 32], // the bath
    [27, 42, 41],
    [35, 54, 51], // deep verdigris
    [41, 63, 58], // verdigris
  ];
  const OXBLOOD = [78, 42, 35];
  const BONE = [168, 152, 118];
  const noise = [2, 5, 3, 4, 9].map((p, i) => gradientNoise(p, 71 + i));
  const field = (u, v) => {
    const wrap = (t) => t - Math.floor(t);
    const u1 = wrap(u + 0.22 * noise[0](u, v));
    const v1 = wrap(v + 0.07 * noise[1](u, v));
    // Mostly a slope down the page, so the bands run on across it for ever and
    // only here and there close into an eddy.
    return (
      v + 0.26 * noise[2](u1, v1) + 0.085 * noise[3](v1, u1) + 0.018 * noise[4](u1, v1)
    );
  };
  const LEVELS = 96; // round the tile: the last meets the first
  const r = rng(23);
  // What each level is: its ink, and whether bone or oxblood runs in it.
  const level = Array.from({ length: LEVELS }, (_, k) => ({
    ink: INKS[Math.floor(r() * INKS.length)],
    thread: k % 3 === 0 ? BONE : k % 13 === 2 ? OXBLOOD : null,
    // Ink pools: no two threads the same weight.
    width: 0.7 + r() * 0.9,
    strength: 0.35 + r() * 0.5,
  }));
  const f = new Float32Array(N * N);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) f[y * N + x] = field(x / N, y / N) * LEVELS;
  const at = (k) => level[((k % LEVELS) + LEVELS) % LEVELS];
  // The slope drops a whole turn at the tile's edge; read steps across it.
  const near = (d) => d - LEVELS * Math.round(d / LEVELS);
  const step = (t) => Math.max(0, Math.min(1, t));
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  const px = new Uint8Array(N * N);
  const palette = new Map();
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const v = f[y * N + x];
      const gx = near(f[y * N + ((x + 1) % N)] - f[y * N + ((x + N - 1) % N)]);
      const gy = near(f[((y + 1) % N) * N + x] - f[((y + N - 1) % N) * N + x]);
      // Levels per pixel: distances below are measured in real pixels, so a
      // thread keeps its weight where the bands crowd and where they open.
      const g = Math.max(0.004, Math.hypot(gx, gy) / 2);
      const k = Math.floor(v);
      const px0 = (v - k) / g; // from this level's shore
      const { ink, thread, width, strength } = at(k);
      const below = at(k - 1).ink;
      let c = mix(below, ink, step(px0 / 1.4));
      if (thread) {
        const wide = thread === OXBLOOD ? width * 5 : width;
        // Threads thin out and vanish where the bands crowd together.
        c = mix(
          c,
          thread,
          step(wide + 0.5 - Math.abs(px0 - wide)) * strength * step(1.5 - g * 7),
        );
      }
      const q = c.map((n) => Math.round(n / 7) * 7);
      const key = q.join();
      if (!palette.has(key)) palette.set(key, palette.size);
      px[y * N + x] = Math.min(255, palette.get(key));
    }
  return pngIndexed(
    N,
    N,
    [...palette.keys()].slice(0, 256).map((k) => k.split(",")),
    px,
  );
}

// ---- deckle: the torn edge of hand-made paper, as a tiling SVG strip -------

function deckle(fill = "#f6efdf") {
  const r = rng(31);
  const W = 120;
  const pts = [];
  for (let x = 0; x <= W; x += 2) pts.push(`${x} ${(1 + r() * 4.5).toFixed(1)}`);
  // Start and end at the same height so the strip tiles without a step.
  pts[pts.length - 1] = `${W} ${pts[0].split(" ")[1]}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} 8" width="${W}" height="8" preserveAspectRatio="none"><path fill="${fill}" d="M0 8L${pts.join("L")}L${W} 8Z"/></svg>\n`;
}

fs.writeFileSync(new URL("paper-grain.png", OUT), paperGrain());
fs.writeFileSync(new URL("endpaper.png", OUT), endpaper());
fs.writeFileSync(new URL("deckle.svg", OUT), deckle());
// The lamplit sheet (lib/theme.ts dark `ink` and `card`); same seeds, same shapes.
fs.writeFileSync(new URL("paper-grain-dark.png", OUT), paperGrain([241, 237, 227], 0.55));
fs.writeFileSync(new URL("deckle-dark.svg", OUT), deckle("#1e1b16"));
for (const f of [
  "paper-grain.png",
  "endpaper.png",
  "deckle.svg",
  "paper-grain-dark.png",
  "deckle-dark.svg",
])
  console.log(f, fs.statSync(new URL(f, OUT)).size, "bytes");
