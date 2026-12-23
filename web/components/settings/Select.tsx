"use client";

import type { SelectHTMLAttributes } from "react";
import { fieldStyle } from "@/components/ui/field";
import { color } from "@/lib/theme";

/** A native select in the atlas's own hand: the field's paper, the body face,
 *  and a drawn chevron. The list itself stays the system's. */
export default function Select({
  style,
  ...rest
}: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <span style={{ position: "relative", display: "inline-block", ...style }}>
      <select
        className="at-field"
        {...rest}
        style={{
          ...fieldStyle,
          appearance: "none",
          padding: "9px 36px 9px 13px",
          fontSize: 16,
          lineHeight: 1.3,
          textOverflow: "ellipsis",
          cursor: "pointer",
        }}
      />
      <svg
        aria-hidden
        width={10}
        height={6}
        viewBox="0 0 10 6"
        style={{
          position: "absolute",
          right: 14,
          top: "50%",
          marginTop: -2.5,
          pointerEvents: "none",
        }}
      >
        <path d="M1 1l4 4l4-4" fill="none" stroke={color.inkMuted} strokeWidth={1.4} />
      </svg>
    </span>
  );
}
