"use client";

// The exam's first page: how many questions, how hard. Nothing is written
// until the learner presses start, so changing their mind costs nothing.

import {
  EXAM_DIFFICULTIES,
  EXAM_SIZES,
  type ExamDifficulty,
  type ExamError,
  type ExamSize,
} from "@/lib/curriculum";
import Button from "@/components/ui/Button";
import Plate from "@/components/ui/Plate";
import Segmented from "@/components/ui/Segmented";
import { InkDots } from "@/components/Pending";
import { color, figures, kicker, type } from "@/lib/theme";
import { useT } from "@/lib/i18n";

const STRINGS = {
  en: {
    title: "Mock exam",
    lede: (concepts: number) =>
      `Every concept on this map is mastered. Sit a paper across all ${concepts} of them: answer in your own words or pick from the choices, and see the key only at the end.`,
    questions: "Questions",
    difficulty: "Difficulty",
    levels: { easy: "Easy", medium: "Medium", hard: "Hard" },
    levelNotes: {
      easy: "Recognition: what each concept is and when it applies.",
      medium: "Application: short cases to work each concept on.",
      hard: "Exam-grade: multi-step, unfamiliar cases, concepts combined.",
    },
    minutes: (min: number) => `About ${min} min`,
    start: "Write my exam →",
    writing: "Writing your paper…",
    failed: "That paper didn't come through. Try again.",
    empty: "That paper came back with no questions. Try again.",
  },
  "pt-BR": {
    title: "Simulado",
    lede: (concepts: number) =>
      `Todos os conceitos deste mapa estão dominados. Faça uma prova sobre os ${concepts}: responda com suas palavras ou escolha entre as alternativas, e veja o gabarito só no fim.`,
    questions: "Questões",
    difficulty: "Dificuldade",
    levels: { easy: "Fácil", medium: "Média", hard: "Difícil" },
    levelNotes: {
      easy: "Reconhecimento: o que é cada conceito e quando se aplica.",
      medium: "Aplicação: casos curtos para trabalhar cada conceito.",
      hard: "Nível de prova: vários passos, casos novos, conceitos combinados.",
    },
    minutes: (min: number) => `Cerca de ${min} min`,
    start: "Gerar meu simulado →",
    writing: "Escrevendo sua prova…",
    failed: "A prova não chegou. Tente de novo.",
    empty: "A prova veio sem questões. Tente de novo.",
  },
} as const;

/** Minutes a question takes, by difficulty — the estimate under the button. */
const MIN_PER_QUESTION: Record<ExamDifficulty, number> = {
  easy: 0.75,
  medium: 1.5,
  hard: 2.5,
};

export default function ExamSetup({
  concepts,
  count,
  difficulty,
  writing,
  error,
  onConfigure,
  onStart,
}: {
  concepts: number;
  count: ExamSize;
  difficulty: ExamDifficulty;
  writing: boolean;
  /** Why the last paper did not come — shown under the start button. */
  error?: ExamError;
  onConfigure: (patch: { count?: ExamSize; difficulty?: ExamDifficulty }) => void;
  onStart: () => void;
}) {
  const t = useT(STRINGS);
  // A short paper is sat, not retried — only a paper that never came is news here.
  const failed = error === "write" || error === "empty";
  return (
    <>
      <header style={{ textAlign: "center", marginBottom: 34 }}>
        <h1 style={{ ...type.display, fontWeight: 400, margin: 0 }}>{t.title}</h1>
        <p
          style={{
            ...type.lead,
            textWrap: "pretty",
            margin: "12px auto 0",
            maxWidth: 560,
            color: color.inkMuted,
          }}
        >
          {t.lede(concepts)}
        </p>
      </header>
      <Plate raised style={{ padding: "clamp(22px, 4vw, 34px)" }}>
        {/* Nothing here can change the paper once it is being written. */}
        <div className="ses-figs" inert={writing}>
          <div style={{ ...kicker(12, "0.1em"), marginBottom: 9 }}>{t.questions}</div>
          <Segmented
            full
            label={t.questions}
            value={count}
            options={EXAM_SIZES.map((n) => ({ value: n, label: String(n) }))}
            onChange={(n) => onConfigure({ count: n })}
            testId={(n) => `action-exam-size-${n}`}
          />
        </div>
        <div style={{ marginTop: 24, opacity: writing ? 0.55 : 1 }} inert={writing}>
          <div style={{ ...kicker(12, "0.1em"), marginBottom: 9 }}>{t.difficulty}</div>
          <Segmented
            full
            label={t.difficulty}
            value={difficulty}
            options={EXAM_DIFFICULTIES.map((d) => ({ value: d, label: t.levels[d] }))}
            onChange={(d) => onConfigure({ difficulty: d })}
            testId={(d) => `action-exam-difficulty-${d}`}
          />
          <p
            style={{
              ...type.body,
              lineHeight: 1.45,
              margin: "12px 2px 0",
              color: color.inkMuted,
              minHeight: "2.9em",
            }}
          >
            {t.levelNotes[difficulty]}
          </p>
        </div>

        <div style={{ marginTop: 18 }}>
          <Button data-testid="action-exam-start" disabled={writing} onClick={onStart}>
            {writing ? (
              <>
                <InkDots size={4} /> {t.writing}
              </>
            ) : (
              t.start
            )}
          </Button>
          <div
            role={failed ? "alert" : undefined}
            style={{
              ...type.note,
              ...figures,
              marginTop: 12,
              textAlign: "center",
              color: failed ? color.dangerInk : color.inkFaint,
            }}
          >
            {failed
              ? error === "empty"
                ? t.empty
                : t.failed
              : t.minutes(Math.max(1, Math.round(count * MIN_PER_QUESTION[difficulty])))}
          </div>
        </div>
      </Plate>
    </>
  );
}
