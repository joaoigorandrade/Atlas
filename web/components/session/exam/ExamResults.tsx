"use client";

// The exam's last page: the score against its mark, the concepts it found weak,
// and the key.

import { useAnnounce } from "@/lib/announce";
import type { ExamAttempt, ExamQuestion, ExamScore } from "@/lib/curriculum";
import { EXAM_PASS_PCT, STATE_COLOR } from "@/lib/curriculum";
import Button from "@/components/ui/Button";
import Meter from "@/components/ui/Meter";
import AnswerKey from "./AnswerKey";
import { color, figures, font, kicker, type } from "@/lib/theme";
import { useT } from "@/lib/i18n";

const STRINGS = {
  en: {
    result: "Your result",
    score: (c: number, n: number) => `${c} of ${n} correct`,
    passed: "Passed. The map holds up under a paper, not only under its own phases.",
    notPassed: (pct: number) =>
      `Under the ${pct}% pass mark. Go back to the weakest concepts before the real thing.`,
    byConcept: "By concept, weakest first",
    open: "Open on the map",
    since: (delta: number, pct: number) =>
      delta === 0
        ? `Same as your last paper (${pct}%).`
        : `${delta > 0 ? "Up" : "Down"} ${Math.abs(delta)} points on your last paper (${pct}%).`,
    retake: "New paper, same settings",
    settings: "Change size or difficulty",
    exit: "Back to the map",
    filed: (n: number) =>
      n === 1
        ? "The question you missed is now a review card, due today."
        : `The ${n} questions you missed are now review cards, due today.`,
  },
  "pt-BR": {
    result: "Seu resultado",
    score: (c: number, n: number) => `${c} de ${n} corretas`,
    passed: "Aprovado. O mapa se sustenta numa prova, não só nas próprias fases.",
    notPassed: (pct: number) =>
      `Abaixo dos ${pct}% de aprovação. Volte aos conceitos mais fracos antes da prova de verdade.`,
    byConcept: "Por conceito, os mais fracos primeiro",
    open: "Abrir no mapa",
    since: (delta: number, pct: number) =>
      delta === 0
        ? `Igual à sua última prova (${pct}%).`
        : `${delta > 0 ? "Subiu" : "Caiu"} ${Math.abs(delta)} pontos desde a última prova (${pct}%).`,
    retake: "Nova prova, mesmas configurações",
    settings: "Mudar tamanho ou dificuldade",
    exit: "Voltar ao mapa",
    filed: (n: number) =>
      n === 1
        ? "A questão que você errou virou um cartão de revisão, para hoje."
        : `As ${n} questões que você errou viraram cartões de revisão, para hoje.`,
  },
} as const;

export default function ExamResults({
  score,
  questions,
  picks,
  written,
  previous,
  labelOf,
  onOpenNode,
  onRetake,
  onSetup,
  onExit,
}: {
  score: ExamScore;
  questions: ExamQuestion[];
  picks: Record<string, number>;
  /** What the learner wrote, by question id, for answers in their own words. */
  written: Record<string, string>;
  /** The paper finished before this one, to read the trend against. */
  previous?: ExamAttempt;
  labelOf: (nodeId: string) => string;
  onOpenNode: (nodeId: string) => void;
  onRetake: () => void;
  onSetup: () => void;
  onExit: () => void;
}) {
  const t = useT(STRINGS);
  useAnnounce(`${t.result}: ${score.pct}%. ${t.score(score.correct, score.total)}`, true);
  const aside = { ...type.body, color: color.inkMuted, margin: "4px 0 0" } as const;
  return (
    <div className="at-stagger ses-column" style={{ gap: 52 }}>
      <header data-testid="exam-result" style={{ textAlign: "center" }}>
        <h1 style={{ ...kicker(12, "0.14em"), fontWeight: 400, margin: 0 }}>
          {t.result}
        </h1>
        <div
          style={{
            ...figures,
            fontFamily: font.serif,
            fontSize: "clamp(76px, 13vw, 112px)",
            letterSpacing: "-0.03em",
            lineHeight: 1,
            margin: "8px 0 6px",
          }}
        >
          {score.pct}%
        </div>
        <div style={{ ...type.lead, ...figures }}>
          {t.score(score.correct, score.total)}
        </div>
        {/* The score against the mark it had to reach. */}
        <div style={{ position: "relative", maxWidth: 340, margin: "20px auto 24px" }}>
          <Meter
            value={score.pct / 100}
            ink={score.passed ? STATE_COLOR.mastered : STATE_COLOR.shaky}
            label={t.result}
          />
          <span
            aria-hidden
            style={{
              position: "absolute",
              left: `${EXAM_PASS_PCT}%`,
              top: -5,
              width: 1,
              height: 15,
              background: color.inkSoft,
            }}
          />
        </div>
        <p
          style={{
            ...type.lead,
            textWrap: "balance",
            margin: "0 auto",
            maxWidth: 500,
            color: color.inkSoft,
          }}
        >
          {score.passed ? t.passed : t.notPassed(EXAM_PASS_PCT)}
        </p>
        {previous && (
          <p data-testid="exam-trend" style={{ ...aside, ...figures, marginTop: 12 }}>
            {t.since(score.pct - previous.pct, previous.pct)}
          </p>
        )}
        {score.correct < score.total && (
          <p data-testid="exam-filed" style={{ ...aside, ...figures }}>
            {t.filed(score.total - score.correct)}
          </p>
        )}
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            justifyContent: "center",
            alignItems: "center",
            gap: "12px 26px",
            marginTop: 28,
          }}
        >
          <Button full={false} data-testid="action-exam-retake" onClick={onRetake}>
            {t.retake}
          </Button>
          <Button variant="quiet" data-testid="action-exam-setup" onClick={onSetup}>
            {t.settings}
          </Button>
        </div>
      </header>

      <section>
        <h2 style={{ ...type.title, fontWeight: 400, margin: "0 0 6px" }}>
          {t.byConcept}
        </h2>
        {score.byConcept.map((row, i) => {
          const share = row.correct / row.total;
          return (
            <div
              key={row.nodeId}
              className="ses-concept"
              style={{ borderTop: i ? `1px solid ${color.hairline}` : "none" }}
            >
              <span style={{ ...type.body, lineHeight: 1.35, flex: 1, minWidth: 0 }}>
                {labelOf(row.nodeId)}
              </span>
              {share < 1 && (
                <Button
                  variant="quiet"
                  data-testid={`action-exam-node-${row.nodeId}`}
                  onClick={() => onOpenNode(row.nodeId)}
                >
                  {t.open}
                </Button>
              )}
              <Meter
                value={share}
                ink={
                  share === 1
                    ? STATE_COLOR.mastered
                    : share >= 0.5
                      ? STATE_COLOR.shaky
                      : STATE_COLOR.gap
                }
                height={4}
                style={{ width: 72, flex: "0 0 auto" }}
              />
              <span
                style={{
                  ...type.body,
                  ...figures,
                  lineHeight: 1.35,
                  whiteSpace: "nowrap",
                }}
              >
                {row.correct}/{row.total}
              </span>
            </div>
          );
        })}
      </section>

      <AnswerKey
        questions={questions}
        picks={picks}
        written={written}
        labelOf={labelOf}
      />

      <div style={{ textAlign: "center" }}>
        <Button variant="quiet" data-testid="action-exam-exit" onClick={onExit}>
          {t.exit}
        </Button>
      </div>
    </div>
  );
}
