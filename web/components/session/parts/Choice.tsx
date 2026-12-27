"use client";

import type { ButtonHTMLAttributes, ReactNode } from "react";
import { asText, color } from "@/lib/theme";
import { useT } from "@/lib/i18n";

const STRINGS = {
  en: { right: "Right", wrong: "Wrong" },
  "pt-BR": { right: "Certo", wrong: "Errado" },
} as const;

export type ChoiceTone = "idle" | "chosen" | "right" | "wrong";

/**
 * One answer to pick, on every closed form in a session. Ink says "chosen";
 * a colour appears only once something has been judged, and always with its
 * mark, never alone. The looks live in session.css, keyed on `data-tone`.
 */
export default function Choice({
  tone = "idle",
  letter,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  tone?: ChoiceTone;
  letter?: string;
  children: ReactNode;
}) {
  return (
    <button type="button" className="at-press ses-choice" data-tone={tone} {...rest}>
      {letter && (
        <span aria-hidden className="ses-choice-letter">
          {letter}
        </span>
      )}
      <span style={{ flex: 1, minWidth: 0 }}>{children}</span>
      {(tone === "right" || tone === "wrong") && <VerdictMark right={tone === "right"} />}
    </button>
  );
}

/** A judged mark: a tick or a cross, drawn rather than typed so both sit on the
 *  same optical size whatever the font has. */
export function VerdictMark({ right, size = 13 }: { right: boolean; size?: number }) {
  const t = useT(STRINGS);
  return (
    <svg
      width={size}
      height={size}
      viewBox="-6 -6 12 12"
      role="img"
      aria-label={right ? t.right : t.wrong}
      // No `alignSelf`: against a paragraph it stands on the first baseline.
      style={{ flex: "0 0 auto" }}
    >
      <path
        d={right ? "M-4.4 0.4L-1.4 3.6L4.8 -3.6" : "M-3.6 -3.6L3.6 3.6M3.6 -3.6L-3.6 3.6"}
        fill="none"
        stroke={asText(right ? color.stateMastered : color.stateGap)}
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
