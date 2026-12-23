"use client";

// Explain — a model explanation, one card at a time, then one check: a
// listener voices the misconception and the learner chooses what to say back.
//
// The five cards are numbered down one line with the unturned ones named below,
// so the page says from its first second what a good explanation is made of. A
// reply already ruled out is not offered again, so a wrong one teaches why it
// fails and the next try is a real choice.

import { useRef } from "react";
import {
  EXPLAIN_CARDS,
  EXPLAIN_COLOR,
  explainCopy,
  type ExplainContent,
  type ExplainSession,
  type PhaseId,
} from "@/lib/curriculum";
import PhaseShell from "@/components/session/parts/PhaseShell";
import ExplainCard from "@/components/session/explain/ExplainCard";
import ListenerCheck from "@/components/session/explain/ListenerCheck";
import Button from "@/components/ui/Button";
import { figures } from "@/lib/theme";
import { useLanguage, useT } from "@/lib/i18n";

const STRINGS = {
  en: {
    of: (a: number, b: number) => `Card ${a} of ${b}`,
    reveal: "Next card →",
  },
  "pt-BR": {
    of: (a: number, b: number) => `Cartão ${a} de ${b}`,
    reveal: "Próximo cartão →",
  },
} as const;

export default function ExplainView({
  topic,
  title,
  plan,
  content,
  session,
  onExit,
  onReveal,
  onPick,
  onAdvance,
}: {
  topic: string;
  title: string;
  plan: readonly PhaseId[];
  content: ExplainContent;
  session: ExplainSession;
  onExit: () => void;
  onReveal: () => void;
  onPick: (index: number, read?: string) => void;
  onAdvance: () => void;
}) {
  const t = useT(STRINGS);
  const lang = useLanguage().language;
  const copy = explainCopy(lang);
  const checking = session.revealed >= EXPLAIN_CARDS.length;
  // What was already turned when the page opened: it is simply there, and only
  // a card the learner turns moves the page to itself.
  const opened = useRef(session.revealed).current;

  return (
    <PhaseShell
      phase="explain"
      kicker={copy.kicker}
      accent={EXPLAIN_COLOR.accent}
      title={title}
      lead={copy.lead}
      plan={plan}
      lang={lang}
      onExit={onExit}
    >
      <ol className="ses-rungs">
        {EXPLAIN_CARDS.slice(0, session.revealed).map((card, i) => (
          <ExplainCard
            key={card}
            card={card}
            n={i + 1}
            content={content}
            current={!checking && i === session.revealed - 1}
            arriving={i >= opened}
          />
        ))}
        {!checking && (
          <li className="ses-rung-act">
            <Button full={false} data-testid="action-reveal" onClick={onReveal}>
              {t.reveal}
            </Button>
            <span
              data-testid="phase-progress"
              className="ses-quiet-count"
              style={figures}
            >
              {t.of(session.revealed, EXPLAIN_CARDS.length)}
            </span>
          </li>
        )}
        {/* What is still to come, by name only. */}
        {EXPLAIN_CARDS.slice(session.revealed).map((card, i) => (
          <li key={card} className="ses-rung" data-ahead>
            <span aria-hidden className="ses-rung-n" style={figures}>
              {session.revealed + i + 1}
            </span>
            {copy.cards[card]}
          </li>
        ))}
      </ol>

      {checking && (
        <ListenerCheck
          topic={topic}
          title={title}
          content={content}
          session={session}
          arriving={opened < EXPLAIN_CARDS.length}
          onPick={onPick}
          onAdvance={onAdvance}
        />
      )}
    </PhaseShell>
  );
}
