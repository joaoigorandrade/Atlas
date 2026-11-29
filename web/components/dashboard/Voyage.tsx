"use client";

import type { ReactNode } from "react";
import { CompassRose } from "@/components/ui/Ornaments";
import { color } from "@/lib/theme";

/**
 * The dashboard's sheet, and a voyage passing behind what is printed on it: a
 * wind rose turning in the corner, an engraved sea drifting by along the foot,
 * and now and then a ship.
 *
 * Safari redraws an SVG's own transforms on every frame, so each moving piece
 * is a div holding a still SVG and only the div's `transform` animates — drawn
 * once, then moved by the compositor (keyframes `voyage*` in globals.css).
 * Each piece's un-animated pose is its resting one, which is all the
 * reduced-motion rule leaves on screen.
 */

const layer = { position: "absolute", pointerEvents: "none" } as const;

// The rose's rhumb lines: 32 winds, the eight principal ones struck harder.
const ROSE = 560;
const RHUMBS = Array.from({ length: 32 }, (_, i) => {
  const a = (i * Math.PI) / 16;
  const r = ROSE / 2;
  return {
    d: `M0 0L${(Math.cos(a) * r).toFixed(1)} ${(Math.sin(a) * r).toFixed(1)}`,
    main: i % 4 === 0,
  };
});

// One repeat of the sea. `voyageDrift` moves the strip by exactly one TILE,
// and every dash period below divides TILE, so the loop has no seam.
const TILE = 1200;
const SEA_H = 150;
const DASHES = ["30 10", "18 6", "44 16", "22 8", "36 12", "14 6"];
const ROWS = Array.from({ length: 9 }, (_, i) => 66 + i * 10);

const SMALL_ISLE = "M-17 -2C-9 -11 7 -12 17 -5S21 8 9 10S-13 6 -17 -2Z";
const ISLES = [
  {
    d: "M-52 -4C-38 -18 -12 -22 10 -14S44 -6 52 2S32 18 6 16S-40 12 -52 -4Z",
    x: 190,
    y: 104,
    peaks: [-20, -4],
  },
  { d: SMALL_ISLE, x: 470, y: 126, peaks: [] },
  {
    d: "M-84 -2C-64 -12 -32 -22 6 -16S66 -8 84 0S66 14 26 14S-34 12 -58 8S-88 4 -84 -2Z",
    x: 820,
    y: 100,
    peaks: [-34, -16, 10],
  },
  { d: SMALL_ISLE, x: 1075, y: 118, peaks: [] },
];

