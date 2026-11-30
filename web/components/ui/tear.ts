// A torn edge of its own for each scrap (`.at-scrap`'s `--tear`), so a board
// of them is not one paper cut four ways. Seeded by a key: the same card
// tears the same way on every render. Each edge is ragged or nearly clean at
// random, and one corner may be ripped off.

const rng = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

export function tearOf(key: string): string {
  let h = 0;
  for (const ch of key) h = (h * 31 + ch.charCodeAt(0)) | 0;
  const r = rng(h);
  const corner = Math.floor(r() * 6); // 0–3 rips that corner; 4–5 none
  const cut = 12 + r() * 16;
  const pts: string[] = [];
  const edge = (
    side: number,
    n: number,
    max: number,
    at: (t: number, d: string) => string,
  ) => {
    const rough = r() < 0.65 ? max * (0.5 + r() * 0.5) : 1.5;
    // A slope and a slow wave under the jitter: the rip ran at its own angle.
    const slope = (r() - 0.5) * max * 1.4;
    const phase = r() * 6.28;
    for (let i = 0; i < n; i++) {
      const f = i / n;
      let d =
        r() * rough +
        Math.max(0, slope > 0 ? slope * f : -slope * (1 - f)) +
        (Math.sin(phase + f * 6) + 1) * max * 0.25;
      if (side === corner && i < 2) d += cut / (i + 1);
      pts.push(at(Math.round(((i + r() * 0.6) / n) * 1000) / 10, d.toFixed(1)));
    }
  };
  // Top stays shallow: the pin sits on it.
  edge(0, 18, 5, (t, d) => `${t}% ${d}px`);
  edge(1, 14, 12, (t, d) => `calc(100% - ${d}px) ${t}%`);
  edge(2, 18, 9, (t, d) => `${100 - t}% calc(100% - ${d}px)`);
  edge(3, 14, 9, (t, d) => `${d}px ${100 - t}%`);
  return `polygon(${pts.join(", ")})`;
}
