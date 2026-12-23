"use client";

// The key: the questions missed, in full and grouped by what each one tested,
// then the ones answered right, each folded to its line. What went wrong is
// what a learner came to the results for.

import type { ReactNode } from "react";
import { spineBucket, type ExamQuestion } from "@/lib/curriculum";
import { VerdictMark } from "@/components/session/parts/Choice";
import Plate from "@/components/ui/Plate";
import Rich from "@/components/Rich";
import { color, figures, kicker, type } from "@/lib/theme";
import { useT } from "@/lib/i18n";

const STRINGS = {
  en: {
    missed: "What you missed",
    right: "What you got right",
    yours: "You chose",
    wrote: "You wrote",
    noAnswer: "No matching choice",
    answer: "Right answer",
    kinds: {
      K: "Ideas",
      C: "Applying it",
      E: "Edge cases",
      M: "Misconceptions",
      other: "Other",
    },
  },
  "pt-BR": {
    missed: "O que você errou",
    right: "O que você acertou",
    yours: "Você escolheu",
    wrote: "Você escreveu",
    noAnswer: "Nenhuma alternativa correspondente",
    answer: "Resposta certa",
    kinds: {
      K: "Ideias",
      C: "Aplicação",
      E: "Casos-limite",
      M: "Equívocos",
      other: "Outras",
    },
  },
} as const;

type Kind = keyof (typeof STRINGS)["en"]["kinds"];
const KINDS: readonly Kind[] = ["K", "C", "E", "M", "other"];
const kindOf = (q: ExamQuestion): Kind => (q.spine && spineBucket(q.spine)) || "other";

export default function AnswerKey({
  questions,
  picks,
  written,
  labelOf,
}: {
  questions: ExamQuestion[];
  picks: Record<string, number>;
  /** What the learner wrote, by question id, for answers in their own words. */
  written: Record<string, string>;
  labelOf: (nodeId: string) => string;
}) {
  const t = useT(STRINGS);
  const numbered = questions.map((q, i) => ({
    q,
    n: i + 1,
    right: picks[q.id] === q.correctIndex,
  }));
  const missed = numbered.filter((x) => !x.right);
  const right = numbered.filter((x) => x.right);
  // A paper whose questions name no kind is one plain list, with no heading
  // that would only say "Other".
  const kinds = KINDS.filter((k) => missed.some((x) => kindOf(x.q) === k));
  const grouped = kinds.some((k) => k !== "other");

  const work = (q: ExamQuestion, ok: boolean) => {
    const pick = picks[q.id];
    return (
      <div style={{ ...type.body, lineHeight: 1.5 }}>
        <dl style={{ margin: 0, display: "flex", flexDirection: "column", gap: 10 }}>
          {written[q.id] && (
            <Row head={t.wrote}>
              <em>“{written[q.id]}”</em>
            </Row>
          )}
          {!ok && (!written[q.id] || pick >= 0) && (
            <Row head={t.yours} mark={false}>
              {pick >= 0 ? <Rich text={q.opts[pick]} /> : t.noAnswer}
            </Row>
          )}
          <Row head={t.answer} mark>
            <Rich text={q.opts[q.correctIndex]} />
          </Row>
        </dl>
        <p style={{ margin: "14px 0 0", color: color.inkMuted, textWrap: "pretty" }}>
          <Rich text={q.explain} />
        </p>
      </div>
    );
  };

  return (
    <>
      {missed.length > 0 && (
        <section>
          <h2 style={{ ...type.title, fontWeight: 400, margin: "0 0 14px" }}>
            {t.missed}
          </h2>
          {kinds.map((k) => (
            <div key={k} style={{ marginBottom: 24 }}>
              {grouped && (
                <h3
                  style={{ ...kicker(12, "0.1em"), fontWeight: 400, margin: "0 0 9px" }}
                >
                  {t.kinds[k]}
                </h3>
              )}
              <div className="ses-column" style={{ gap: 12 }}>
                {missed
                  .filter((x) => kindOf(x.q) === k)
                  .map(({ q, n }) => (
                    <Plate
                      key={q.id}
                      style={{
                        padding: "clamp(18px, 3vw, 24px) clamp(18px, 3.4vw, 28px)",
                      }}
                    >
                      <div
                        style={{
                          ...type.note,
                          ...figures,
                          color: color.inkFaint,
                          marginBottom: 4,
                        }}
                      >
                        {n} · {labelOf(q.nodeId)}
                      </div>
                      <div
                        style={{
                          ...type.lead,
                          lineHeight: 1.42,
                          textWrap: "pretty",
                          marginBottom: 15,
                        }}
                      >
                        <Rich text={q.q} />
                      </div>
                      {work(q, false)}
                    </Plate>
                  ))}
              </div>
            </div>
          ))}
        </section>
      )}

      {right.length > 0 && (
        <section>
          <h2 style={{ ...type.heading, fontWeight: 400, margin: "0 0 6px" }}>
            {t.right}
          </h2>
          {right.map(({ q, n }) => (
            <details
              key={q.id}
              className="ses-fold"
              style={{ borderTop: `1px solid ${color.hairline}` }}
            >
              <summary>
                <VerdictMark right />
                <span style={{ ...figures, color: color.inkFaint }}>{n}</span>
                <span className="ses-fold-line">
                  <Rich text={q.q} />
                </span>
              </summary>
              <div style={{ padding: "2px 0 22px 27px" }}>{work(q, true)}</div>
            </details>
          ))}
        </section>
      )}
    </>
  );
}

function Row({
  head,
  mark,
  children,
}: {
  head: string;
  mark?: boolean;
  children: ReactNode;
}) {
  return (
    <div>
      <dt style={{ ...type.note, color: color.inkFaint }}>{head}</dt>
      <dd style={{ margin: 0, display: "flex", gap: 9, alignItems: "baseline" }}>
        {mark !== undefined && <VerdictMark right={mark} size={12} />}
        <span style={{ minWidth: 0, color: mark === false ? color.inkSoft : color.ink }}>
          {children}
        </span>
      </dd>
    </div>
  );
}
