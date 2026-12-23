"use client";

// One continent on the dashboard: its own chart — the same `Land` bake the
// continent screen paints, printed in left to right — over its name and a
// legend of its maps with how much of each is mastered.

import { useMemo, useRef, type CSSProperties, type ReactNode } from "react";
import { pressable } from "@/components/ui/Button";
import Meter from "@/components/ui/Meter";
import { plateStyle } from "@/components/ui/Plate";
import { Land } from "@/components/map/MapTerrain";
import { continentAtlas } from "@/components/map/continentLayout";
import { mapBounds } from "@/components/map/mapGeometry";
import { useBox, type Territory } from "@/components/map/useMapPointer";
import type { ContinentView } from "@/components/atlas/useContinents";
import { clampLines } from "@/components/dashboard/MapCard";
import { color, figures, font, type } from "@/lib/theme";

/** Map units of margin round the outermost concepts (as ContinentScreen). */
const PAD = 200;
/** Rows of the legend before the rest are only counted. */
const ROWS = 4;

function Chart({ c, height }: { c: ContinentView; height: number }) {
  const area = useRef<HTMLDivElement>(null);
  const territory = useRef<Territory | null>(null);
  const box = useBox(area);
  const aspect = box.w ? Math.round((box.w / height) * 4) / 4 : 2;
  // ponytail: only the kin chain links coasts here — the model-judged links
  // are fetched for the open continent alone, so a plate may show islands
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
    open: ReactNode;
    mastered: (pct: number) => string;
    more: (n: number) => string;
    uncharted: (n: number) => string;
  };
}) {
  const mean = c.members.length
    ? Math.round(c.members.reduce((s, m) => s + m.masteryPct, 0) / c.members.length)
    : 0;
  const rest = [
    c.members.length > ROWS && t.more(c.members.length - ROWS),
    c.uncharted.length > 0 && t.uncharted(c.uncharted.length),
  ].filter(Boolean);

  return (
    <div
      className="at-lift"
      data-testid="action-open-continent"
      data-continent={c.name}
      {...pressable(onOpen)}
      style={{
        ...plateStyle,
        display: "flex",
        flexDirection: "column",
        padding: "14px 24px 20px",
        cursor: "pointer",
      }}
    >
      <div style={{ "--ink-delay": `${index * 90 + 200}ms` } as CSSProperties}>
        <Chart c={c} height={150} />
      </div>
      <div style={{ ...type.title, fontSize: 24, marginBottom: 12 }}>{c.name}</div>
      <div style={{ display: "grid", gap: 7, marginBottom: 14 }}>
        {c.members.slice(0, ROWS).map((m) => (
          <div
            key={m.id}
            style={{
              display: "grid",
              gridTemplateColumns: "minmax(0, 1fr) 64px 36px",
              alignItems: "center",
              gap: 12,
              ...type.note,
            }}
          >
            <span style={{ color: color.inkSoft, ...clampLines(1) }}>{m.subject}</span>
            <Meter value={m.masteryPct / 100} height={4} label={m.subject} />
            <span
              aria-hidden
              style={{
                ...figures,
                fontSize: 14,
                color: color.inkMuted,
                textAlign: "right",
              }}
            >
              {m.masteryPct}%
            </span>
          </div>
        ))}
        {rest.length > 0 && (
          <div style={{ ...type.note, fontStyle: "italic", color: color.inkFaint }}>
            {rest.join(" · ")}
          </div>
        )}
      </div>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "baseline",
          marginTop: "auto",
          borderTop: `1px solid ${color.hairline}`,
          paddingTop: 12,
        }}
      >
        <span style={{ ...type.note, ...figures, color: color.inkMuted }}>
          {t.mastered(mean)}
        </span>
        <span
          style={{
            fontFamily: font.caps,
            fontSize: 14.5,
            letterSpacing: "0.05em",
            color: color.accent,
          }}
        >
          {t.open}
        </span>
      </div>
    </div>
  );
}
