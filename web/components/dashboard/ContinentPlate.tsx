"use client";

// One continent on the dashboard, drawn as a scrap torn from its own chart and
// pinned to the page — the frontier scrap's grammar (`HeroCard`, `.at-scrap*`).
// The top of the scrap is the continent itself, the same `Land` bake the
// continent screen paints, inked in left to right; under it the name, and a
// legend of its maps with how much of each is mastered. Neighbouring scraps
// lean differently and wear different pins, so a row of them reads as a
// pinboard, not a grid of clones.

import { useMemo, useRef, type CSSProperties, type ReactNode } from "react";
import { pressable } from "@/components/ui/Button";
import { Land } from "@/components/map/MapTerrain";
import { continentAtlas } from "@/components/map/continentLayout";
import { mapBounds } from "@/components/map/mapGeometry";
import { useBox, type Territory } from "@/components/map/useMapPointer";
import type { ContinentView } from "@/components/atlas/useContinents";
import { clampLines } from "@/components/dashboard/MapCard";
import { tearOf } from "@/components/ui/tear";
import { color, font, kicker, small } from "@/lib/theme";

/** Map units of margin round the outermost concepts (as ContinentScreen). */
const PAD = 200;
/** Below this width the scrap is the phone's: a lower chart, fewer rows. */
const NARROW = 340;

const PINS = [color.gilt, color.stateFrontier, color.stateMastered, color.accent];

/** A lean for the i-th scrap, steady across renders: ±0.4–0.8°, alternating,
 *  on top of the scrap's own -1.6° — the first leans back toward upright. */
const tiltOf = (id: string, i: number) => {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) | 0;
  return (i % 2 ? -1 : 1) * (0.4 + (Math.abs(h) % 5) / 10);
};

