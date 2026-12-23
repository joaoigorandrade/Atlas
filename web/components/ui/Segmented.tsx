"use client";

import { color, elevation, figures, font, radius, small } from "@/lib/theme";

/**
 * A choice between two to five short options: a slot cut in the page with the
 * chosen one standing up out of it. It replaced per-screen copies that filled
 * the active half with the phase's colour, which made a setting look like the
 * main button. The choice is ink on card; only a primary button is green.
 */
export default function Segmented<T extends string | number>({
  value,
  options,
  onChange,
  label,
  testId,
  full,
}: {
  value: T;
  options: ReadonlyArray<{ value: T; label: string }>;
  onChange: (v: T) => void;
  /** What is being chosen, for a screen reader. */
  label?: string;
  testId?: (v: T) => string;
  /** Span the column, every option the same width. */
  full?: boolean;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      style={{
        display: full ? "flex" : "inline-flex",
        flex: "0 0 auto",
        padding: 3,
        gap: 2,
        borderRadius: radius.control + 2,
        background: color.chipBg,
        boxShadow: elevation.well,
      }}
    >
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={String(o.value)}
            type="button"
            className="at-press at-seg"
            data-testid={testId?.(o.value)}
            aria-pressed={on}
            onClick={() => onChange(o.value)}
            style={{
              flex: full ? 1 : undefined,
              padding: full ? "10px 12px" : "6px 13px",
              borderRadius: radius.control - 1,
              border: "none",
              cursor: on ? "default" : "pointer",
              // The caps face has only old-style figures, which vanish at this
              // size: an amount ("15 min") is set in the text face instead.
              ...(/^\d/.test(o.label)
                ? { ...figures, fontSize: small(full ? 16 : 14.5) }
                : {
                    fontFamily: font.caps,
                    fontSize: small(full ? 15 : 13.5),
                    letterSpacing: "0.04em",
                  }),
              whiteSpace: "nowrap",
              background: on ? color.card : "transparent",
              color: on ? color.ink : color.inkMuted,
              boxShadow: on ? elevation.rest : "none",
            }}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
