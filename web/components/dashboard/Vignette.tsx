"use client";

// A map's little chart: an island of its own, its concepts the towns along one
// road. The coast is drawn from the map's name, so a map keeps its shape
// wherever it appears; the road is inked as far as the learner has come. A
// still SVG of flat strokes — the real terrain is a worker bake per map, too
// much for a shelf of them.

import { useMemo } from "react";
import { alpha, color } from "@/lib/theme";

const W = 320;
const H = 132;
/** Beyond this many towns they crowd the road; a map is one to four. */
const MOST = 8;

/** The colourist's box: one wash per island. */
const WASHES = [
  color.stateFrontier,
  color.stateGap,
  color.stateMastered,
  color.stateLearning,
  color.phaseConnect,
  color.stateShaky,
];

function rng(key: string) {
  let s = 7;
  for (const ch of key) s = (Math.imul(s, 31) + ch.charCodeAt(0)) | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type P = [number, number];
const f = (n: number) => n.toFixed(1);

/** A smooth curve through the points (Catmull-Rom, as beziers). */
function through(pts: P[], closed: boolean) {
  const n = pts.length;
  const at = (i: number) =>
    closed ? pts[(i + n) % n] : pts[Math.max(0, Math.min(n - 1, i))];
  let d = `M${f(pts[0][0])} ${f(pts[0][1])}`;
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const [a, b, c, e] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    d += `C${f(b[0] + (c[0] - a[0]) / 6)} ${f(b[1] + (c[1] - a[1]) / 6)} ${f(c[0] - (e[0] - b[0]) / 6)} ${f(c[1] - (e[1] - b[1]) / 6)} ${f(c[0])} ${f(c[1])}`;
  }
  return closed ? d + "Z" : d;
}

function draw(key: string, towns: number) {
  const r = rng(key);
  const wash = WASHES[Math.floor(r() * WASHES.length)];
  const waves = [2, 3, 5].map((k) => ({
    k,
    at: r() * 6.28,
    by: [0.09, 0.07, 0.05][k >> 1],
  }));
  const N = 34;
  const coast = Array.from({ length: N }, (_, i): P => {
    const a = (i / N) * Math.PI * 2;
    const out =
      1 + waves.reduce((s, w) => s + w.by * Math.sin(w.k * a + w.at), (r() - 0.5) * 0.09);
    return [W / 2 + Math.cos(a) * 102 * out, H / 2 + Math.sin(a) * 38 * out];
  });
  const bend = r() * 6.28;
  const spots = Array.from({ length: towns }, (_, i): P => {
    const t = towns === 1 ? 0.5 : i / (towns - 1);
    return [
      W / 2 + (t - 0.5) * 116,
      H / 2 + Math.sin(bend + t * 4.2) * 11 + (r() - 0.5) * 6,
    ];
  });
  // Hills stand off the road, on whichever side of it has room.
  const hills = [0.24, 0.56, 0.8].map((t): P => {
    const y = H / 2 + Math.sin(bend + t * 4.2) * 11;
    return [W / 2 + (t - 0.5) * 116 + (r() - 0.5) * 14, y > H / 2 ? y - 15 : y + 21];
  });
  return { wash, coast: through(coast, true), spots, hills };
}

export default function Vignette({
  subject,
  concepts,
  masteryPct,
  height,
  ground = color.card,
}: {
  subject: string;
  concepts: number;
  masteryPct: number;
  height: number | string;
  /** What it is drawn on, for the water lines' gaps. */
  ground?: string;
}) {
  const towns = Math.max(1, Math.min(MOST, concepts || 1));
  const { wash, coast, spots, hills } = useMemo(
    () => draw(subject, towns),
    [subject, towns],
  );
  const won = Math.round((masteryPct / 100) * towns);
  const clip = `isle-${useMemo(() => subject.replace(/\W+/g, "-"), [subject])}`;
  return (
    <svg
      aria-hidden
      viewBox={`26 8 ${W - 52} ${H - 16}`}
      width="100%"
      height={height}
      preserveAspectRatio="xMidYMid meet"
      style={{ display: "block", overflow: "visible" }}
    >
      <clipPath id={clip}>
        <path d={coast} />
      </clipPath>
      {/* Water lines: each a stroke of ink with the ground laid back over it. */}
      {[17, 11, 5.5].map((off, i) => (
        <g key={off} fill="none" strokeLinejoin="round">
          <path
            d={coast}
            stroke={`rgba(var(--ink),${[0.13, 0.2, 0.3][i]})`}
            strokeWidth={off * 2 + 0.7}
          />
          <path d={coast} stroke={ground} strokeWidth={off * 2 - 0.7} />
        </g>
      ))}
      <path d={coast} fill={ground} />
      <path d={coast} fill={alpha(wash, 13)} />
      {/* The wash pools along the inside of the border, as it was brushed on. */}
      <path
        d={coast}
        clipPath={`url(#${clip})`}
        fill="none"
        stroke={alpha(wash, 34)}
        strokeWidth={13}
      />
      <path d={coast} fill="none" stroke={color.inkSoft} strokeWidth={1} />
      {hills.map(([x, y], i) => (
        <g key={i} fill="none" stroke={color.inkFaint} strokeWidth={0.8}>
          <path d={`M${f(x - 7)} ${f(y)}l5 -7l5 7`} />
          <path d={`M${f(x)} ${f(y)}l4 -5l4 5`} />
        </g>
      ))}
      {/* The road: a track throughout, inked as far as the learner has come. */}
      {towns > 1 && (
        <path
          d={through(spots, false)}
          fill="none"
          stroke={color.inkMuted}
          strokeWidth={1}
          strokeDasharray="2.5 3.5"
        />
      )}
      {won > 1 && (
        <path
          d={through(spots.slice(0, won), false)}
          fill="none"
          stroke={color.ink}
          strokeWidth={1.4}
        />
      )}
      {spots.map(([x, y], i) => (
        <g key={i} transform={`translate(${f(x)} ${f(y)})`}>
          <circle
            r={i < won ? 4 : i === won ? 4.6 : 3}
            fill={i < won ? color.stateMastered : color.card}
            stroke={i === won ? color.gilt : i < won ? color.ink : color.inkMuted}
            strokeWidth={i === won ? 1.5 : 1}
          />
          {i === won && <circle r={1.7} fill={color.gilt} />}
        </g>
      ))}
    </svg>
  );
}
