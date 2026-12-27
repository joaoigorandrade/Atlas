"use client";

import type { CardExplanation } from "@/lib/cardExplain";
import {
  reviewGrades,
  reviewTypeMeta,
  type ReviewCard,
  type ReviewGrade,
  type RetainSession,
} from "@/lib/curriculum";
import {
  alpha,
  asText,
  color,
  elevation,
  figures,
  font,
  kicker,
  motion,
  radius,
  type as scale,
} from "@/lib/theme";
import { useLanguage, useT } from "@/lib/i18n";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { useAnnounce } from "@/lib/announce";

import Rich from "@/components/Rich";
import Button from "@/components/ui/Button";
import { plateStyle } from "@/components/ui/Plate";
import TurnOver from "@/components/session/retain/TurnOver";
import { Question } from "@/components/session/retain/Question";
import { CardAnswer, Suggestion } from "@/components/session/retain/CardAnswer";
import { STRINGS } from "@/components/session/retainCopy";
import CardAside from "@/components/session/retain/CardAside";

// The aside borrows Connect's violet, for its kicker alone.
const ASIDE_ACCENT = asText(color.phaseConnect);

/** One review card, laid out the way Anki lays one out: the question stays
 *  where it is, the answer arrives beneath a rule (a cloze fills its blank in
 *  place), and the four grade buttons sit at the foot with the interval each
 *  would schedule written above its name. No flip and no toss — a grade is
 *  committed the instant it is pressed, so leaving the screen can't drop one.
 *
 *  Keyboard, as in Anki: space or Enter shows the answer (1–3 shows it with a
 *  confidence rating), then 1–4 grades and space or Enter is Good. E opens the
 *  aside; Enter continues past a miss. Held keys don't repeat into a grade. */
