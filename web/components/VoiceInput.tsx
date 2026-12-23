"use client";

// The shared mic. Every phase asks the learner to write;
// this is the one control that lets them speak instead, and it renders the
// same way on all of them.
//
// It appends — speaking never replaces what's already typed — and it returns
// null wherever the browser can't dictate or the learner has voice off, which
// is what makes the fallback free at every call site.

import { useEffect, useRef } from "react";
import { appendTranscript, useDictation, useVoicePrefs } from "@/lib/speech";
import { color, type } from "@/lib/theme";
import { useLanguage, useT } from "@/lib/i18n";

const STRINGS = {
  en: {
    start: "Speak your answer",
    starting: "Opening the mic…",
    listening: "Listening — tap to stop",
    stopLabel: "Stop dictation",
    startLabel: "Start dictation",
    errors: {
      permission: "Mic blocked — allow it in your browser.",
      "no-speech": "Didn’t catch anything — try again.",
      "no-mic": "No microphone found.",
      unknown: "Dictation stopped — try again.",
    },
  },
  "pt-BR": {
    start: "Fale sua resposta",
    starting: "Abrindo o microfone…",
    listening: "Ouvindo — toque para parar",
    stopLabel: "Parar ditado",
    startLabel: "Começar ditado",
    errors: {
      permission: "Microfone bloqueado — libere no navegador.",
      "no-speech": "Não captei nada — tente de novo.",
      "no-mic": "Nenhum microfone encontrado.",
      unknown: "O ditado parou — tente de novo.",
    },
  },
} as const;

function MicGlyph({ tint }: { tint: string }) {
  return (
    <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <rect x="5.6" y="1.6" width="4.8" height="8" rx="2.4" fill={tint} />
      <path
        d="M3.4 7.4v0.8a4.6 4.6 0 0 0 9.2 0v-0.8"
        stroke={tint}
        strokeWidth="1.3"
        strokeLinecap="round"
      />
      <path d="M8 12.8v1.8" stroke={tint} strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  );
}

/** The mic in an answer box's foot: finalized speech is appended to `value`.
 *  Silent until used — its name is on the button — then one quiet line beside
 *  it says it is listening, and carries the not-yet-final words as they come. */
export function MicButton({
  value,
  onChange,
  disabled = false,
  speech,
  onConfidence,
}: {
  value: string;
  onChange: (next: string) => void;
  disabled?: boolean;
  /** Dictate in this BCP-47 language instead of the interface one (W1.1). */
  speech?: string;
  /** Each finalized segment's recognizer confidence, where it reports one. */
  onConfidence?: (confidence: number) => void;
}) {
  const t = useT(STRINGS);
  const { language } = useLanguage();
  const { dictation } = useVoicePrefs();

  // The engine's callback fires long after the render that installed it; the
  // ref keeps it appending to what's in the box *now*, not what was there
  // when the learner started talking.
  const valueRef = useRef(value);
  useEffect(() => {
    valueRef.current = value;
  }, [value]);

  const { supported, listening, starting, interim, error, toggle, stop } = useDictation({
    language,
    speech,
    onFinal: (text, confidence) => {
      onChange(appendTranscript(valueRef.current, text));
      if (confidence !== undefined) onConfidence?.(confidence);
    },
  });

  // The box going busy (judging, submitted) closes the mic with it.
  useEffect(() => {
    if (disabled) stop();
  }, [disabled, stop]);

  if (!supported || !dictation) return null;

  const status = error
    ? t.errors[error]
    : starting
      ? t.starting
      : listening
        ? t.listening
        : null;

  const label = listening ? t.stopLabel : t.startLabel;
  return (
    <>
      <button
        className="at-press"
        type="button"
        onClick={toggle}
        disabled={disabled}
        aria-pressed={listening}
        aria-label={label}
        title={listening ? t.stopLabel : t.start}
        style={{
          flex: "0 0 auto",
          width: 34,
          height: 34,
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          borderRadius: "50%",
          border: "none",
          background: listening ? color.rubric : "rgba(var(--ink),.055)",
          cursor: disabled ? "default" : "pointer",
          opacity: disabled ? 0.45 : 1,
          padding: 0,
          animation:
            starting || listening ? "breathe 1.6s ease-in-out infinite" : undefined,
        }}
      >
        <MicGlyph tint={listening ? color.card : color.inkMuted} />
      </button>
      {status && (
        <span
          role="status"
          style={{
            ...type.note,
            minWidth: 0,
            flex: "0 1 auto",
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
            fontStyle: "italic",
            color: error ? color.amberInk : color.inkMuted,
          }}
        >
          {(listening && interim) || status}
        </span>
      )}
    </>
  );
}
