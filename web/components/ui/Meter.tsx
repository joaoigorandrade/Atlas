"use client";

import type { CSSProperties } from "react";
import { color, radius, transition } from "@/lib/theme";

/**
 * How much of something is done: a cut groove filling with ink. `value` is 0-1
 * and the fill is never drawn for zero, so an empty meter is really empty.
 */
export default function Meter({
  value,
  ink = color.accent,
  height = 5,
  label,
  style,
}: {
  value: number;
  ink?: string;
  height?: number;
  label?: string;
  style?: CSSProperties;
}) {
  const v = Math.max(0, Math.min(1, value || 0));
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(v * 100)}
      style={{
        height,
        borderRadius: radius.pill,
        overflow: "hidden",
        background: "rgba(var(--ink),.1)",
        boxShadow: "inset 0 1px 1px rgba(var(--shade),.12)",
        ...style,
      }}
    >
      <div
        style={{
          height: "100%",
          borderRadius: radius.pill,
          background: ink,
          transformOrigin: "left",
          // Width, not scaleX: a scaled pill squashes its round end. It moves
          // once per answer, on a 5px strip.
          width: `${v * 100}%`,
          transition: transition("width", "slow", "enter"),
        }}
      />
    </div>
  );
}
