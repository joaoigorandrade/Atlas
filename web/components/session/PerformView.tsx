"use client";

// Perform — one case, kept on screen while the work is written against it.
//
// The case stays visible (unlike Recall's blank page) because this is not a
// memory test: the learner is allowed to look at what they are working on. The
// run report is ordered as a run and marks where it broke. On a first run the
// step names (never their results) are shown up front; re-runs hide them.

import { useEffect, useRef } from "react";
import {
  PERFORM_COLOR,
  performCopy,
  type PerformContent,
  type PerformSession,
  type PhaseId,
} from "@/lib/curriculum";
import CasePanel from "@/components/session/perform/CasePanel";
import PerformWork from "@/components/session/perform/PerformWork";
import RunReport from "@/components/session/perform/RunReport";
import PhaseShell from "@/components/session/parts/PhaseShell";
import Rich from "@/components/Rich";
import { color, type } from "@/lib/theme";
import { useLanguage } from "@/lib/i18n";

export default function PerformView({
  title,
  plan,
  content,
  session,
  judging,
  onExit,
  onWork,
  onSketch,
  onNudge,
  onSubmit,
  onRerun,
  onFix,
  onAdvance,
}: {
  title: string;
  plan: readonly PhaseId[];
  content: PerformContent;
  session: PerformSession;
  judging: boolean;
  onExit: () => void;
  onWork: (value: string) => void;
  onSketch: (png: string | undefined) => void;
  onNudge: () => void;
  onSubmit: () => void;
  onRerun: () => void;
  onFix: (steps: string[]) => void;
  onAdvance: () => void;
}) {
  const lang = useLanguage().language;
  const copy = performCopy(lang);
  const { accent } = PERFORM_COLOR;
  const busy = judging || session.pending;
  const field = useRef<HTMLTextAreaElement>(null);

  // Fixing lands on the line the report quoted — no new information, just
  // no hunting for it. Falls back to the end when the quote isn't verbatim.
  const fixingKey = session.reported ? "" : (session.fixing ?? []).join("\n");
  useEffect(() => {
    const el = field.current;
    if (!fixingKey || !el) return;
    const step = content.steps.find((s) => s.step === fixingKey.split("\n")[0]);
    const quote = (step && session.quotes[step.id]) || "";
    const at = quote ? el.value.indexOf(quote) : -1;
    el.focus({ preventScroll: true });
    if (at >= 0) el.setSelectionRange(at, at + quote.length);
    else el.setSelectionRange(el.value.length, el.value.length);
    el.scrollIntoView({ block: "center", behavior: "smooth" });
    // Once per fix: the quote and work are read at the moment it opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fixingKey]);

  return (
    <PhaseShell
      phase="perform"
      kicker={copy.kicker}
      accent={accent}
      title={title}
      lead={copy.lead}
      plan={plan}
      lang={lang}
      onExit={onExit}
      wide
    >
      <div className="ses-desk">
        <CasePanel copy={copy} accent={accent} content={content} session={session} />

        {session.reported ? (
          <RunReport
            copy={copy}
            accent={accent}
            content={content}
            session={session}
            onFix={onFix}
            onRerun={onRerun}
            onAdvance={onAdvance}
          />
        ) : (
          <div>
            <PerformWork
              copy={copy}
              work={session.work}
              sketch={session.sketch}
              busy={busy}
              nudged={session.nudged}
              field={field}
              onWork={onWork}
              onSketch={onSketch}
              onNudge={onNudge}
              onSubmit={onSubmit}
            />
            {session.nudged && (
              <div
                data-testid="perform-nudge"
                style={{
                  ...type.body,
                  marginTop: 16,
                  paddingLeft: 16,
                  borderLeft: `2px solid ${color.hairlineStrong}`,
                  color: color.inkSoft,
                  animation: "softIn .3s both",
                }}
              >
                <Rich text={content.scaffold} />
              </div>
            )}
          </div>
        )}
      </div>
    </PhaseShell>
  );
}
