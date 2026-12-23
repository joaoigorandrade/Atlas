"use client";

import type { CSSProperties, HTMLAttributes } from "react";
import { color, elevation, radius } from "@/lib/theme";

/** A plate's frame, for surfaces that can't be a `Plate` (a button, a link). */
export const plateStyle: CSSProperties = {
  background: color.card,
  border: `1px solid ${color.hairline}`,
  borderRadius: radius.card,
  boxShadow: elevation.rest,
};

/** The engraved double rule, for the one ornamental frame a page may have: a
 *  map's cartouche, a certificate. On every card it was noise. */
export const cartoucheStyle: CSSProperties = {
  background: color.card,
  border: `3px double ${color.rule}`,
  borderRadius: 3,
};

/**
 * A card in the atlas: vellum lying on the page. `raised` is for the one plate
 * the learner acts on; `deckle` tears its top and bottom edges.
 */
export default function Plate({
  deckle,
  raised,
  className,
  style,
  ...rest
}: HTMLAttributes<HTMLDivElement> & { deckle?: boolean; raised?: boolean }) {
  const cls = [deckle && "at-deckle", className].filter(Boolean).join(" ");
  return (
    <div
      className={cls || undefined}
      {...rest}
      style={{
        ...plateStyle,
        ...(deckle && { border: "none", borderRadius: 0 }),
        ...(raised && { boxShadow: elevation.raised }),
        padding: "20px 22px",
        ...style,
      }}
    />
  );
}
