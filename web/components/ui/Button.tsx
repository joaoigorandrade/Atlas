"use client";

import type { ButtonHTMLAttributes, CSSProperties, KeyboardEvent } from "react";
import { alpha, color, elevation, font, radius } from "@/lib/theme";

/**
 * The atlas's buttons. There used to be none — the same full-width filled CTA
 * was hand-copied into every phase — so a restyle missed half of them.
 *
 * - `primary`: a plate of solid ink, lit from above —
 *   always the app's accent, whatever `accent` a phase passes: "the button that
 *   moves me forward" must look the same on every surface (olive on Explain and
 *   gold on the exam broke that). A phase's own ink lives in its kicker.
 * - `secondary`: the rule alone, in the accent.
 * - `quiet`: an italic line of text, for the way out.
 */
export default function Button({
  variant = "primary",
  accent = color.accent,
  full = variant !== "quiet",
  style,
  className,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "quiet";
  /** The ink a `secondary` button is struck in — a phase passes its own. */
  accent?: string;
  /** Span the column. Default for everything but `quiet`. */
  full?: boolean;
}) {
  return (
    <button
      data-variant={variant}
      className={className ? `at-press at-btn ${className}` : "at-press at-btn"}
      {...rest}
      style={{
        ...base,
        ...VARIANT[variant](variant === "primary" ? color.accent : accent),
        width: full ? "100%" : undefined,
        ...(rest.disabled
          ? variant === "quiet"
            ? { opacity: 0.5, cursor: "default" }
            : DISABLED
          : null),
        ...style,
      }}
    />
  );
}

const base: CSSProperties = {
  cursor: "pointer",
  borderRadius: radius.control,
  fontFamily: font.caps,
  fontSize: 15.5,
  letterSpacing: "0.055em",
  lineHeight: 1.2,
  fontVariantNumeric: "lining-nums",
};

/** One look for "not yet", whatever the variant: a blank plate, legible label.
 *  Fading the whole button left a washed-out green that read as broken. */
const DISABLED: CSSProperties = {
  background: color.inkWash,
  color: color.inkFaint,
  boxShadow: `inset 0 0 0 1px ${color.hairline}`,
  cursor: "default",
};

const VARIANT: Record<"primary" | "secondary" | "quiet", (ink: string) => CSSProperties> =
  {
    primary: (ink) => ({
      padding: "14px 22px",
      border: "none",
      // Lit from above: the plate's face, its bright top edge, its cast shadow.
      background: `linear-gradient(rgba(255,255,255,.075), rgba(0,0,0,.045)), ${ink}`,
      color: color.accentInk,
      boxShadow: `inset 0 1px 0 rgba(255,255,255,.16), inset 0 0 0 1px rgba(0,0,0,.14), 0 1px 2px rgba(var(--shade),.22), 0 7px 16px -7px ${alpha(ink, 65)}`,
    }),
    secondary: (ink) => ({
      padding: "13px 20px",
      border: "none",
      background: color.card,
      color: ink,
      boxShadow: `inset 0 0 0 1px ${alpha(ink, 42)}, ${elevation.rest}`,
    }),
    quiet: () => ({
      padding: "6px 4px",
      border: "none",
      background: "none",
      color: color.inkMuted,
      fontFamily: font.display,
      fontStyle: "italic",
      letterSpacing: 0,
    }),
  };

/**
 * Button semantics for a card or row that has to stay a block (a whole
 * dashboard card is the target). Without these, keyboard users could not open
 * a map, start a review, reach Settings or sign out.
 */
export const pressable = (onPress: () => void) => ({
  role: "button" as const,
  tabIndex: 0,
  onClick: onPress,
  onKeyDown: (e: KeyboardEvent) => {
    // Only the card's own keys: Enter on a button inside it is that button's.
    if (e.target !== e.currentTarget || (e.key !== "Enter" && e.key !== " ")) return;
    e.preventDefault();
    onPress();
  },
});
