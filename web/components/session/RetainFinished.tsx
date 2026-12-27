"use client";

// The done-for-today surface. Rendered by `RetainView` when the queue empties.

import { reminderCopy, type AdherenceState } from "@/lib/curriculum";
import Button from "@/components/ui/Button";
import { WaxSeal } from "@/components/ui/Ornaments";
import { color, figures, font, measure, type } from "@/lib/theme";
import { useLanguage, useT } from "@/lib/i18n";
import { STRINGS } from "@/components/session/retainCopy";

/** Short, winnable, ending on a lit node — and the streak ticking forward, so
 *  the last thing the learner sees is a good feeling. */
export default function Finished({
  litNodes,
  adherence,
  litToday,
  onToggleReminder,
  exitLabel,
  onExit,
}: {
  litNodes: number;
  adherence: AdherenceState;
  litToday: string[];
  onToggleReminder: () => void;
  /** Names the page the pass goes back to. */
  exitLabel: string;
  onExit: () => void;
}) {
  const t = useT(STRINGS);
  const { language } = useLanguage();
  const facts: [number, string][] = [
    [adherence.streak, t.dayStreak(adherence.streak)],
    [litNodes, t.nodesAlive(litNodes)],
  ];
  return (
    <div
      className="at-stagger"
      style={{ maxWidth: measure, margin: "0 auto", textAlign: "center" }}
    >
      <div style={{ display: "flex", justifyContent: "center" }}>
        <WaxSeal size={62} />
      </div>
      <h1
        style={{
          ...type.display,
          fontWeight: 400,
          textWrap: "balance",
          margin: "22px 0 0",
        }}
      >
        {t.doneForToday}
      </h1>
      <p
        style={{
          ...type.lead,
          textWrap: "balance",
          color: color.inkMuted,
          margin: "10px auto 0",
          maxWidth: 480,
        }}
      >
        {t.finishedBody}
      </p>

      {/* What lit up — the concrete "you moved the territory" line, when a node
          reached green this run. */}
      {litToday.length > 0 && (
        <p style={{ ...type.lead, margin: "14px auto 0", maxWidth: 520 }}>
          {t.litUpToday(litToday.join(", "))}
        </p>
      )}

      <dl
        style={{
          display: "flex",
          justifyContent: "center",
          maxWidth: 420,
          margin: "36px auto",
          padding: "20px 0",
          borderTop: `1px solid ${color.hairlineStrong}`,
          borderBottom: `1px solid ${color.hairlineStrong}`,
        }}
      >
        {facts.map(([n, label], i) => (
          <div
            key={label}
            style={{
              flex: 1,
              display: "flex",
              flexDirection: "column-reverse",
              borderLeft: i ? `1px solid ${color.hairline}` : "none",
            }}
          >
            <dt style={{ ...type.note, color: color.inkMuted }}>{label}</dt>
            <dd
              style={{
                ...figures,
                fontFamily: font.serif,
                margin: 0,
                fontSize: 36,
                lineHeight: 1.1,
              }}
            >
              {n}
            </dd>
          </div>
        ))}
      </dl>

      <Button full={false} onClick={onExit} style={{ minWidth: "min(260px, 100%)" }}>
        {exitLabel}
      </Button>

      <div
        style={{
          ...type.note,
          color: color.inkFaint,
          margin: "34px auto 0",
          maxWidth: 440,
        }}
      >
        {/* The forgiving-streak reassurance, so tomorrow's miss never feels
            like ruin. */}
        {adherence.freezes > 0 && <div>{t.freezesBanked(adherence.freezes)}</div>}
        {/* Right-moment reminder — set the nudge for the learner's own rhythm. */}
        {(adherence.reminderOn || adherence.usualTime) && (
          <button
            className="at-press ses-link"
            onClick={onToggleReminder}
            style={{ textAlign: "center", marginTop: 4, fontSize: "inherit" }}
          >
            {reminderCopy(adherence, language)}
          </button>
        )}
      </div>
    </div>
  );
}
