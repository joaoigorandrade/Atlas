"use client";

// Answering a review card before turning it over (W4.3), and what the judge
// made of the answer once it is turned.
//
// "Answer it in your head" left the learner to grade themselves after seeing
// the back — the fluency illusion the calibration surface exists to catch. An
// answer written or spoken first is checked against the back as a one-row
// retrieval (the Recall judge), and the grade it suggests is the learner's to
// take or override. Optional: the head is still a place to answer.

import { useLanguage } from "@/lib/i18n";
import { asText, color, type } from "@/lib/theme";
import { STATE_COLOR, type RetainSession } from "@/lib/curriculum";
import Composer from "@/components/session/parts/Composer";
import { VerdictMark } from "@/components/session/parts/Choice";
import { InkDots } from "@/components/Pending";
import Rich from "@/components/Rich";

const STRINGS = {
  en: {
    placeholder: "Answer it here, or in your head",
    came: "Came back",
    missed: "Didn’t come back",
    judging: "Reading your answer…",
  },
  "pt-BR": {
    placeholder: "Responda aqui, ou de cabeça",
    came: "Voltou",
    missed: "Não voltou",
    judging: "Lendo sua resposta…",
  },
} as const;

export function CardAnswer({
  value,
  onChange,
}: {
  value: string;
  onChange: (v: string) => void;
}) {
  const t = STRINGS[useLanguage().language];
  return (
    <div style={{ marginBottom: 18, textAlign: "left" }}>
      <Composer
        value={value}
        onChange={onChange}
        fieldTestId="field-card-answer"
        placeholder={t.placeholder}
        rows={1}
      />
    </div>
  );
}

/** What the answer written before the flip came to. */
export function Suggestion({ session }: { session: RetainSession }) {
  const t = STRINGS[useLanguage().language];
  if (!session.said) return null;
  const s = session.suggest;
  const good = s?.grade === "good";
  return (
    <div
      data-testid="card-suggestion"
      style={{
        ...type.body,
        lineHeight: 1.45,
        maxWidth: 560,
        margin: "0 auto",
        padding: "0 24px 22px",
        color: color.inkSoft,
      }}
    >
      <div
        role="status"
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          fontWeight: s ? 600 : 400,
          color: s
            ? asText(good ? STATE_COLOR.mastered : STATE_COLOR.gap)
            : color.inkFaint,
        }}
      >
        {s ? <VerdictMark right={good} /> : <InkDots size={4} />}
        {!s ? t.judging : good ? t.came : t.missed}
      </div>
      <div style={{ fontStyle: "italic" }}>“{session.said}”</div>
      {s?.read && (
        <div style={{ marginTop: 3 }}>
          <Rich text={s.read} />
        </div>
      )}
    </div>
  );
}
