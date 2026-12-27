"use client";

// Today's review, drawn as the deck itself: a standing card with the count
// large in the middle, what it counts, and the call to action. One card back
// shows behind it for each card due (up to MAX), dealt in when the count rises
// and fanned on hover (`.at-deck*` in globals.css). Nothing due → a lone card.
// `mini` is the count alone on a small card; `row` lays that beside its words.

import type { CSSProperties, ReactNode } from "react";
import { pressable } from "@/components/ui/Button";
import { plateStyle } from "@/components/ui/Plate";
import { color, elevation, figures, font, kicker, radius, type } from "@/lib/theme";

/** Past this many backs the pile stops growing; the count says the rest. */
const MAX = 4;

const callStyle = {
  fontFamily: font.caps,
  fontSize: 14.5,
  letterSpacing: "0.05em",
  color: color.accent,
} as const;

interface Props {
  cards: number;
  /** Concepts learned and awaiting their first review: work waiting, so the
   *  face counts them rather than wearing a "done" tick. */
  fresh?: number;
  /** Today's target was met: an empty queue wears the tick, not a zero. */
  done?: boolean;
  onOpen: () => void;
  label: ReactNode;
  /** Under the count: what it counts, or why there is none. */
  caption: ReactNode;
  cta: ReactNode;
}

export function ReviewDeck({
  row = false,
  ...deck
}: Props & {
  /** Just the count on a small card (the continent screen): no label or call. */
  mini?: boolean;
  /** The phone's: the small card, its words beside it, one plate. */
  row?: boolean;
}) {
  if (!row) return <Deck {...deck} />;
  const { onOpen, label, caption, cta } = deck;
  return (
    <div
      {...pressable(onOpen)}
      style={{
        ...plateStyle,
        display: "flex",
        alignItems: "center",
        gap: 16,
        padding: "14px 18px 14px 16px",
        cursor: "pointer",
      }}
    >
      <Deck {...deck} mini onOpen={undefined} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={kicker(11.5, "0.1em", color.accent)}>{label}</div>
        <div style={{ ...type.note, color: color.inkMuted, margin: "2px 0 4px" }}>
          {caption}
        </div>
        <div style={callStyle}>{cta}</div>
      </div>
    </div>
  );
}

function Deck({
  cards,
  fresh = 0,
  done = true,
  onOpen,
  label,
  caption,
  cta,
  mini = false,
}: Omit<Props, "onOpen"> & { onOpen?: () => void; mini?: boolean }) {
  const backs = Math.min(cards, MAX);
  const step = mini ? 2.5 : 4;
  return (
    <div
      className="at-deck"
      {...(onOpen && pressable(onOpen))}
      style={{
        flex: "0 0 auto",
        width: (mini ? 50 : 188) + backs * step,
        cursor: "pointer",
        borderRadius: radius.card,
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
                  "--r": `${(d % 2 ? 1 : -1) * d * 0.35}deg`,
                  animationDelay: `${i * 70}ms`,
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
            minHeight: mini ? 66 : 190,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: mini ? "center" : "space-between",
            gap: 6,
            textAlign: "center",
            background: color.card,
            border: `1px solid ${color.hairlineStrong}`,
            borderRadius: radius.card,
            boxShadow: elevation.rest,
            padding: mini ? 6 : "24px 18px 22px",
          }}
        >
          {!mini && <div style={kicker(11.5, "0.12em", color.accent)}>{label}</div>}
          <div
            style={{
              ...figures,
              fontSize: mini ? 28 : 60,
              lineHeight: 1,
              letterSpacing: "-0.02em",
              color: color.ink,
            }}
          >
            {cards > 0 ? (cards > 99 ? "99+" : cards) : fresh > 0 || !done ? fresh : "✓"}
          </div>
          {!mini && (
            <div>
              <div
                style={{
                  ...type.note,
                  lineHeight: 1.3,
                  color: color.inkMuted,
                  textWrap: "balance",
                  marginBottom: 10,
                }}
              >
                {caption}
              </div>
              <div style={callStyle}>{cta}</div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
