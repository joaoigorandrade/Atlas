"use client";

// Today's review, drawn as the deck itself: a standing card beside the
// frontier — the label, the count large in the middle, what it counts, and
// the call to action. One card back peeks out behind it for each card due
// (up to MAX), dealt in when the count rises. The backs breathe while idle
// and fan on hover (`.at-deck*` in globals.css). Nothing due → a lone card.

import type { CSSProperties, ReactNode } from "react";
import { pressable } from "@/components/ui/Button";
import { alpha, color, font, kicker, small } from "@/lib/theme";

/** Past this many backs the pile stops growing; the count says the rest. */
const MAX = 6;
const STEP = 4;

export function ReviewDeck({
  cards,
  fresh = 0,
  onOpen,
  label,
  caption,
  cta,
  compact = false,
  mini = false,
}: {
  cards: number;
  /** Concepts learned and awaiting their first review: work waiting, so the
   *  face counts them rather than wearing a "done" tick. */
  fresh?: number;
  onOpen: () => void;
  label: ReactNode;
  /** Under the count: what it counts, or why there is none. */
  caption: ReactNode;
  cta: ReactNode;
  compact?: boolean;
  /** Just the count on a small card (the continent screen): no label or call. */
  mini?: boolean;
}) {
  const backs = Math.min(cards, MAX);
  const step = mini ? 3 : STEP;
  return (
    <div
      className="at-deck"
      {...pressable(onOpen)}
      style={{
        flex: "0 0 auto",
        width: (mini ? 58 : compact ? 112 : 150) + backs * step,
        cursor: "pointer",
        paddingRight: backs * step,
        paddingBottom: backs * step,
      }}
    >
      <div style={{ position: "relative", isolation: "isolate", height: "100%" }}>
        {Array.from({ length: backs }, (_, i) => {
          const d = backs - i; // the bottom of the pile is the furthest out
          return (
            <span
              key={i}
              aria-hidden
              className="at-deck-back"
              style={
                {
                  "--x": `${d * step}px`,
                  "--y": `${d * step}px`,
                  "--r": `${(d % 2 ? 1 : -1) * d * 0.6}deg`,
                  animationDelay: `${i * 70}ms, ${i * 400}ms`,
                  zIndex: -1 - d,
                } as CSSProperties
              }
            />
          );
        })}
        <div
          className="at-deck-face"
          style={{
            position: "relative",
            height: "100%",
            minHeight: mini ? 80 : compact ? 150 : 180,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: mini ? "center" : "space-between",
            gap: 6,
            textAlign: "center",
            background: color.card,
            border: `1px solid ${alpha(color.accent, 60)}`,
            borderRadius: mini ? 7 : 10,
            boxShadow: "0 6px 18px rgba(0,0,0,.28)",
            padding: mini ? "6px" : compact ? "10px 8px" : "14px 12px",
          }}
        >
          {!mini && (
            <div style={{ ...kicker(11, "0.1em"), color: color.accent }}>{label}</div>
          )}
          <div style={{ color: color.accent, lineHeight: 1 }}>
            <div
              style={{
                fontFamily: font.display,
                fontSize: mini ? 28 : compact ? 40 : 52,
              }}
            >
              {cards > 0 ? (cards > 99 ? "99+" : cards) : fresh > 0 ? fresh : "✓"}
            </div>
            <div style={{ fontSize: small(10), marginTop: 4 }}>✦</div>
          </div>
          {!mini && (
            <>
              <div style={{ fontSize: 12.5, lineHeight: 1.25, color: color.inkMuted }}>
                {caption}
              </div>
              <div
                style={{
                  fontFamily: font.serif,
                  fontSize: 13,
                  fontWeight: 600,
                  color: color.accent,
                }}
              >
                {cta}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