export function Voyage({ children }: { children: ReactNode }) {
  return (
    <div
      data-testid="screen-dashboard"
      className="at-paper"
      style={{
        position: "absolute",
        inset: 0,
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
        // Its own stacking context, so the voyage (z -1) lies on the paper and
        // under everything printed over it.
        isolation: "isolate",
      }}
    >
      <div aria-hidden style={{ ...layer, inset: 0, zIndex: -1 }}>
        <div
          style={{
            ...layer,
            top: -90,
            // On a phone the rose's heart slides to the edge, off the greeting.
            right: "clamp(-280px, 25vw - 400px, -210px)",
            width: ROSE,
            height: ROSE,
            opacity: 0.8,
            animation: "voyageTurn 480s linear infinite",
          }}
        >
          <svg
            width={ROSE}
            height={ROSE}
            viewBox={`${-ROSE / 2} ${-ROSE / 2} ${ROSE} ${ROSE}`}
            style={{ display: "block" }}
          >
            {RHUMBS.map((l, i) => (
              <path
                key={i}
                d={l.d}
                stroke={l.main ? color.hairlineStrong : color.hairline}
                strokeWidth={l.main ? 0.9 : 0.6}
              />
            ))}
            <circle r={ROSE / 2 - 20} fill="none" stroke={color.hairlineStrong} />
            <circle
              r={ROSE / 2 - 27}
              fill="none"
              stroke={color.hairline}
              strokeWidth={3}
              strokeDasharray="1 5"
            />
          </svg>
          <div
            style={{ ...layer, top: ROSE / 2 - 36, left: ROSE / 2 - 36, opacity: 0.5 }}
          >
            <CompassRose size={72} north={color.gilt} ink={color.inkGhost} />
          </div>
        </div>

        <div
          style={{
            ...layer,
            left: 0,
            bottom: 0,
            opacity: 0.85,
            animation: "voyageDrift 160s linear infinite",
          }}
        >
          <svg width={TILE * 3} height={SEA_H} style={{ display: "block" }}>
            {ROWS.map((y, i) => (
              <path
                key={y}
                d={`M0 ${y}H${TILE * 3}`}
                stroke={i < 2 ? color.hairline : color.hairlineStrong}
                strokeWidth={0.8}
                strokeDasharray={DASHES[i % DASHES.length]}
                strokeDashoffset={i * 7}
              />
            ))}
            {[0, TILE, TILE * 2].map((dx) =>
              ISLES.map((isle, i) => (
                <g key={`${dx}-${i}`} transform={`translate(${dx + isle.x} ${isle.y})`}>
                  {/* The engraver's water line off the coast, then the land. */}
                  <path
                    d={isle.d}
                    transform="scale(1.3)"
                    fill="none"
                    stroke={color.inkGhost}
                    strokeWidth={0.5}
                    strokeDasharray="3 3"
                  />
                  <path
                    d={isle.d}
                    fill={color.card}
                    stroke={color.inkFaint}
                    strokeWidth={0.8}
                  />
                  {isle.peaks.map((p) => (
                    <path
                      key={p}
                      d={`M${p} 2l6 -8l6 8`}
                      fill="none"
                      stroke={color.inkGhost}
                      strokeWidth={0.8}
                    />
                  ))}
                </g>
              )),
            )}
          </svg>
        </div>

        {/* Sails off the left edge, across, then waits out of sight. */}
        <div
          style={{
            ...layer,
            left: "12%",
            bottom: 74,
            animation: "voyageSail 90s 6s linear infinite backwards",
          }}
        >
          <div
            style={{
              transformOrigin: "50% 90%",
              opacity: 0.75,
              animation: "voyageBob 5s ease-in-out infinite alternate",
            }}
          >
            <Ship />
          </div>
        </div>
      </div>
      {children}
    </div>
  );
}

/** A two-masted ship in profile, bow to the right, its wake dashed behind. */
function Ship() {
  const sail = { fill: color.card, stroke: color.inkSoft, strokeWidth: 0.8 };
  return (
    <svg width={114} height={64} viewBox="-34 0 114 64" style={{ display: "block" }}>
      <path
        d="M-32 55H6"
        stroke={color.inkGhost}
        strokeWidth={0.8}
        strokeDasharray="4 4"
      />
      <path d="M40 44V5M57 44V13" stroke={color.inkSoft} strokeWidth={1} />
      <path d="M40 5L51 7.5L40 10Z" fill={color.gilt} />
      <path d="M57 15L75 43L59 42Z" {...sail} />
      <path d="M30 11Q40 14 50 11L49 24Q40 27 31 24Z" {...sail} />
      <path d="M28 27Q40 30 52 27L51 40Q40 43 29 40Z" {...sail} />
      <path d="M50 17Q57 19 64 17L63 28Q57 30 51 28Z" {...sail} />
      <path
        d="M8 44H72L63 54H16Z"
        fill={color.card}
        stroke={color.inkSoft}
        strokeWidth={1}
      />
      <path d="M13 48.5H67" stroke={color.inkGhost} strokeWidth={0.6} />
      <path d="M4 57h10M22 58h8M60 57h14" stroke={color.inkFaint} strokeWidth={0.7} />
    </svg>
  );
}
