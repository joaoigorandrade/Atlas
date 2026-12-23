"use client";

// One question of the paper. Asked open-ended first, like every question in
// the app: the learner's own words are judged onto the option they mean, and
// the choices are one toggle away. Nothing says right or wrong here — a mock
// exam shows the key at the end, the way the real one does.

import { useEffect, useRef, useState } from "react";
import type { ExamQuestion } from "@/lib/curriculum";
import { AnswerModeToggle, OpenAnswer, type AnswerMode } from "@/components/OpenAnswer";
import Button from "@/components/ui/Button";
import Meter from "@/components/ui/Meter";
import Plate from "@/components/ui/Plate";
import Choice from "@/components/session/parts/Choice";
import Rich from "@/components/Rich";
import { color, figures, type } from "@/lib/theme";
import { useT } from "@/lib/i18n";
import { InkDots } from "@/components/Pending";

const STRINGS = {
  en: {
    of: (a: number, b: number) => `Question ${a} of ${b}`,
    placeholder: "Your answer, in your own words",
    submit: "Record answer →",
    readAs: "We read that as",
    yourChoice: "Your choice",
    noMatch: "None of the choices: this will count as a miss.",
    next: "Next question →",
    waiting: "Writing the next question…",
    finish: "Finish exam →",
    previous: "← Previous",
    change: "Change answer",
  },
  "pt-BR": {
    of: (a: number, b: number) => `Questão ${a} de ${b}`,
    placeholder: "Sua resposta, com suas palavras",
    submit: "Registrar resposta →",
    readAs: "Entendemos como",
    yourChoice: "Sua escolha",
    noMatch: "Nenhuma das alternativas: vai contar como erro.",
    next: "Próxima questão →",
    waiting: "Escrevendo a próxima questão…",
    finish: "Terminar simulado →",
    previous: "← Anterior",
    change: "Mudar resposta",
  },
} as const;

const LETTERS = ["A", "B", "C", "D"];

export default function ExamQuestionCard({
  topic,
  conceptLabel,
  question,
  index,
  total,
  pick,
  written,
  waiting,
  accent,
  onPick,
  onNext,
  onBack,
}: {
  topic: string;
  conceptLabel?: string;
  question: ExamQuestion;
  index: number;
  total: number;
  /** The option recorded for this question, -1 for no match, undefined if unanswered. */
  pick: number | undefined;
  /** What the learner wrote, when the pick came from their own words. */
  written: string | undefined;
  /** The next question is still being written — "next" has to wait for it. */
  waiting: boolean;
  accent: string;
  /** Records an answer on the question with this id — addressed by id, since
   *  an own-words answer is read after the learner may have moved on. */
  onPick: (id: string, choice: number, text?: string) => void;
  onNext: () => void;
  onBack: () => void;
}) {
  const t = useT(STRINGS);
  // Kept across questions: a learner who switched to the choices meant it.
  const [mode, setMode] = useState<AnswerMode>("open");
  // An own-words answer is recorded, then shown as the option it was read as;
  // "Change answer" reopens the box on their draft, without losing the pick.
  const [rewriting, setRewriting] = useState(false);
  // Which question is on screen now, for a judged answer that comes back late.
  const current = useRef(question.id);
  useEffect(() => {
    current.current = question.id;
    setRewriting(false);
  }, [question.id]);
  const last = index + 1 >= total;
  const showOpen = mode === "open" && (pick === undefined || rewriting);
  const switchMode = (m: AnswerMode) => (setMode(m), setRewriting(false));

  return (
    <>
      <div style={{ marginBottom: 28 }}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "baseline",
            gap: 14,
            marginBottom: 9,
          }}
        >
          <span
            style={{
              ...type.body,
              ...figures,
              color: color.inkMuted,
              whiteSpace: "nowrap",
            }}
          >
            {t.of(index + 1, total)}
          </span>
          {conceptLabel && (
            <span
              style={{
                ...type.note,
                fontStyle: "italic",
                textAlign: "right",
                color: color.inkFaint,
              }}
            >
              {conceptLabel}
            </span>
          )}
        </div>
        <Meter
          value={(index + (pick === undefined ? 0 : 1)) / total}
          ink={accent}
          height={3}
          label={t.of(index + 1, total)}
        />
      </div>

      <Plate raised style={{ padding: "clamp(22px, 4vw, 34px) clamp(18px, 4vw, 36px)" }}>
        <div
          data-testid="exam-question"
          style={{ ...type.lead, fontSize: 21, lineHeight: 1.45, textWrap: "pretty" }}
        >
          <Rich text={question.q} />
        </div>
        <div style={{ margin: "20px 0 14px" }}>
          <AnswerModeToggle mode={mode} onMode={switchMode} />
        </div>

        {showOpen ? (
          <OpenAnswer
            // A fresh box per question: a draft must not carry over to the next.
            key={question.id}
            topic={topic}
            nodeLabel={conceptLabel}
            question={question.q}
            options={question.opts}
            placeholder={t.placeholder}
            submitLabel={t.submit}
            initialText={written}
            onResolve={(i, _read, text) => {
              // Recorded on the question it answers, wherever the learner is now.
              onPick(question.id, i, text);
              if (current.current === question.id) setRewriting(false);
            }}
          />
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 9 }}>
            {mode === "open" && written && (
              <div style={{ ...type.body, fontStyle: "italic", color: color.inkMuted }}>
                “{written}”
              </div>
            )}
            {mode === "open" && (
              <div style={{ ...type.body, color: color.inkMuted }}>
                {pick === -1 ? t.noMatch : written ? t.readAs : t.yourChoice}
              </div>
            )}
            {question.opts.map((opt, i) => {
              const chosen = pick === i;
              // In own-words mode only the option their answer was read as shows.
              if (mode === "open" && !chosen) return null;
              return (
                <Choice
                  key={i}
                  tone={chosen ? "chosen" : "idle"}
                  letter={LETTERS[i]}
                  data-testid={`action-pick-${i}`}
                  aria-pressed={chosen}
                  onClick={() => {
                    if (mode !== "choices") return;
                    setRewriting(false);
                    onPick(question.id, i);
                  }}
                >
                  <Rich text={opt} />
                </Choice>
              );
            })}
            {mode === "open" && (
              <Button
                variant="quiet"
                data-testid="action-exam-change"
                onClick={() => setRewriting(true)}
                style={{ alignSelf: "flex-start" }}
              >
                {t.change}
              </Button>
            )}
          </div>
        )}
      </Plate>

      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 14,
          marginTop: 22,
        }}
      >
        {index > 0 ? (
          <Button variant="quiet" data-testid="action-exam-back" onClick={onBack}>
            {t.previous}
          </Button>
        ) : (
          <span />
        )}
        <Button
          data-testid="action-exam-next"
          full={false}
          // Until the question is answered, recording the answer is the move.
          variant={pick === undefined || rewriting ? "quiet" : "primary"}
          disabled={pick === undefined || rewriting || waiting}
          onClick={onNext}
        >
          {waiting ? (
            <>
              <InkDots size={3.5} /> {t.waiting}
            </>
          ) : last ? (
            t.finish
          ) : (
            t.next
          )}
        </Button>
      </div>
    </>
  );
}
