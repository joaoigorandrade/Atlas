"use client";

// The comprehension check that closes a section: asked in the learner's own
// words first (the judge maps them onto the options), answered once. A second
// pick after a wrong one was elimination, not comprehension — so a miss shows
// the right answer, is kept for the recap to name, and the reading goes on.
//
// The same card is also the pretest (W3.3): the check asked *before* its
// section, on screen at once, and never revealing the answer — a right guess
// passes the check, a miss opens the reading and the check waits at its end.
//
// A pretest answer is held for an ink bet before it counts (`INK_STAKES`): the
// confidence is placed on *this* answer, after it is given and before anything
// says whether it was right — the order that makes a confident miss the one
// that sticks.

import { BLUE, RIGHT, STRINGS, WRONG } from "./shared";
import { ConsumePrediction } from "@/lib/curriculum";
import { useT } from "@/lib/i18n";
import { asText, color, kicker, type } from "@/lib/theme";
import { useEffect, useRef, useState } from "react";
import { useAnnounce } from "@/lib/announce";
import Rich from "@/components/Rich";
import Plate from "@/components/ui/Plate";
import Choice, { VerdictMark } from "@/components/session/parts/Choice";
import ConfidenceGate from "@/components/session/parts/ConfidenceGate";
import { AnswerModeToggle, OpenAnswer, type AnswerMode } from "@/components/OpenAnswer";

export function SectionCheck({
  topic,
  nodeLabel,
  check,
  answer,
  onAnswer,
  pretest = false,
  guessMissed = false,
}: {
  topic: string;
  nodeLabel: string;
  check: ConsumePrediction;
  answer?: { oi: number; correct: boolean };
  /** `stake` is the ink bet — a pretest's answer only, an index into `INK_STAKES`. */
  onAnswer: (oi: number, correct: boolean, stake?: number) => void;
  /** Asked before the section is read: shown at once, answer never revealed. */
  pretest?: boolean;
  /** The pretest guess on this section missed — the hint says so. */
  guessMissed?: boolean;
}) {
  const [mode, setMode] = useState<AnswerMode>("open");
  const t = useT(STRINGS);
  const slot = useRef<HTMLDivElement>(null);
  // Answered before this mounted (re-render after a scroll away) → already in.
  const [revealed, setRevealed] = useState(!!answer || pretest);
  useEffect(() => {
    if (revealed || !slot.current) return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) setRevealed(true);
      },
      // Not merely peeking over the fold — the end of the section has to be
      // properly on screen.
      { rootMargin: "0px 0px -15% 0px" },
    );
    io.observe(slot.current);
    return () => io.disconnect();
  }, [revealed]);

  const passed = !!answer?.correct;
  const missed = !!answer && !passed;
  // A pretest guess waiting on its bet; the end-of-section check takes none.
  // `said` is what they typed: the bet shows their words, not the option the
  // judge mapped them onto (which read as words put in their mouth).
  const [held, setHeld] = useState<{
    oi: number;
    correct: boolean;
    said?: string;
  } | null>(null);
  const resolve = (oi: number, correct: boolean, said?: string) =>
    pretest ? setHeld({ oi, correct, said }) : onAnswer(oi, correct);
  // The judge's read of the learner's own words: the canned line under an
  // option praised whatever that option says — a condition they never wrote.
  const [read, setRead] = useState("");

  const status = passed
    ? t.checkPassed
    : missed
      ? t.checkMissed
      : pretest
        ? t.pretestKicker
        : t.checkKicker;

  useAnnounce(answer ? `${status}. ${passed ? check.right : check.wrong}` : null);

  return (
    <div ref={slot} style={{ minHeight: 1, marginTop: pretest ? 22 : 38 }}>
      {revealed && (
        <Plate
          // The question waiting is the one thing on the page to act on; once
          // answered it is a receipt, and lies flat.
          raised={!answer}
          style={{
            padding: "clamp(20px, 3.4vw, 28px) clamp(18px, 3.8vw, 32px)",
            animation: "fadeUp .45s both",
          }}
        >
          <div
            style={{
              ...kicker(12, "0.1em", asText(passed ? RIGHT : missed ? WRONG : BLUE)),
              display: "flex",
              alignItems: "center",
              gap: 8,
            }}
          >
            {answer && <VerdictMark right={passed} />}
            {status}
          </div>
          {/* In the reading face, not the display one: a question has figures
              in it, and Fell sets a 1 as an I. */}
          <div
            style={{
              ...type.lead,
              fontSize: 21,
              lineHeight: 1.42,
              textWrap: "pretty",
              margin: "8px 0 16px",
            }}
          >
            <Rich text={check.q} />
          </div>
          {!answer && !held && (
            <div style={{ marginBottom: 14 }}>
              <AnswerModeToggle mode={mode} onMode={setMode} />
            </div>
          )}
          {held ? (
            <div data-testid="consume-bet" style={{ animation: "softIn .3s both" }}>
              <div style={{ ...kicker(11, "0.1em"), marginBottom: 3 }}>
                {t.yourAnswer}
              </div>
              <div style={{ ...type.body, fontStyle: "italic", color: color.inkSoft }}>
                {held.said ?? <Rich text={check.opts[held.oi]?.label ?? ""} />}
              </div>
              <ConfidenceGate
                question={t.betQuestion}
                onPick={(stake) => onAnswer(held.oi, held.correct, stake)}
              />
            </div>
          ) : !answer && mode === "open" ? (
            <OpenAnswer
              topic={topic}
              nodeLabel={nodeLabel}
              question={check.q}
              options={check.opts.map((o) => o.label)}
              rows={2}
              onResolve={(oi, r, said) => {
                if (!pretest) setRead(r);
                resolve(oi, !!check.opts[oi]?.correct, said);
              }}
            />
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 9 }}>
              {check.opts.map((o, oi) => {
                // Answered, only what matters stays: the right one, and theirs.
                if (answer && !o.correct && answer.oi !== oi) return null;
                return (
                  <Choice
                    key={o.label}
                    tone={!answer ? "idle" : o.correct ? "right" : "wrong"}
                    // Only the live check is addressable: an answered section
                    // keeps its options on screen, and carrying the same testid
                    // there made every `action-check-N` match twice.
                    data-testid={answer ? undefined : `action-check-${oi}`}
                    onClick={answer ? undefined : () => resolve(oi, o.correct)}
                    disabled={!!answer}
                  >
                    <Rich text={o.label} />
                  </Choice>
                );
              })}
            </div>
          )}
          {!answer && !held && (
            <div style={{ ...type.note, color: color.inkFaint, marginTop: 13 }}>
              {pretest ? t.pretestHint : guessMissed ? t.pretestAgain : t.checkHint}
            </div>
          )}
          {answer && (
            <div
              style={{
                ...type.body,
                fontSize: 16.5,
                lineHeight: 1.5,
                marginTop: 14,
                color: color.inkSoft,
                animation: "softIn .3s both",
              }}
            >
              {read && <div style={{ fontStyle: "italic", marginBottom: 5 }}>{read}</div>}
              <Rich text={passed ? check.right : `${check.wrong} ${t.checkAgain}`} />
            </div>
          )}
        </Plate>
      )}
    </div>
  );
}
