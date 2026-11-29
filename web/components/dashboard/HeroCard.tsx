"use client";

// One of the dashboard's two hero cards — today's review, and your frontier.
// They were the same card written out twice.

import type { CSSProperties, ReactNode } from "react";
import { pressable } from "@/components/ui/Button";
import { plateStyle } from "@/components/ui/Plate";
import { color, font, kicker } from "@/lib/theme";
import { clampLines } from "@/components/dashboard/MapCard";

export function HeroCard({
  onOpen,
  frame,
  ink,
  dot,
  label,
  title,
  body,
  cta,
  compact = false,
}: {
  onOpen: () => void;
  /** The double rule's colour. */
  frame: string;
  /** The kicker's and the call to action's colour. */
  ink: string;
  dot: CSSProperties;
  label: ReactNode;
  title: ReactNode;
  body: ReactNode;
  cta: ReactNode;
  /** The phone folio: tighter, the call to action up in the label row, and
   *  the body held to two lines. */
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
    <div
      className="at-lift"
      {...pressable(onOpen)}
      style={{
        ...plateStyle,
        padding: compact ? "16px 18px" : "24px 26px",
        cursor: "pointer",
        border: `3px double ${frame}`,
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          ...kicker(10.5, "0.12em"),
          color: ink,
          marginBottom: compact ? 10 : 14,
        }}
      >
        <span style={{ width: 7, height: 7, borderRadius: "50%", ...dot }} />
        {label}
        {compact && <span style={{ ...ctaStyle, marginLeft: "auto" }}>{cta}</span>}
      </div>
      <div
        style={{
          fontFamily: font.serif,
          fontSize: compact ? 22 : 28,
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
          ...(compact ? clampLines(2) : { marginBottom: 16 }),
        }}
      >
        {body}
      </div>
      {!compact && <div style={ctaStyle}>{cta}</div>}
    </div>
  );
}
