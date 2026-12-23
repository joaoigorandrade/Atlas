"use client";

// Turning a review card over, and saying how sure you were first.
//
// The confidence tap rides on the flip rather than adding a step: the card has
// to be turned anyway, so the three ways to turn it are the three answers to
// "how sure are you?" — and the calibration curve gets one reading per card,
// held against whether the grade that follows is a miss. Keys 1–3 do the same
// from the keyboard; space still turns it without a rating.

import { useLanguage } from "@/lib/i18n";
import { SureRow } from "@/components/session/parts/ConfidenceGate";

const STRINGS = {
  en: { sure: ["Not sure", "Fairly sure", "Certain"], turn: "show the answer" },
  "pt-BR": { sure: ["Não sei", "Quase certo", "Certeza"], turn: "mostrar a resposta" },
} as const;

export default function TurnOver({ onFlip }: { onFlip: (sure?: number) => void }) {
  const t = STRINGS[useLanguage().language];
  return <SureRow labels={t.sure} ariaSuffix={t.turn} keys onPick={onFlip} />;
}
