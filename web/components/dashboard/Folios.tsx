"use client";

// The dashboard on a phone: its sections as folios side by side, one screen
// each, swiped (or tapped from the tab bar) instead of scrolled down. Native
// scroll-snap does the paging — no gesture code — and the track's own scroll
// position says which tab is lit.

import { useRef, useState, type ReactNode } from "react";
import { color, font } from "@/lib/theme";

export interface Folio {
  key: string;
  label: string;
  body: ReactNode;
}

export function Folios({ pages }: { pages: Folio[] }) {
  const track = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);
  const go = (i: number) => {
    const el = track.current;
    if (!el) return;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollTo({ left: i * el.clientWidth, behavior: still ? "auto" : "smooth" });
  };

  return (
    <div style={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column" }}>
      <div
        role="tablist"
        style={{
          flex: "0 0 auto",
          display: "flex",
          gap: 22,
          padding: "0 20px",
          background: color.paper,
          borderBottom: `1px solid ${color.hairline}`,
        }}
      >
        {pages.map((p, i) => (
          <button
            key={p.key}
            role="tab"
            aria-selected={i === at}
            data-testid={`action-folio-${p.key}`}
            className="at-press"
            onClick={() => go(i)}
            style={{
              padding: "12px 0 9px",
              background: "none",
              border: "none",
              borderBottom: `2px solid ${i === at ? color.ink : "transparent"}`,
              fontFamily: font.caps,
              fontSize: 14.5,
              letterSpacing: "0.04em",
              color: i === at ? color.ink : color.inkMuted,
              cursor: "pointer",
            }}
          >
            {p.label}
          </button>
        ))}
      </div>
      <div
        ref={track}
        className="at-stagger-page"
        onScroll={(e) => {
          const el = e.currentTarget;
          setAt(Math.round(el.scrollLeft / el.clientWidth));
        }}
        style={{
          flex: 1,
          minHeight: 0,
          display: "flex",
          overflowX: "auto",
          overflowY: "hidden",
          scrollSnapType: "x mandatory",
          overscrollBehaviorX: "contain",
          scrollbarWidth: "none",
        }}
      >
        {pages.map((p) => (
          <section
            key={p.key}
            role="tabpanel"
            aria-label={p.label}
            style={{
              flex: "0 0 100%",
              minWidth: 0,
              scrollSnapAlign: "start",
              // ponytail: vertical overflow is the fallback for >8 maps or a
              // very short screen; split Mapas into more folios if that's common.
              overflowY: "auto",
              padding: "18px 20px 24px",
            }}
          >
            {p.body}
          </section>
        ))}
      </div>
    </div>
  );
}
