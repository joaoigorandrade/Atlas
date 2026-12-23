"use client";

// The mock exam sheet: setup → the paper, one question at a time → the result.
// Presentational — the session lives in `useExam`.

import { useEffect, useMemo, useRef } from "react";
import {
  examScore,
  examTotal,
  examWaiting,
  isCore,
  previousAttempt,
} from "@/lib/curriculum";
import type { ExamState } from "@/components/atlas/useExam";
import Sheet from "@/components/Sheet";
import Masthead from "@/components/ui/Masthead";
import ExamSetup from "@/components/session/exam/ExamSetup";
import ExamQuestionCard from "@/components/session/exam/ExamQuestionCard";
import ExamResults from "@/components/session/exam/ExamResults";
import ExamHistory from "@/components/session/exam/ExamHistory";
import { asText, color, figures, measure, type } from "@/lib/theme";
import { useT } from "@/lib/i18n";

const STRINGS = {
  en: {
    back: "← Map",
    kicker: "Mock exam",
    answered: (a: number, n: number) => `${a}/${n} answered`,
    short: (n: number) =>
      `The rest of this paper didn't come through: it is ${n} questions long.`,
  },
  "pt-BR": {
    back: "← Mapa",
    kicker: "Simulado",
    answered: (a: number, n: number) => `${a}/${n} respondidas`,
    short: (n: number) => `O resto desta prova não chegou: ela tem ${n} questões.`,
  },
} as const;

/** The exam's ink: gilt, the colour of a seal on a finished map. */
const ACCENT = color.gilt;

export default function ExamView({
  exam,
  onExit,
  onOpenNode,
}: {
  exam: ExamState;
  onExit: () => void;
  /** Leave for the map with this concept selected. */
  onOpenNode: (nodeId: string) => void;
}) {
  const t = useT(STRINGS);
  const { session, topic, graph } = exam;
  const labels = useMemo(
    () => new Map(graph.nodes.map((n) => [n.id, n.label] as const)),
    [graph.nodes],
  );
  const labelOf = (id: string) => labels.get(id) ?? id;
  // Every concept the paper may draw on: the map less its repairs.
  const concepts =
    graph.nodes.filter((n) => !n.gap && isCore(n)).length || graph.nodes.length;
  const question = session.questions[session.index];
  const total = examTotal(session);
  // Each question, and the result, starts at the top of its own page.
  const page = useRef<HTMLDivElement>(null);
  useEffect(() => {
    page.current?.scrollTo(0, 0);
  }, [session.stage, session.index]);
  const answered = session.questions.filter(
    (q) => session.picks[q.id] !== undefined,
  ).length;

  return (
    <Sheet data-testid="screen-exam" aria-label={t.kicker}>
      <Masthead
        back={t.back}
        onBack={onExit}
        backTestId="action-exit"
        kicker={t.kicker}
        accent={asText(ACCENT)}
        title={topic}
        meta={
          session.stage === "taking" ? (
            <span style={{ ...type.note, ...figures, color: color.inkMuted }}>
              {t.answered(answered, total)}
            </span>
          ) : undefined
        }
      />
      <div className="ses-scroll" ref={page}>
        <div className="ses-page" style={{ maxWidth: measure }}>
          {(session.stage === "setup" || session.stage === "writing") && (
            <div style={{ display: "flex", flexDirection: "column", gap: 26 }}>
              <div>
                <ExamSetup
                  concepts={concepts}
                  count={session.count}
                  difficulty={session.difficulty}
                  writing={session.stage === "writing"}
                  error={session.error}
                  onConfigure={exam.configure}
                  onStart={() => exam.start(session.count, session.difficulty)}
                />
              </div>
              <ExamHistory attempts={exam.attempts} />
            </div>
          )}
          {session.stage === "taking" && session.error === "short" && (
            <div
              data-testid="exam-short"
              style={{ ...type.body, marginBottom: 18, color: color.amberInk }}
            >
              {t.short(session.questions.length)}
            </div>
          )}
          {session.stage === "taking" && question && (
            <ExamQuestionCard
              topic={topic}
              conceptLabel={labelOf(question.nodeId)}
              question={question}
              index={session.index}
              total={total}
              pick={session.picks[question.id]}
              written={session.written[question.id]}
              waiting={examWaiting(session)}
              accent={ACCENT}
              onPick={exam.pick}
              onNext={exam.next}
              onBack={exam.back}
            />
          )}
          {session.stage === "done" && (
            <ExamResults
              score={examScore(session.questions, session.picks)}
              questions={session.questions}
              picks={session.picks}
              written={session.written}
              previous={previousAttempt(exam.attempts, session.paperId)}
              labelOf={labelOf}
              onOpenNode={onOpenNode}
              onRetake={() => exam.start(session.count, session.difficulty)}
              onSetup={exam.toSetup}
              onExit={onExit}
            />
          )}
        </div>
      </div>
    </Sheet>
  );
}
