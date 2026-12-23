"use client";

// The dashboard's one thing to do: the concept to open next, the map it is on
// and how far that map has come. The page's only raised plate and only primary
// button.

import type { ReactNode } from "react";
import Button from "@/components/ui/Button";
import Meter from "@/components/ui/Meter";
import { plateStyle } from "@/components/ui/Plate";
import { clampLines } from "@/components/dashboard/MapCard";
import Vignette from "@/components/dashboard/Vignette";
import { color, elevation, figures, kicker, type } from "@/lib/theme";

export function HeroCard({
  onOpen,
  label,
  title,
  body,
  cta,
  progress,
  chart,
  compact = false,
}: {
  onOpen: () => void;
  label: ReactNode;
  title: ReactNode;
  body: ReactNode;
  cta: ReactNode;
  /** The open map's mastery, 0–100, and the words for it. */
  progress: { pct: number; label: string } | null;
  chart: { subject: string; concepts: number } | null;
  /** The phone folio: tighter, no chart, and the body held to two lines. */
  compact?: boolean;
}) {
  return (
    // The whole plate answers a click; the button inside is what a keyboard
    // and a screen reader meet, and its press bubbles here.
    <div
      onClick={onOpen}
      style={{
        ...plateStyle,
        boxShadow: elevation.raised,
        cursor: "pointer",
        display: "flex",
        alignItems: "center",
        gap: 8,
        padding: compact ? "16px 20px 16px" : "28px 20px 28px 32px",
      }}
    >
      <div style={{ flex: "1 1 0", minWidth: 0 }}>
        <div style={{ ...kicker(11.5, "0.12em"), color: color.gilt }}>{label}</div>
        <h2
          style={{
            ...type.title,
            fontWeight: 400,
            margin: compact ? "4px 0 4px" : "8px 0 6px",
            overflowWrap: "anywhere",
            ...clampLines(compact ? 2 : 3),
          }}
        >
          {title}
        </h2>
        <div
          style={{
            ...type.note,
            fontSize: 15.5,
            color: color.inkMuted,
            ...clampLines(2),
          }}
        >
          {body}
        </div>
        {progress && (
          <div
            data-testid="dashboard-progress"
            style={{
              display: "flex",
              alignItems: "center",
              gap: 12,
              marginTop: compact ? 12 : 16,
            }}
          >
            <Meter
              value={progress.pct / 100}
              label={progress.label}
              style={{ flex: 1, maxWidth: 210 }}
            />
            <span
              aria-hidden
              style={{ ...figures, fontSize: 14.5, color: color.inkMuted }}
            >
              {progress.label}
            </span>
          </div>
        )}
        <Button full={compact} style={{ marginTop: compact ? 13 : 22 }}>
          {cta}
        </Button>
      </div>
      {!compact && chart && (
        <div className="at-hero-chart" style={{ flex: "0 0 46%", minWidth: 0 }}>
          <Vignette
            subject={chart.subject}
            concepts={chart.concepts}
            masteryPct={progress?.pct ?? 0}
            height={176}
          />
        </div>
      )}
    </div>
  );
}
