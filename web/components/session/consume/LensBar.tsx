"use client";

import { altControls, type AltKey, type ConsumeChunk } from "@/lib/curriculum";
import { color, font, small } from "@/lib/theme";
import { useLanguage, useT } from "@/lib/i18n";
import { STRINGS } from "./shared";

/**
 * The four lenses. Each opens a model view over this section — generated on
 * demand for this section's exact prose, so there is nothing to wait for before
 * they are offered. The one last opened stays marked: that is the
 * adaptive-modality record, and what the missing-prerequisite flag counts.
 */
export function LensBar({
  chunk: c,
  used: vkey,
  preferred,
  onOpenModel,
}: {
  chunk: ConsumeChunk;
  /** The lens last opened over this section, or null. */
  used: AltKey | null;
  /** The learner's learned default lens, or null. */
  preferred: AltKey | null;
  onOpenModel: (chunk: ConsumeChunk, lens: AltKey) => void;
}) {
  const t = useT(STRINGS);
  const { language } = useLanguage();
  const controls = altControls(language);
  // The learned default is suggested only where the learner hasn't opened a
  // lens over this section themselves.
  const suggestsDefault = !vkey && preferred !== null;
  return (
    <div
      style={{
        display: "flex",
        flexWrap: "wrap",
        gap: 8,
        alignItems: "center",
      }}
    >
      {controls.map(([key, label]) => {
        const used = vkey === key;
        // The learned default is marked on sections the
        // learner hasn't opened a lens over themselves — it
        // leads them to it without opening anything for them.
        const suggested = suggestsDefault && preferred === key;
        return (
          <button
            className="at-press"
            key={key}
            onClick={() => onOpenModel(c, key)}
            style={{
              padding: "6px 12px",
              borderRadius: 3,
              fontSize: 12,
              cursor: "pointer",
              fontFamily: font.mono,
              border: `1px solid ${
                used || suggested ? color.accent : color.hairlineStrong
              }`,
              background: used ? color.accentBg : color.card,
              color: used || suggested ? color.accent : color.inkMuted,
            }}
          >
            {label}
          </button>
        );
      })}
      {/* Says which one is theirs, so a marked control never
                          looks like a glitch. */}
      {suggestsDefault && (
        <span
          style={{
            fontFamily: font.mono,
            fontSize: small(10),
            letterSpacing: "0.08em",
            textTransform: "uppercase",
            color: color.inkGhost,
          }}
        >
          {t.yourDefault}
        </span>
      )}
    </div>
  );
}
