"use client";

import { useMemo } from "react";
import {
  LADDER,
  phaseLabel,
  proofGate,
  type ConsumeChunk,
  type PhaseId,
} from "@/lib/curriculum";
import { asText, color, figures, kicker, measure, type } from "@/lib/theme";
import { useLanguage, useT } from "@/lib/i18n";
import Sheet from "@/components/Sheet";
import Button from "@/components/ui/Button";
import Rich from "@/components/Rich";
import Masthead from "@/components/ui/Masthead";
import Plate from "@/components/ui/Plate";
import PhaseTrack from "@/components/session/parts/PhaseTrack";
import { VerdictMark } from "@/components/session/parts/Choice";
import { TitleRule } from "./ReadingIntro";
import { BLUE, STRINGS, type ConsumeSession } from "./shared";
import { totalReadMinutes } from "./readingTime";

// ---- the closing beat ---------------------------------------------------
// Finishing the last section used to drop the learner straight into the next
// phase. The reading is 8-15 minutes of work; it earns a beat that says what it
// added before the next phase starts taking it away again.

interface ConsumeRecapProps {
  title: string;
  chunks: ConsumeChunk[];
  session: ConsumeSession;
  /** Phases already closed on this concept, for the ladder. */
  done: readonly PhaseId[];
  /** The next owed phase's label, or undefined when nothing is owed. */
  nextLabel: string | undefined;
  /** Every section was known before it was read: offer the proof gate. */
  knewAll: boolean;
  onProve: () => void;
  onBeginNext: () => void;
  onExit: () => void;
}

export function ConsumeRecap({
  title,
  chunks,
  session,
  done,
  nextLabel,
  knewAll,
  onProve,
  onBeginNext,
  onExit,
}: ConsumeRecapProps) {
  const t = useT(STRINGS);
  const { language } = useLanguage();
  const readMinutes = totalReadMinutes(chunks);
  const termLabels = useMemo(() => {
    const byKey = new Map<string, string>();
    for (const c of chunks)
      for (const term of c.terms) byKey.set(`${c.id}:${term.t}`, term.t);
    return session.termsSeen.map((k) => byKey.get(k)).filter((v): v is string => !!v);
  }, [chunks, session.termsSeen]);

  const isProved = (id: string) =>
    !!session.collapsed[id] && session.checks[id]?.correct === true;
  const read = chunks.filter((c) => !session.collapsed[c.id]).length;
  const proved = chunks.filter((c) => isProved(c.id)).length;

  // A section answered before it was read is proved, not skipped: the recap of
  // a learner who knew it all used to open on "0 read".
  const stats = [
    read > 0 && t.recapSections(read),
    proved > 0 && t.recapProved(proved),
    t.recapMinutes(readMinutes),
  ].filter(Boolean);

  return (
    <Sheet data-testid="phase-consume-recap" aria-label={`Consume — ${title}`}>
      <Masthead
        back={t.back}
        onBack={onExit}
        kicker={t.sessionLabel}
        accent={asText(BLUE)}
        title={title}
      >
        <PhaseTrack plan={LADDER} done={["consume", ...done]} lang={language} />
      </Masthead>
      <div className="ses-under-track ses-scroll">
        <div className="ses-page at-stagger" style={{ maxWidth: measure }}>
          <header style={{ textAlign: "center", marginBottom: 44 }}>
            <div style={kicker(12, "0.14em")}>{t.recapKicker}</div>
            <h1
              style={{
                ...type.display,
                fontWeight: 400,
                textWrap: "balance",
                margin: "12px 0 0",
              }}
            >
              {t.recapTitle(title)}
            </h1>
            <p
              style={{
                ...type.body,
                ...figures,
                fontStyle: "italic",
                color: color.inkFaint,
                margin: "10px 0 0",
              }}
            >
              {stats.join(" · ")}
            </p>
            <TitleRule />
          </header>

          <h2 style={{ ...kicker(12, "0.12em"), fontWeight: 400, margin: "0 0 4px" }}>
            {t.recapTakeaways}
          </h2>
          <ol style={{ margin: 0, padding: 0, listStyle: "none" }}>
            {chunks.map((c, i) => {
              const missed = session.checks[c.id]?.correct === false;
              const note = isProved(c.id)
                ? t.recapProvedTag
                : session.collapsed[c.id]
                  ? t.recapSkipped
                  : missed
                    ? t.recapMissed
                    : null;
              return (
                <li
                  key={c.id}
                  style={{
                    display: "flex",
                    gap: 18,
                    alignItems: "baseline",
                    padding: "17px 0 18px",
                    borderBottom: `1px solid ${color.hairline}`,
                  }}
                >
                  <span
                    aria-hidden
                    style={{
                      ...figures,
                      flex: "0 0 auto",
                      width: 14,
                      fontSize: 16,
                      color: asText(BLUE),
                    }}
                  >
                    {i + 1}
                  </span>
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span style={{ ...type.lead, lineHeight: 1.42, textWrap: "pretty" }}>
                      <Rich text={c.takeaway} />
                    </span>
                    {note && (
                      <span
                        style={{
                          ...type.note,
                          display: "flex",
                          alignItems: "center",
                          gap: 7,
                          marginTop: 4,
                          color: isProved(c.id)
                            ? asText(color.stateMastered)
                            : missed
                              ? asText(color.stateShaky)
                              : color.inkFaint,
                        }}
                      >
                        {isProved(c.id) && <VerdictMark right size={11} />}
                        {note}
                      </span>
                    )}
                  </span>
                </li>
              );
            })}
          </ol>

          {termLabels.length > 0 && (
            <p style={{ ...type.body, color: color.inkMuted, margin: "24px 0 0" }}>
              {t.recapTermsHeading}: <em>{termLabels.join(", ")}</em>.
            </p>
          )}

          {/* What happens now, and one way to do it. */}
          <Plate
            raised
            style={{
              marginTop: 44,
              padding: "clamp(24px, 4vw, 34px)",
              textAlign: "center",
            }}
          >
            <p
              style={{
                ...type.lead,
                textWrap: "balance",
                color: color.inkSoft,
                margin: "0 auto 22px",
                maxWidth: 480,
              }}
            >
              {knewAll ? t.recapKnew : t.recapLead(nextLabel)}
            </p>
            {knewAll ? (
              <>
                <Button full={false} data-testid="action-prove-known" onClick={onProve}>
                  {t.recapProve(phaseLabel(proofGate(LADDER)))}
                </Button>
                <div style={{ marginTop: 14 }}>
                  <Button
                    variant="quiet"
                    data-testid="action-begin-next"
                    onClick={onBeginNext}
                  >
                    {t.recapBegin(nextLabel)}
                  </Button>
                </div>
              </>
            ) : (
              <Button
                full={false}
                data-testid="action-begin-next"
                onClick={onBeginNext}
                style={{ minWidth: "min(280px, 100%)" }}
              >
                {t.recapBegin(nextLabel)}
              </Button>
            )}
          </Plate>
        </div>
      </div>
    </Sheet>
  );
}