export default function ActiveCard({
  card,
  session,
  topic,
  nodeLabel,
  compact,
  onFlip,
  onGrade,
  onToggleAside,
  onExplained,
  onReteach,
  onContinue,
}: {
  card: ReviewCard;
  session: RetainSession;
  nodeLabel: string;
  topic: string; // the aside explains the card within it
  /** Phone width: tighter margins, no keycaps (there is no keyboard). */
  compact: boolean;
  /** Show the answer — with the confidence tap that showed it, if any, and
   *  the answer written before it (W4.3). */
  onFlip: (sure?: number, said?: string) => void;
  onGrade: (grade: ReviewGrade) => void;
  onToggleAside: () => void;
  onExplained?: (cardId: string, explain: CardExplanation) => void;
  onReteach: () => void;
  onContinue: () => void;
}) {
  const t = useT(STRINGS);
  const { language } = useLanguage();
  const type = reviewTypeMeta(card.type, language);
  const grades = reviewGrades(language);
  const isQuestion = session.stage === "question";
  const revealed = session.stage === "reveal" || session.stage === "aside";
  const failed = session.stage === "failed";
  const shown = revealed || failed;
  // A double-click on a grade lands its second press where the next card's
  // "show the answer" now is: a pointer waits a moment after a deal.
  const settled = useRef(false);
  useEffect(() => {
    settled.current = false;
    const timer = setTimeout(() => (settled.current = true), 300);
    return () => clearTimeout(timer);
  }, [card.id, session.idx]);
  const flipByHand = (sure?: number) => {
    if (settled.current) onFlip(sure, said);
  };
  // The answer written before showing — one per dealt card.
  const [said, setSaid] = useState("");
  useEffect(() => setSaid(""), [card.id, session.idx]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // A held key repeats; without this, holding "1" showed the answer and
      // then graded the card Again on the next repeat.
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      const el = e.target as HTMLElement | null;
      if (el && /^(INPUT|TEXTAREA)$/.test(el.tagName)) return;
      // `preventDefault` also cancels a focused button's own space/Enter
      // click, so one key is one action.
      const pick = (fn: () => void) => {
        e.preventDefault();
        fn();
      };
      if (isQuestion && (e.key === " " || e.key === "Enter"))
        pick(() => onFlip(undefined, said));
      else if (isQuestion && /^[123]$/.test(e.key))
        pick(() => onFlip(Number(e.key) - 1, said));
      else if (revealed && /^[1234]$/.test(e.key))
        pick(() => onGrade(grades[Number(e.key) - 1].key));
      else if (revealed && (e.key === " " || e.key === "Enter"))
        pick(() => onGrade("good"));
      else if (revealed && e.key.toLowerCase() === "e") pick(onToggleAside);
      else if (failed && (e.key === " " || e.key === "Enter")) pick(onContinue);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [
    isQuestion,
    revealed,
    failed,
    grades,
    onGrade,
    onFlip,
    onToggleAside,
    onContinue,
    said,
  ]);

  useAnnounce(shown ? [card.answer, card.back].filter(Boolean).join(". ") : null);

  const pad = compact ? 18 : 40;
  const qSize = compact ? 22 : 28;
  const showBack = !card.cloze || card.back.trim() !== (card.answer ?? "").trim();
  const answerIn = { animation: `fadeUp .28s ${motion.ease.enter} both` };

  return (
    <>
      <div
        // Keyed by slot, not card: a card dealt again later in the pass has
        // the same id, and must arrive question-side like any other deal.
        key={`${card.id}-${session.idx}`}
        style={{
          ...plateStyle,
          position: "relative",
          borderRadius: radius.card + 2,
          boxShadow: elevation.raised,
          overflow: "hidden",
          animation: failed
            ? `nudge .42s ${motion.ease.standard} both`
            : `dealIn .32s ${motion.ease.enter} both`,
        }}
      >
        <div
          style={{
            ...kicker(12, "0.1em", asText(type.color)),
            textAlign: "center",
            padding: `${compact ? 20 : 26}px ${pad}px 0`,
          }}
        >
          {type.label}
        </div>

        {/* The card itself — question on top, the answer under a rule. */}
        <div
          data-testid="card-body"
          style={{
            padding: `${compact ? 18 : 24}px ${pad}px ${compact ? 26 : 36}px`,
            textAlign: "center",
            minHeight: compact ? 168 : 218,
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
            textWrap: "balance",
          }}
        >
          <Question card={card} filled={shown} size={qSize} />
          {shown && showBack && (
            <div style={answerIn}>
              <hr
                style={{
                  border: "none",
                  borderTop: `1px solid ${color.hairlineStrong}`,
                  margin: `${compact ? 20 : 26}px auto`,
                  width: 132,
                }}
              />
              <div
                data-testid="card-back"
                style={{
                  fontFamily: font.serif,
                  fontSize: card.cloze ? qSize - 6 : qSize - 4,
                  lineHeight: 1.5,
                  color: card.cloze ? color.inkSoft : color.ink,
                }}
              >
                <Rich text={card.back} />
              </div>
            </div>
          )}
          {revealed && (
            <div style={{ ...answerIn, marginTop: 20 }}>
              <button
                className="at-press ses-link"
                onClick={onToggleAside}
                aria-expanded={session.stage === "aside"}
                style={{ fontStyle: "italic" }}
              >
                {t.explainAside} <kbd className="ses-key">{t.asideKey}</kbd>
              </button>
              {session.stage === "aside" && (
                <div style={{ textAlign: "left", textWrap: "pretty" }}>
                  <CardAside
                    {...{ card, topic, nodeLabel, onExplained, accent: ASIDE_ACCENT }}
                  />
                </div>
              )}
            </div>
          )}
        </div>

        {/* The foot: the ways to show the answer until it's shown, then the
            four grades. */}
        {isQuestion && (
          <div style={{ padding: `0 ${pad}px ${compact ? 18 : 30}px` }}>
            {card.type !== "why" && <CardAnswer value={said} onChange={setSaid} />}
            <div
              style={{
                ...scale.note,
                fontStyle: "italic",
                textAlign: "center",
                color: color.inkMuted,
                marginBottom: 10,
              }}
            >
              {t.showAnswer}
            </div>
            <TurnOver onFlip={flipByHand} />
          </div>
        )}

        {revealed && (
          <div style={answerIn}>
            <Suggestion session={session} />
            {/* Anki's answer bar: interval over the name, worst to best. The
                judged answer's suggestion is ringed (W4.3), never pressed. */}
            <div style={{ display: "flex", borderTop: `1px solid ${color.hairline}` }}>
              {grades.map((g, i) => (
                <button
                  className="rt-grade"
                  key={g.key}
                  data-testid={`action-grade-${g.key}`}
                  onClick={() => onGrade(g.key)}
                  style={
                    {
                      "--g-wash": `${alpha(g.color, 14)}`,
                      flex: 1,
                      minWidth: 0,
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "center",
                      gap: 4,
                      padding: compact ? "13px 2px 14px" : "15px 8px 14px",
                      cursor: "pointer",
                      border: "none",
                      borderLeft: i ? `1px solid ${color.hairline}` : "none",
                      boxShadow:
                        session.suggest?.grade === g.key
                          ? `inset 0 0 0 2px ${g.color}`
                          : undefined,
                    } as CSSProperties
                  }
                >
                  <span
                    style={{
                      ...figures,
                      fontSize: compact ? 13 : 14,
                      color: color.inkFaint,
                      whiteSpace: "nowrap",
                    }}
                  >
                    {card.fsrs?.[g.key] ?? " "}
                  </span>
                  <span
                    style={{
                      fontFamily: font.serif,
                      fontSize: compact ? 17 : 19,
                      fontWeight: 600,
                      color: asText(g.color),
                      whiteSpace: "nowrap",
                    }}
                  >
                    {g.label}
                  </span>
                  <kbd className="ses-key">{i + 1}</kbd>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Failed — the alive-loop: instant re-explain, then the map write-back. */}
      {failed && (
        <div style={{ marginTop: 30, animation: "fadeUp .3s both" }}>
          <div style={kicker(12, "0.1em")}>{t.failedReexplainLead}</div>
          <div style={{ ...scale.lead, textWrap: "pretty", margin: "6px 0 24px" }}>
            <Rich text={card.reExplain} />
          </div>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "12px 22px",
              flexWrap: "wrap",
            }}
          >
            <Button full={false} data-testid="action-continue" onClick={onContinue}>
              {t.scheduleReteach}
            </Button>
            <Button variant="quiet" onClick={onReteach}>
              {t.reteachNow}
            </Button>
          </div>
        </div>
      )}
    </>
  );
}