function Chart({ c, height }: { c: ContinentView; height: number }) {
  const area = useRef<HTMLDivElement>(null);
  const territory = useRef<Territory | null>(null);
  const box = useBox(area);
  const aspect = box.w ? Math.round((box.w / height) * 4) / 4 : 2;
  // ponytail: only the kin chain links coasts here — the model-judged links
  // are fetched for the open continent alone, so a scrap may show islands
  // the screen joins. Fetch per card if that ever matters.
  const input = useMemo(() => {
    const links = c.kin.slice(1).map((k, i): [string, string] => [c.kin[i], k]);
    return { ...continentAtlas(c.members, c.uncharted, aspect, links), names: {} };
  }, [c, aspect]);
  const bounds = useMemo(() => mapBounds(input.positions, input.ids), [input]);
  const view = (() => {
    if (!bounds || !box.w) return null;
    const w = bounds.maxX - bounds.minX + PAD * 2;
    const h = bounds.maxY - bounds.minY + PAD * 2;
    const scale = Math.min(box.w / w, height / h);
    return {
      scale,
      x: box.w / 2 - ((bounds.minX + bounds.maxX) / 2) * scale,
      y: height / 2 - ((bounds.minY + bounds.maxY) / 2) * scale,
    };
  })();
  return (
    <div
      ref={area}
      className="at-chart-ink"
      style={{ position: "relative", height, overflow: "hidden", marginBottom: 12 }}
    >
      <div className="at-chart-mini" style={{ position: "absolute", inset: 0 }}>
        {view && bounds && (
          <div
            style={{
              position: "absolute",
              left: 0,
              top: 0,
              transformOrigin: "0 0",
              transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})`,
            }}
          >
            <Land {...input} bounds={bounds} frozen={false} territory={territory} />
          </div>
        )}
      </div>
      {/* The chart sinks into the sheet — an overlay, never a mask (Safari). */}
      <div
        style={{
          position: "absolute",
          inset: "auto 0 0 0",
          height: "40%",
          background: `linear-gradient(transparent, ${color.card})`,
        }}
      />
    </div>
  );
}

export function ContinentPlate({
  c,
  index,
  onOpen,
  t,
}: {
  c: ContinentView;
  index: number;
  onOpen: () => void;
  t: {
    kicker: string;
    open: ReactNode;
    mastered: (pct: number) => string;
    more: (n: number) => string;
    uncharted: (n: number) => string;
  };
}) {
  const sheet = useRef<HTMLDivElement>(null);
  const narrow = useBox(sheet).w < NARROW;
  const rows = narrow ? 3 : 4;
  const pin = PINS[index % PINS.length];
  const dot = { background: pin, boxShadow: `0 0 8px ${pin}` };
  const mean = c.members.length
    ? Math.round(c.members.reduce((s, m) => s + m.masteryPct, 0) / c.members.length)
    : 0;
  const delay = index * 90;

  return (
    <div
      className="at-pinned"
      style={{ "--tilt": `${tiltOf(c.id, index)}deg` } as CSSProperties}
    >
      <div
        className="at-scrap"
        data-testid="action-open-continent"
        data-continent={c.name}
        {...pressable(onOpen)}
        style={
          {
            animationDelay: `${delay}ms, ${delay + 700}ms`,
            height: "100%",
            "--tear": tearOf(c.id),
          } as CSSProperties
        }
      >
        <span className="at-scrap-pin" style={dot} />
        <div
          ref={sheet}
          className="at-scrap-sheet"
          style={{ padding: narrow ? "20px 20px 16px" : "24px 26px 20px" }}
        >
          <div style={{ "--ink-delay": `${delay + 450}ms` } as CSSProperties}>
            <Chart c={c} height={narrow ? 110 : 150} />
          </div>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              ...kicker(10.5, "0.12em"),
              color: pin,
              marginBottom: 6,
            }}
          >
            <span style={{ width: 7, height: 7, borderRadius: "50%", ...dot }} />
            {t.kicker}
          </div>
          <div
            style={{
              fontFamily: font.display,
              fontSize: narrow ? 21 : 24,
              lineHeight: 1.1,
              marginBottom: 14,
            }}
          >
            {c.name}
          </div>
          <div style={{ display: "grid", gap: 8, marginBottom: 12 }}>
            {c.members.slice(0, rows).map((m, i) => (
              <div
                key={m.id}
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 64px 34px",
                  alignItems: "center",
                  gap: 10,
                  fontSize: 13,
                }}
              >
                <span style={{ color: color.ink, ...clampLines(1) }}>{m.subject}</span>
                <span
                  style={{
                    height: 4,
                    background: color.cardAlt,
                    borderRadius: 3,
                    overflow: "hidden",
                  }}
                >
                  <span
                    className="at-bar-grow"
                    style={{
                      display: "block",
                      width: `${m.masteryPct}%`,
                      height: "100%",
                      background: color.accent,
                      animationDelay: `${delay + 900 + i * 80}ms`,
                    }}
                  />
                </span>
                <span
                  style={{
                    fontFamily: font.mono,
                    fontSize: small(11),
                    color: color.inkMuted,
                    textAlign: "right",
                  }}
                >
                  {m.masteryPct}%
                </span>
              </div>
            ))}
            {(c.members.length > rows || c.uncharted.length > 0) && (
              <div style={{ fontSize: 12.5, color: color.inkFaint }}>
                {[
                  c.members.length > rows && t.more(c.members.length - rows),
                  c.uncharted.length > 0 && `✦ ${t.uncharted(c.uncharted.length)}`,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </div>
            )}
          </div>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "baseline",
              borderTop: `1px solid ${color.hairlineStrong}`,
              paddingTop: 10,
            }}
          >
            <span style={{ fontSize: 12.5, color: color.inkMuted }}>
              {t.mastered(mean)}
            </span>
            <span
              style={{
                fontFamily: font.serif,
                fontSize: 13.5,
                fontWeight: 600,
                color: pin,
              }}
            >
              {t.open}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
