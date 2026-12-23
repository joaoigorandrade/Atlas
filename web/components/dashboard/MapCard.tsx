"use client";

// One saved map on the dashboard's "Your maps" shelf — its little chart, its
// name and how far it has come — and its "are you sure?" before the map is
// excluded for good. `compact` is the phone tile, half the width.

import { useState } from "react";
import Button, { pressable } from "@/components/ui/Button";
import { plateStyle } from "@/components/ui/Plate";
import Vignette from "@/components/dashboard/Vignette";
import { color, figures, font, kicker, radius, type } from "@/lib/theme";
import type { STRINGS } from "@/components/dashboardScreenCopy";

/** One card's worth of a saved map — the "Your maps" grid. */
export interface MapCardSummary {
  subject: string;
  /** How many concepts it holds, in words ("4 concepts"). */
  goalLabel: string;
  masteryPct: number;
  frontierTotal: number;
}

/** The count out of "4 concepts" / "4 conceitos": the number leads in both.
 *  ponytail: the summary carries it only as words; pass the number itself if
 *  `useDerived` is ever reopened. */
export const conceptsIn = (label: string) => Number.parseInt(label, 10) || 1;

/** The quiet "×" that opens the exclude confirmation on a map card. */
const excludeButtonStyle = {
  position: "absolute",
  top: 8,
  right: 8,
  width: 26,
  height: 26,
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  padding: 0,
  borderRadius: radius.control,
  background: "none",
  border: "none",
  color: color.inkFaint,
  fontFamily: font.serif,
  fontSize: 18,
  lineHeight: 1,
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
  onOpen,
  onExclude,
  excluding,
  compact = false,
  t,
}: {
  map: MapCardSummary;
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

  if (confirming)
    return (
      <div
        style={{
          ...plateStyle,
          borderColor: "rgba(var(--danger-ink),.4)",
          padding: compact ? "18px 18px 16px" : "20px 22px 18px",
          // The warning is longer than a card is wide.
          gridColumn: compact ? "1 / -1" : undefined,
          animation: "softIn .18s both",
        }}
      >
        <div style={{ ...kicker(11, "0.1em", color.dangerInk), marginBottom: 8 }}>
          {t.excludeKicker}
        </div>
        <div style={{ ...type.heading, lineHeight: 1.2, marginBottom: 6 }}>
          {t.excludeAsk(map.subject)}
        </div>
        <div style={{ ...type.note, color: color.inkMuted, marginBottom: 16 }}>
          {t.excludeBody}
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 14, alignItems: "center" }}>
          <Button
            variant="secondary"
            accent={color.dangerInk}
            full={false}
            onClick={onExclude}
            disabled={excluding}
            style={{ padding: "10px 18px" }}
          >
            {t.excludeConfirm}
          </Button>
          <Button
            variant="quiet"
            onClick={() => setConfirming(false)}
            disabled={excluding}
          >
            {t.excludeCancel}
          </Button>
        </div>
      </div>
    );

  return (
    <div
      className="at-lift"
      {...pressable(onOpen)}
      style={{
        ...plateStyle,
        display: "flex",
        flexDirection: "column",
        padding: compact ? "10px 14px 14px" : "14px 20px 18px",
        cursor: "pointer",
      }}
    >
      <Vignette
        subject={map.subject}
        concepts={conceptsIn(map.goalLabel)}
        masteryPct={map.masteryPct}
        height={compact ? 66 : 116}
      />
      <div
        style={{
          ...type.heading,
          fontSize: compact ? 17 : 20,
          lineHeight: 1.2,
          margin: compact ? "6px 0" : "10px 0 8px",
          overflowWrap: "anywhere",
          ...clampLines(compact ? 3 : 2),
        }}
      >
        {map.subject}
      </div>
      <div
        style={{
          ...type.note,
          ...figures,
          display: "flex",
          justifyContent: "space-between",
          gap: 10,
          marginTop: "auto",
          fontSize: 14,
          color: color.inkMuted,
        }}
      >
        {!compact && <span>{map.goalLabel}</span>}
        <span style={{ color: map.masteryPct >= 100 ? color.accent : undefined }}>
          {map.masteryPct >= 100 ? t.mapComplete : t.masteredPct(map.masteryPct)}
        </span>
      </div>
      <button
        className="at-press at-tint"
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
    </div>
  );
}

/** The empty place on the shelf: a chart not drawn yet. */
export function NewMapTile({
  onNew,
  label,
  compact = false,
}: {
  onNew: () => void;
  label: string;
  compact?: boolean;
}) {
  return (
    <button
      className="at-press at-idea"
      data-testid="action-new-map"
      onClick={onNew}
      style={{
        minHeight: compact ? 140 : 190,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 6,
        background: "transparent",
        border: `1px dashed ${color.hairlineStrong}`,
        borderRadius: radius.card,
        fontFamily: font.display,
        fontStyle: "italic",
        fontSize: 17,
        color: color.inkMuted,
        cursor: "pointer",
      }}
    >
      {label}
    </button>
  );
}
