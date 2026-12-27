"use client";

// What the run came to. The verdict first, in a sentence; then the checker's
// read; then the steps as a ledger, in the order they were run, each with its
// mark and the line of the learner's own work it was judged on.

import { useEffect, useRef } from "react";
import {
  performBroken,
  performCopy,
  performPassed,
  performSkipped,
  verdictLabel,
  VERDICT_COLOR,
  type PerformContent,
  type PerformSession,
  type TeachVerdict,
} from "@/lib/curriculum";
import { InkDots, StreamingText } from "@/components/Pending";
import { VerdictMark } from "@/components/session/parts/Choice";
import { useAnnounce } from "@/lib/announce";
import Rich from "@/components/Rich";
import Button from "@/components/ui/Button";
import Plate from "@/components/ui/Plate";
import { asText, color, figures, kicker, type } from "@/lib/theme";
import { useLanguage, useT } from "@/lib/i18n";

const STRINGS = {
  en: {
    passed: "You carried it out, start to finish.",
    broke: (step: string) => `It broke at “${step}”.`,
    missing: (step: string, n: number) =>
      n > 1 ? `${n} steps are missing, the first is “${step}”.` : `“${step}” is missing.`,
    pivotal: "Everything after it rests on this step",
  },
  "pt-BR": {
    passed: "Você executou do começo ao fim.",
    broke: (step: string) => `Quebrou em “${step}”.`,
    missing: (step: string, n: number) =>
      n > 1 ? `Faltam ${n} passos, o primeiro é “${step}”.` : `Faltou “${step}”.`,
    pivotal: "Tudo o que vem depois se apoia neste passo",
  },
} as const;

export default function RunReport({
  copy,
  accent,
  content,
  session,
  onFix,
  onRerun,
  onAdvance,
}: {
  copy: ReturnType<typeof performCopy>;
  accent: string;
  content: PerformContent;
  session: PerformSession;
  onFix: (steps: string[]) => void;
  onRerun: () => void;
  onAdvance: () => void;
}) {
  const lang = useLanguage().language;
  const t = useT(STRINGS);
  const passed = performPassed(session, content);
  const broken = performBroken(session, content);
  const missed = performSkipped(session, content);
  // A run that only left steps out is fixed in place as often as it takes:
  // nothing in it is wrong, so there is nothing a new case would retest. A
  // wrong result gets one fix in place; after that, a new case.
  const canFix = !passed && (!session.fixing || !broken.length);
  // The second wrong run on a case shows the key for what broke: the re-run is
  // a new case, so seeing this one's answer teaches without giving the next away.
  const reveal = !passed && !!session.fixing && broken.length > 0;
  const owed = new Set(broken.map((s) => s.id));

  const verdict = passed
    ? t.passed
    : broken.length
      ? t.broke(broken[0].step)
      : t.missing(missed[0]?.step ?? "", missed.length);
  // Once the checker is done: the steps land one by one while it writes.
  useAnnounce(session.pending ? null : `${verdict} ${session.response ?? ""}`, true);

  // Submitting leaves the page wherever the work was; the verdict is above it.
  const top = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const y = top.current?.getBoundingClientRect().top ?? 100;
    if (y < 90 || y > window.innerHeight / 2)
      top.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  }, []);

  const advance = (
    <Button
      key="finish"
      variant={passed ? "primary" : "quiet"}
      full={false}
      data-testid="action-finish"
      onClick={onAdvance}
      disabled={session.pending}
      style={{ fontWeight: passed ? 600 : 400 }}
    >
      {copy.advance}
    </Button>
  );
  const again = (
    <Button
      key="again"
      variant={passed ? "quiet" : "primary"}
      full={false}
      data-testid={canFix ? "action-fix" : "action-rerun"}
      disabled={session.pending}
      onClick={() =>
        canFix ? onFix((broken.length ? broken : missed).map((s) => s.step)) : onRerun()
      }
      style={{ fontWeight: passed ? 400 : 600 }}
    >
      {canFix ? copy.fix : copy.rerun}
    </Button>
  );

  return (
    <div ref={top} style={{ scrollMarginTop: 28, animation: "fadeUp .4s both" }}>
      <div style={kicker(12, "0.1em", asText(accent))}>{copy.report}</div>
      <h2
        data-testid="perform-verdict"
        style={{ ...type.title, fontWeight: 400, textWrap: "balance", margin: "6px 0 0" }}
      >
        <Rich text={verdict} />
      </h2>

      {(session.response || session.pending) && (
        <div
          role="status"
          style={{
            ...type.lead,
            textWrap: "pretty",
            color: color.inkSoft,
            marginTop: 12,
          }}
        >
          {!session.response ? (
            <InkDots size={5} />
          ) : session.pending ? (
            <StreamingText text={session.response} writing />
          ) : (
            <Rich text={session.response} />
          )}
        </div>
      )}

      <Plate style={{ marginTop: 24, padding: "6px clamp(16px, 3vw, 26px)" }}>
        {content.steps.map((step, i) => {
          const mark: TeachVerdict = session.ran[step.id] ?? "skipped";
          return (
            <div
              key={step.id}
              data-testid={`perform-step-${mark}`}
              style={{
                display: "flex",
                gap: 14,
                padding: "16px 0 17px",
                borderTop: i ? `1px solid ${color.hairline}` : "none",
              }}
            >
              <span
                style={{
                  ...figures,
                  fontSize: 17,
                  lineHeight: 1.4,
                  color: color.inkFaint,
                }}
              >
                {i + 1}
              </span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div
                  style={{
                    display: "flex",
                    alignItems: "baseline",
                    justifyContent: "space-between",
                    gap: "2px 16px",
                  }}
                >
                  <span style={{ ...type.body, lineHeight: 1.4, fontWeight: 600 }}>
                    <Rich text={step.step} />
                  </span>
                  <span
                    style={{
                      ...type.note,
                      fontSize: 15.5,
                      display: "inline-flex",
                      flex: "0 0 auto",
                      alignItems: "center",
                      gap: 7,
                      color:
                        mark === "skipped" ? color.inkMuted : asText(VERDICT_COLOR[mark]),
                    }}
                  >
                    {mark !== "skipped" && <VerdictMark right={mark === "good"} />}
                    {verdictLabel(mark, lang)}
                  </span>
                </div>
                {step.loadBearing && mark !== "good" && (
                  <div style={{ ...type.note, color: color.inkFaint }}>{t.pivotal}</div>
                )}
                {session.quotes[step.id] && (
                  <blockquote
                    style={{
                      ...type.body,
                      lineHeight: 1.45,
                      margin: "8px 0 0",
                      paddingLeft: 14,
                      borderLeft: `2px solid ${color.hairlineStrong}`,
                      fontStyle: "italic",
                      color: color.inkMuted,
                    }}
                  >
                    {session.quotes[step.id]}
                  </blockquote>
                )}
                {reveal && owed.has(step.id) && (
                  <div data-testid="perform-answer" style={{ marginTop: 11 }}>
                    <div style={kicker(11.5, "0.08em")}>{copy.answer}</div>
                    {step.mustShow.map((m) => (
                      <div key={m} style={{ ...type.body, lineHeight: 1.5 }}>
                        <Rich text={m} />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </Plate>

      {/* A failed run leads with fixing or re-running: staying on the case is
          the move, leaving is the alternative. Nothing is pressable until the
          checker has finished its read. */}
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          gap: "12px 22px",
          marginTop: 24,
        }}
      >
        {passed ? [advance, again] : [again, advance]}
      </div>
    </div>
  );
}
