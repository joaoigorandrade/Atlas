"use client";

// The ground the map is drawn on, as SVG layers inside the canvas's transformed
// layer — so all of it pans and zooms with the concepts on it.
//
// - `Terrain`: the graticule.
// - `Land`: the concepts as a hand-coloured war map — each one a territory,
//   washed in as the learner wins it (`atlasTerrain.ts`). The colour is a soft
//   bitmap; the coast, the borders and the water lining are vector paths over
//   it, so every line is drawn at the screen's own resolution. Stage names are
//   set at sea, north of the coast the bake found there.
// - `Fog`: a paper veil over whatever hasn't been reached. Holes open around
//   every lit concept, and — transiently — around whatever the learner is
//   looking at: the hovered chain, the locked path, the search matches.

import { useEffect, useRef, useState, type ReactNode } from "react";
import { color, font, map, motion, raw } from "@/lib/theme";
import { useScheme } from "@/components/atlas/useScheme";
import { useT } from "@/lib/i18n";
import type { AtlasInput } from "@/components/map/atlasTerrain";
import type { AtlasBake, AtlasJob } from "@/components/map/atlas.worker";
import { type Bounds, type Pt } from "@/components/map/mapGeometry";
import type { Territory } from "@/components/map/useMapPointer";

const STRINGS = {
  en: { stage: (n: string) => `Stage ${n}` },
  "pt-BR": { stage: (n: string) => `Etapa ${n}` },
} as const;

/** How far past the outermost concepts the ground and the fog extend. */
const MARGIN = 2400;
/** Cells per map unit the ground is surveyed at. The wash is soft and the lines
 *  are traced between cells, so half is plenty. */
const LAND_RES = 0.5;

const region = (b: Bounds, m: number) => ({
  x: b.minX - m,
  y: b.minY - m,
  width: b.maxX - b.minX + m * 2,
  height: b.maxY - b.minY + m * 2,
});

type Box = ReturnType<typeof region>;

/**
 * SVG drawn once into a bitmap, redrawn only when its markup changes. Safari
 * runs SVG filters and masks on the CPU and re-runs them on every pan and zoom
 * frame over the whole map; a bitmap is only moved. `res` is bitmap pixels per
 * map unit — the land and the fog are soft, so less than 1 costs nothing.
 */
function Baked({
  box,
  res,
  frozen,
  children,
}: {
  box: Box;
  res: number;
  /** Mid-drag: hold the last bitmap and bake once on release, not per frame. */
  frozen: boolean;
  children: ReactNode;
}) {
  const src = useRef<SVGSVGElement>(null);
  const out = useRef<HTMLCanvasElement>(null);
  const drawn = useRef("");
  const w = Math.round(box.width * res);
  const h = Math.round(box.height * res);
  useEffect(() => {
    if (frozen) return;
    const vb = `${box.x} ${box.y} ${box.width} ${box.height}`;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${vb}">${src.current?.innerHTML ?? ""}</svg>`;
    if (svg === drawn.current) return;
    drawn.current = svg;
    const img = new Image();
    img.onload = () => {
      const ctx = out.current?.getContext("2d");
      if (!ctx || drawn.current !== svg) return;
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
    };
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  });
  return (
    <>
      <svg ref={src} style={{ display: "none" }}>
        {children}
      </svg>
      <canvas
        ref={out}
        width={w}
        height={h}
        style={{
          position: "absolute",
          left: box.x,
          top: box.y,
          width: box.width,
          height: box.height,
          // Ground ahead is paler, not gone: its coast is still worth reading.
          opacity: 0.62,
          pointerEvents: "none",
        }}
      />
    </>
  );
}

/** The graticule — plain strokes, drawn live. */
export function Terrain({ bounds }: { bounds: Bounds }) {
  return (
    <>
      <defs>
        <pattern
          id="atlas-graticule"
          patternUnits="userSpaceOnUse"
          width={130}
          height={130}
        >
          <path d="M130 0H0V130" fill="none" stroke={map.graticule} strokeWidth={1} />
          <circle cx={65} cy={65} r={0.9} fill={map.graticule} />
        </pattern>
      </defs>

      <rect {...region(bounds, MARGIN)} fill="url(#atlas-graticule)" />
    </>
  );
}

/** An SVG laid in map units over the canvas's own origin. */
const sheet = {
  position: "absolute",
  left: 0,
  top: 0,
  overflow: "visible",
  pointerEvents: "none",
} as const;

/**
 * The concepts' territories as a generated atlas, baked in a worker —
 * repainted only when its inputs change and never mid-drag, the same bargain as
 * `Baked`, without an SVG filter. A continent's country names are set where the
 * bake found open country for them; `territory` is kept pointed at the last
 * bake, so a click resolves to the territory drawn.
 */
