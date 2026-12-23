"use client";

// The one-tap "how sure are you?" that rides on an answer. Its three answers
// stand for the felt-% in `CONFIDENCE_FELT`, the scale every phase shares, so
// a reading here averages with a review card's.

import { useLanguage } from "@/lib/i18n";
import { type } from "@/lib/theme";

const STRINGS = {
  en: { sure: ["Not sure", "Fairly sure", "Very sure"] },
  "pt-BR": { sure: ["Não tenho certeza", "Bastante seguro", "Muito seguro"] },
} as const;

export default function ConfidenceGate({
  question,
  onPick,
}: {
  /** What the learner is rating — asked in the phase's own words. */
  question: string;
  onPick: (level: number) => void;
}) {
  const labels = STRINGS[useLanguage().language].sure;
  return (
    <div data-testid="confidence-gate" style={{ marginTop: 22 }}>
      <div style={{ ...type.body, lineHeight: 1.4, marginBottom: 12 }}>{question}</div>
      <SureRow labels={labels} onPick={onPick} />
    </div>
  );
}

/** Three equal answers side by side, on a phone too. All alike: a highlighted
 *  answer is a suggested one. */
export function SureRow({
  labels,
  ariaSuffix,
  keys = false,
  onPick,
}: {
  labels: readonly string[];
  /** What a tap also does, for a screen reader ("— show the answer"). */
  ariaSuffix?: string;
  /** Name the 1-3 keys, where there is a keyboard. */
  keys?: boolean;
  onPick: (level: number) => void;
}) {
  return (
    <div style={{ display: "flex", gap: 8 }}>
      {labels.map((label, i) => (
        <button
          key={i}
          type="button"
          className="at-press ses-sure"
          data-testid={`action-sure-${i}`}
          aria-label={ariaSuffix ? `${label} — ${ariaSuffix}` : undefined}
          onClick={() => onPick(i)}
        >
          {label}
          {keys && <kbd className="ses-key">{i + 1}</kbd>}
        </button>
      ))}
    </div>
  );
}
