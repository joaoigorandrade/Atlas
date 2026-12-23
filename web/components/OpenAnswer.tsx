"use client";

// Every question in Atlas is asked open-ended first. The surfaces that also
// have a closed form (placement, the Consume hook, the Feynman fix pass)
// render <AnswerModeToggle> beside the question and start in "open": the
// learner writes in their own words, the judge maps that answer onto the
// option index the closed path already keys on, so nothing downstream changes.

import { useState } from "react";
import Composer from "@/components/session/parts/Composer";
import Segmented from "@/components/ui/Segmented";
import { fetchJudgeChoice } from "@/lib/api";
import { color, type } from "@/lib/theme";
import { useLanguage, useT } from "@/lib/i18n";

export type AnswerMode = "open" | "choices";

const TOGGLE_STRINGS = {
  en: { open: "Own words", choices: "Choices", label: "How to answer" },
  "pt-BR": { open: "Suas palavras", choices: "Alternativas", label: "Como responder" },
} as const;

const ANSWER_STRINGS = {
  en: {
    placeholder: "Answer in your own words…",
    reading: "Reading your answer…",
    submitLabel: "Submit answer →",
    errorSuffix: " — try again, or switch to Choices.",
    hint: "⌘↵ to submit",
  },
  "pt-BR": {
    placeholder: "Responda com suas próprias palavras…",
    reading: "Lendo sua resposta…",
    submitLabel: "Enviar resposta →",
    errorSuffix: " — tente de novo, ou mude para Alternativas.",
    hint: "⌘↵ para enviar",
  },
} as const;

export function AnswerModeToggle({
  mode,
  onMode,
}: {
  mode: AnswerMode;
  onMode: (m: AnswerMode) => void;
}) {
  const t = useT(TOGGLE_STRINGS);
  return (
    <Segmented
      label={t.label}
      value={mode}
      options={[
        { value: "open", label: t.open },
        { value: "choices", label: t.choices },
      ]}
      onChange={onMode}
      testId={(m) => `action-mode-${m}`}
    />
  );
}

/** The open-ended answer box: types, judges, resolves to an option index. */
export function OpenAnswer({
  topic,
  nodeLabel,
  question,
  options,
  onResolve,
  placeholder,
  rows = 3,
  submitLabel,
  initialText = "",
}: {
  topic: string;
  nodeLabel?: string;
  question: string;
  /** The closed-form labels the answer is mapped onto. */
  options: string[];
  /** Called with the matched option index, the judge's one-line read, and
   *  the answer exactly as it was judged. */
  onResolve: (index: number, response: string, answer: string) => void;
  placeholder?: string;
  rows?: number;
  submitLabel?: string;
  /** A draft to open with — an earlier answer being changed. */
  initialText?: string;
}) {
  const t = useT(ANSWER_STRINGS);
  const { language } = useLanguage();
  const [text, setText] = useState(initialText);
  const [judging, setJudging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = () => {
    const answer = text.trim();
    if (!answer || judging) return;
    setJudging(true);
    setError(null);
    fetchJudgeChoice({ topic, nodeLabel, question, options, answer, language })
      .then((j) => onResolve(j.index, j.response, answer))
      .catch((e: Error) => setError(e.message))
      .finally(() => setJudging(false));
  };

  return (
    <>
      <Composer
        value={text}
        onChange={setText}
        rows={rows}
        busy={judging}
        busyLabel={t.reading}
        placeholder={placeholder ?? t.placeholder}
        hint={t.hint}
        submit={{ label: submitLabel ?? t.submitLabel, onSubmit: submit }}
      />
      {error && (
        <div role="alert" style={{ ...type.note, marginTop: 10, color: color.amberInk }}>
          {error}
          {t.errorSuffix}
        </div>
      )}
    </>
  );
}
