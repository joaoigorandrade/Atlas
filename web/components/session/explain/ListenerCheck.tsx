"use client";

// The check, as the conversation it is: a listener voices the misconception,
// and the learner answers them. Asked in the learner's own words first and
// mapped onto the replies by the `choice` judge.

import { useEffect, useRef, useState, type ReactNode } from "react";
import { explainCopy, type ExplainContent, type ExplainSession } from "@/lib/curriculum";
import { AnswerModeToggle, OpenAnswer, type AnswerMode } from "@/components/OpenAnswer";
import Choice, { VerdictMark } from "@/components/session/parts/Choice";
import { useAnnounce } from "@/lib/announce";
import Rich from "@/components/Rich";
import Plate from "@/components/ui/Plate";
import Button from "@/components/ui/Button";
import { asText, color, font, kicker, type } from "@/lib/theme";
import { useLanguage, useT } from "@/lib/i18n";

const STRINGS = {
  en: {
    placeholder: "What would you say back to them?",
    submit: "Say it →",
    finish: "Continue →",
    you: "You",
  },
  "pt-BR": {
    placeholder: "O que você responderia?",
    submit: "Responder →",
    finish: "Continuar →",
    you: "Você",
  },
} as const;

export default function ListenerCheck({
  topic,
  title,
  content,
  session,
  arriving,
  onPick,
  onAdvance,
}: {
  topic: string;
  title: string;
  content: ExplainContent;
  session: ExplainSession;
  arriving: boolean;
  onPick: (index: number, read?: string) => void;
  onAdvance: () => void;
}) {
  const t = useT(STRINGS);
  const copy = explainCopy(useLanguage().language);
  const [mode, setMode] = useState<AnswerMode>("open");
  const { replies, says } = content.listener;
  const open = replies.map((_, i) => i).filter((i) => !session.tried.includes(i));
  const picked = session.picked === undefined ? undefined : replies[session.picked];
  useAnnounce(
    picked
      ? `${picked.correct ? copy.works : copy.fails} ${picked.why}`
      : session.read
        ? `${session.read} ${copy.tryAgain}`
        : null,
  );
  const top = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (arriving) top.current?.scrollIntoView({ block: "start", behavior: "smooth" });
    // Once, as the conversation opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      ref={top}
      style={{ marginTop: 44, scrollMarginTop: 28, animation: "fadeUp .32s both" }}
    >
      <Turn who={copy.listener}>
        <div
          data-testid="explain-listener"
          style={{
            fontFamily: font.display,
            fontStyle: "italic",
            fontSize: "clamp(22px, 2.2vw, 27px)",
            lineHeight: 1.3,
            textWrap: "balance",
          }}
        >
          “<Rich text={says} />”
        </div>
      </Turn>

      {!picked && session.read && (
        <div
          data-testid="reply-none"
          style={{ ...type.body, marginTop: 18, color: color.amberInk }}
        >
          {session.read} {copy.tryAgain}
        </div>
      )}

      {picked && (
        <div
          data-testid={picked.correct ? "reply-right" : "reply-wrong"}
          style={{ marginTop: 26, animation: "softIn .3s both" }}
        >
          <Turn who={t.you}>
            <div style={type.lead}>
              <Rich text={picked.label} />
            </div>
            <div
              style={{
                marginTop: 12,
                paddingLeft: 16,
                borderLeft: `2px solid ${
                  picked.correct ? color.stateMastered : color.stateGap
                }`,
              }}
            >
              <div
                style={{
                  ...type.body,
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  fontWeight: 600,
                  color: asText(picked.correct ? color.stateMastered : color.stateGap),
                }}
              >
                <VerdictMark right={picked.correct} />
                {picked.correct ? copy.works : copy.fails}
              </div>
              <div style={{ ...type.body, color: color.inkSoft }}>
                <Rich text={picked.why} />
              </div>
              {session.read && (
                <div style={{ ...type.body, fontStyle: "italic", color: color.inkMuted }}>
                  {session.read}
                </div>
              )}
            </div>
          </Turn>
        </div>
      )}

      {session.done ? (
        <div style={{ marginTop: 34, textAlign: "center" }}>
          <Button
            data-testid="action-finish"
            full={false}
            onClick={onAdvance}
            style={{ minWidth: "min(280px, 100%)" }}
          >
            {t.finish}
          </Button>
        </div>
      ) : (
        <Plate
          raised
          style={{
            marginTop: 26,
            padding: "clamp(18px, 3vw, 24px) clamp(16px, 3vw, 26px)",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              flexWrap: "wrap",
              gap: "8px 14px",
              marginBottom: 14,
            }}
          >
            <span style={type.heading}>{picked ? copy.tryAgain : copy.pickReply}</span>
            <AnswerModeToggle mode={mode} onMode={setMode} />
          </div>
          {/* The choice judge needs two options to map onto. */}
          {mode === "open" && open.length > 1 ? (
            <OpenAnswer
              key={session.tried.length}
              topic={topic}
              nodeLabel={title}
              question={`${says}\n\n${copy.pickReply}`}
              options={open.map((i) => replies[i].label)}
              placeholder={t.placeholder}
              submitLabel={t.submit}
              onResolve={(index, read) => onPick(index < 0 ? -1 : open[index], read)}
            />
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 9 }}>
              {open.map((i) => (
                <Choice
                  key={i}
                  data-testid={`action-reply-${i}`}
                  onClick={() => onPick(i)}
                >
                  <Rich text={replies[i].label} />
                </Choice>
              ))}
            </div>
          )}
        </Plate>
      )}
    </div>
  );
}

/** One side's words, under who said them. */
function Turn({ who, children }: { who: string; children: ReactNode }) {
  return (
    <div>
      <div style={{ ...kicker(12, "0.09em"), marginBottom: 6 }}>{who}</div>
      {children}
    </div>
  );
}
