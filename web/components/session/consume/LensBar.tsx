"use client";

import { altControls, type AltKey, type ConsumeChunk } from "@/lib/curriculum";
import { color, kicker, type } from "@/lib/theme";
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
  onAsk,
}: {
  chunk: ConsumeChunk;
  /** The lens last opened over this section, or null. */
  used: AltKey | null;
  /** The learner's learned default lens, or null. */
  preferred: AltKey | null;
  onOpenModel: (chunk: ConsumeChunk, lens: AltKey) => void;
  /** The keyboard path to the panel the highlight gesture opens — selecting
   *  text is a pointer move. */
  onAsk: () => void;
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
        gap: "8px 20px",
        alignItems: "baseline",
      }}
    >
      <span style={kicker(11.5, "0.1em")}>{t.lenses}</span>
      {controls.map(([key, label]) => {
        const used = vkey === key;
        // The learned default is marked on sections the learner hasn't opened a
        // lens over themselves — it leads them to it without opening anything.
        const suggested = suggestsDefault && preferred === key;
        return (
          <button
            className="at-press ses-link"
            key={key}
            onClick={() => onOpenModel(c, key)}
            style={{ color: used || suggested ? color.accent : undefined }}
          >
            {label}
            {used && " ✓"}
          </button>
        );
      })}
      {/* Says which one is theirs, so a marked control never looks like a glitch. */}
      {suggestsDefault && (
        <span style={{ ...type.note, fontStyle: "italic", color: color.inkFaint }}>
          {t.yourDefault}
        </span>
      )}
      <span style={{ flex: 1 }} />
      <button
        className="at-press ses-link"
        onClick={onAsk}
        style={{ color: color.accent }}
      >
        {t.askSection}
      </button>
    </div>
  );
}
