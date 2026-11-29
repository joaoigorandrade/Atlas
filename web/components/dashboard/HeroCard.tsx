"use client";

// One of the dashboard's two hero cards — today's review, and your frontier.
// They were the same card written out twice.

import type { CSSProperties, ReactNode } from "react";
import { pressable } from "@/components/ui/Button";
import { color, font, kicker } from "@/lib/theme";
import { clampLines } from "@/components/dashboard/MapCard";

export function HeroCard({
  onOpen,
  ink,
  dot,
  label,
  title,
  body,
  cta,
  compact = false,
}: {
  onOpen: () => void;
  /** The kicker's and the call to action's colour. */
  ink: string;
  dot: CSSProperties;
  label: ReactNode;
  title: ReactNode;
  body: ReactNode;
  cta: ReactNode;
  /** The phone folio: tighter, and the body held to two lines. */
  compact?: boolean;
}) {
  // Set in the body face even inside the kicker row.
  const ctaStyle = {
    fontFamily: font.serif,
    fontSize: 13.5,
    letterSpacing: 0,
    textTransform: "none",
    color: ink,
    fontWeight: 600,
  } as const;
  return (
    // A scrap torn from the atlas, pinned at the top (globals.css `.at-scrap`).
    <div className="at-scrap" {...pressable(onOpen)}>
      <span className="at-scrap-pin" style={dot} />
      <div
        className="at-scrap-sheet"
        style={{ padding: compact ? "20px 24px 16px 18px" : "24px 30px 20px 22px" }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            ...kicker(10.5, "0.12em"),
            color: ink,
            marginBottom: compact ? 6 : 10,
          }}
        >
          <span style={{ width: 7, height: 7, borderRadius: "50%", ...dot }} />
          {label}
        </div>
        <div
          style={{
            fontFamily: font.serif,
            fontSize: compact ? 19 : 23,
            lineHeight: 1.1,
            marginBottom: 6,
          }}
        >
          {title}
        </div>
        <div
          style={{
            fontSize: 13.5,
            color: color.inkMuted,
            lineHeight: 1.5,
            marginBottom: 8,
            ...(compact && clampLines(2)),
          }}
        >
          {body}
        </div>
        <div style={ctaStyle}>{cta}</div>
      </div>
    </div>
  );
}