export function Land({
  frozen,
  bounds,
  territory,
  stageLabels,
  ...input
}: AtlasInput & {
  bounds: Bounds;
  frozen: boolean;
  territory: React.RefObject<Territory | null>;
  /** What the stages at `input.stages` are called ("I", "II"). */
  stageLabels?: string[];
}) {
  const { names } = input;
  const r = region(bounds, 600);
  const out = useRef<HTMLCanvasElement>(null);
  const worker = useRef<Worker>(null);
  const sent = useRef("");
  const [drawn, setDrawn] = useState<AtlasBake | null>(null);
  const w = Math.round(r.width * LAND_RES);
  const h = Math.round(r.height * LAND_RES);
  const scheme = useScheme();
  useEffect(
    () => () => {
      worker.current?.terminate();
      worker.current = null;
      sent.current = ""; // a remount (StrictMode) must bake again
    },
    [],
  );
  useEffect(() => {
    if (frozen) return;
    const key = JSON.stringify([
      r,
      input.positions,
      input.display,
      input.edges,
      input.region,
      input.stages,
      names,
      scheme,
    ]);
    if (key === sent.current) return;
    sent.current = key;
    worker.current ??= new Worker(new URL("./atlas.worker.ts", import.meta.url));
    worker.current.onmessage = ({ data }: MessageEvent<AtlasBake>) => {
      const ctx = out.current?.getContext("2d");
      if (!ctx || data.key !== sent.current) return; // a newer bake is on its way
      ctx.putImageData(data.img, 0, 0);
      setDrawn(data);
      const { prov, lit } = data;
      territory.current = (p) => {
        const i = Math.floor((p.x - r.x) * LAND_RES);
        const j = Math.floor((p.y - r.y) * LAND_RES);
        return i < 0 || j < 0 || i >= w || j >= h ? undefined : lit[prov[j * w + i]];
      };
    };
    const frame = { x0: r.x, y0: r.y, w, h, res: LAND_RES };
    worker.current.postMessage({ key, input, frame, scheme } satisfies AtlasJob);
  });
  const lines = drawn?.lines;
  return (
    <div
      style={{
        opacity: drawn ? 1 : 0,
        transition: `opacity ${motion.duration.slow}ms ${motion.ease.standard}`,
      }}
    >
      {lines && (
        <svg style={sheet} width={1} height={1} aria-hidden>
          <path d={lines.coast} fill={map.land} />
        </svg>
      )}
      <canvas
        ref={out}
        width={w}
        height={h}
        style={{
          position: "absolute",
          // A cell's value is at its corner; a pixel's colour is at its middle.
          left: r.x - 0.5 / LAND_RES,
          top: r.y - 0.5 / LAND_RES,
          width: r.width,
          height: r.height,
          pointerEvents: "none",
        }}
      />
      {lines && (
        <svg style={sheet} width={1} height={1} fill="none" aria-hidden>
          {lines.water.map((d, n) => (
            <path
              key={n}
              d={d}
              stroke={map.water}
              strokeWidth={1.1 - n * 0.08}
              strokeOpacity={0.52 * 0.68 ** n}
            />
          ))}
          <path d={drawn.hachure} stroke={map.hachure} strokeWidth={0.8} />
          <path d={lines.borders} stroke={map.border} strokeWidth={1} />
          <path
            d={lines.marches}
            stroke={map.march}
            strokeWidth={1.3}
            strokeDasharray="9 3 1.5 3"
          />
          <path
            d={lines.coast}
            stroke={map.coast}
            strokeWidth={1.9}
            strokeLinejoin="round"
          />
        </svg>
      )}
      {Object.entries(drawn?.spots ?? {}).map(([k, p]) => (
        // Set like a country on an engraved atlas (laid out by `labelFor`).
        <div
          key={k}
          style={{
            position: "absolute",
            left: p.x,
            top: p.y,
            transform: "translate(-50%, -50%)",
            whiteSpace: "nowrap",
            pointerEvents: "none",
            fontFamily: font.serif,
            fontSize: p.size,
            fontWeight: 600,
            letterSpacing: p.spacing,
            textTransform: "uppercase",
            color: map.countryInk,
          }}
        >
          {names[k]}
        </div>
      ))}
      {drawn && stageLabels && input.stages && (
        <StageLabels xs={input.stages} labels={stageLabels} tops={drawn.tops} />
      )}
    </div>
  );
}

/** A paper veil over what hasn't been reached, baked (see `Baked`). */
export function Fog({
  ids,
  positions,
  clear,
  bounds,
  frozen,
}: {
  ids: string[];
  positions: Record<string, Pt>;
  /** Which concepts the fog opens around. */
  clear: (id: string) => boolean;
  bounds: Bounds;
  frozen: boolean;
}) {
  const whole = region(bounds, MARGIN);
  const fog = raw(useScheme()).fog; // baked: a `var()` won't resolve in the bitmap
  return (
    <Baked box={whole} res={0.25} frozen={frozen}>
      <defs>
        <radialGradient id="atlas-fog-hole">
          <stop offset="0.45" stopColor="black" />
          <stop offset="1" stopColor="black" stopOpacity={0} />
        </radialGradient>
        <mask id="atlas-fog" maskUnits="userSpaceOnUse" {...whole}>
          <rect {...whole} fill="white" />
          {ids.map((id) => {
            const p = positions[id];
            if (!p || !clear(id)) return null;
            return (
              <circle key={id} cx={p.x} cy={p.y} r={220} fill="url(#atlas-fog-hole)" />
            );
          })}
        </mask>
      </defs>
      <rect {...whole} fill={fog} mask="url(#atlas-fog)" />
    </Baked>
  );
}

/** Each stage's name, at sea off the northern coast, clear of the first water
 *  lines and of every city. */
function StageLabels({
  xs,
  labels,
  tops,
}: {
  xs: number[];
  labels: string[];
  tops: number[];
}) {
  const t = useT(STRINGS);
  return xs.map((x, i) => (
    <div
      key={i}
      style={{
        position: "absolute",
        left: x,
        top: tops[i] - 30,
        transform: "translate(-50%, -100%) scale(var(--k, 1))",
        transformOrigin: "50% 100%",
        whiteSpace: "nowrap",
        pointerEvents: "none",
        fontFamily: font.caps,
        fontSize: 13,
        letterSpacing: "0.2em",
        // The tracking hangs off the last letter; pull it back to true centre.
        marginLeft: "0.1em",
        color: color.inkFaint,
        textShadow: `0 0 3px ${color.paper}, 0 0 8px ${color.paper}`,
      }}
    >
      {t.stage(labels[i])}
    </div>
  ));
}
