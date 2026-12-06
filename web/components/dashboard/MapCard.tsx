"use client";

// One saved map on the dashboard's "Your maps" grid — and its "are you sure?"
// before the map is excluded for good. `compact` is the phone tile: half the
// width, so it keeps the name, the bar and the mastery, and drops the status
// pill the bar already says and the frontier count.

import { useState } from "react";
import { STATE_COLOR } from "@/lib/curriculum";
import { pressable } from "@/components/ui/Button";
import { color, font, kicker, small } from "@/lib/theme";
import type { STRINGS } from "@/components/dashboardScreenCopy";

/** One card's worth of a saved map — the "Your maps" grid. */
export interface MapCardSummary {
  subject: string;
  goalLabel: string;
  masteryPct: number;
  frontierTotal: number;
}

/** The quiet "×" that opens the exclude confirmation on a map card. */
const excludeButtonStyle = {
  width: 22,
  height: 22,
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  padding: 0,
  borderRadius: 6,
  background: "none",
  border: "none",
  color: color.inkGhost,
  fontFamily: font.sans,
  fontSize: 16,
  lineHeight: 1,
  cursor: "pointer",
} as const;

const confirmButtonBase = {
  padding: "7px 13px",
  borderRadius: 3,
  fontFamily: font.sans,
  fontSize: 12.5,
  fontWeight: 600,
  cursor: "pointer",
} as const;

/** Clamp a block to `lines` lines, with an ellipsis on the last. */
export const clampLines = (lines: number) =>
  ({
    display: "-webkit-box",
    WebkitLineClamp: lines,
    WebkitBoxOrient: "vertical",
    overflow: "hidden",
  }) as const;

export function MapCard({
  map,
  active,
  onOpen,
  onExclude,
  excluding,
  compact = false,
  t,
}: {
  map: MapCardSummary;
  active: boolean;
  onOpen: () => void;
  onExclude: () => void;
  excluding: boolean;
  compact?: boolean;
  t: (typeof STRINGS)["en"];
}) {
  // Purely local: whether this card is asking "are you sure?". Nothing
  // outside this card ever reads it, so it stays out of AtlasApp's state
  // machine.
  const [confirming, setConfirming] = useState(false);
  const mapStatus = t.mapStatus(map.masteryPct);

  return (
    <div
      // The confirmation state is a decision point, not a target — it stops
      // inviting the cursor.
      className={confirming ? undefined : "at-lift"}
      {...(confirming ? null : pressable(onOpen))}
      style={{
        background: color.card,
        border: `1px solid ${
          confirming
            ? "rgba(var(--state-gap),.45)"
            : active
              ? "rgba(var(--state-frontier),.35)"
              : color.hairlineStrong
        }`,
        borderRadius: 3,
        padding: compact ? "14px 14px 12px" : "22px 22px 20px",
        cursor: confirming ? "default" : "pointer",
        // A half-width tile is too narrow for the warning: it takes the row.
        gridColumn: confirming ? "1 / -1" : undefined,
      }}
    >
      {confirming ? (
        <div style={{ animation: "softIn .18s both" }}>
          <div
            style={{
              ...kicker(10, "0.1em"),
              color: STATE_COLOR.gap,
              marginBottom: 12,
            }}
          >
            {t.excludeKicker}
          </div>
          <div
            style={{
              fontFamily: font.serif,
              fontSize: 19,
              lineHeight: 1.15,
              marginBottom: 8,
            }}
          >
            {t.excludeAsk(map.subject)}
          </div>
          <div
            style={{
              fontSize: 12.5,
              color: color.inkMuted,
              lineHeight: 1.5,
              marginBottom: 16,
            }}
          >
            {t.excludeBody}
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <button
              className="at-press"
              onClick={onExclude}
              disabled={excluding}
              style={{
                ...confirmButtonBase,
                color: color.card,
                background: STATE_COLOR.gap,
                border: `1px solid ${STATE_COLOR.gap}`,
                opacity: excluding ? 0.6 : 1,
              }}
            >
              {t.excludeConfirm}
            </button>
            <button
              className="at-press"
              onClick={() => setConfirming(false)}
              disabled={excluding}
              style={{
                ...confirmButtonBase,
                color: color.inkMuted,
                background: "none",
                border: `1px solid ${color.hairlineStrong}`,
              }}
            >
              {t.excludeCancel}
            </button>
          </div>
        </div>
      ) : (
        <>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 8,
              marginBottom: compact ? 8 : 14,
            }}
          >
            <span style={kicker(10, "0.1em")}>{map.goalLabel}</span>
            <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
              {!compact && (
                <span
                  style={{
                    fontFamily: font.mono,
                    fontSize: small(10),
                    letterSpacing: "0.06em",
                    textTransform: "uppercase",
                    color: color.accent,
                    background: color.accentBg,
                    border: "1px solid rgba(var(--accent),.2)",
                    borderRadius: 20,
                    padding: "3px 9px",
                  }}
                >
                  {mapStatus}
                </span>
              )}
              <button
                className="at-press"
                onClick={(e) => {
                  // The card itself opens the map — the × must not.
                  e.stopPropagation();
                  setConfirming(true);
                }}
                title={t.exclude}
                aria-label={t.exclude}
                style={excludeButtonStyle}
              >
                ×
              </button>
            </span>
          </div>
          <div
            style={{
              fontFamily: font.serif,
              lineHeight: 1.15,
              ...(compact
                ? { fontSize: 16, marginBottom: 12, ...clampLines(3) }
                : { fontSize: 20, marginBottom: 18, minHeight: 46 }),
            }}
          >
            {map.subject}
          </div>
          <div
            style={{
              height: 6,
              background: color.cardAlt,
              borderRadius: 5,
              overflow: "hidden",
              marginBottom: 9,
            }}
          >
            <div
              style={{
                width: `${map.masteryPct}%`,
                height: "100%",
                background: color.accent,
                borderRadius: 2,
              }}
            />
          </div>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              fontSize: 12.5,
              color: color.inkMuted,
            }}
          >
            <span>{t.masteredPct(map.masteryPct)}</span>
            {!compact && <span>{t.onFrontier(map.frontierTotal)}</span>}
          </div>
        </>
      )}
    </div>
  );
}
