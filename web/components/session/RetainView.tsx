"use client";

import type { CardExplanation } from "@/lib/cardExplain";
import { useEffect, useState } from "react";
import {
  QUEUE_COLOR,
  retainBudget,
  retainCounts,
  retainDeck,
  retainQueueLabel,
  reviewCard,
  reviewGrades,
  type AdherenceState,
  type ReviewCard,
  type ReviewQueue,
  type RetainContent,
  type ReviewGrade,
  type RetainSession,
} from "@/lib/curriculum";
import { color, figures, layout, transition, type as scale } from "@/lib/theme";
import StreakFlame from "@/components/map/StreakFlame";
import { useLanguage, useT } from "@/lib/i18n";
import Sheet from "@/components/Sheet";
import Masthead from "@/components/ui/Masthead";

import ActiveCard from "@/components/session/RetainCard";
import CardTools from "@/components/session/retain/CardTools";
import { STRINGS } from "@/components/session/retainCopy";
import Finished from "@/components/session/RetainFinished";
import Sidebar from "@/components/session/RetainSidebar";

interface RetainViewProps {
  /** The generated review queue (cards + forecast + budget). */
  content: RetainContent;
  session: RetainSession;
  /** The run's topic — the card aside's explanation is written within it. */
  topic: string;
  /** Label of the current card's node — the fail write-back names it. Absent
   *  when the card outlived its node; the copy carries the fallback. */
  nodeLabel?: string;
  /** Mastered nodes still alive — shown on the done-for-today surface. */
  litNodes: number;
  /** Adherence state — the flame in the header and the streak on the done surface. */
  adherence: AdherenceState;
  /** Labels of nodes that lit up (reached mastered) this session run — "what lit up". */
  litToday: string[];
  /** Arm / disarm the right-moment reminder from the flame + done surface. */
  onToggleReminder: () => void;
  /** Where exit goes: the map, or the page a cross-map pass opened from. */
  backTo?: "map" | "continent" | "home";
  onExit: () => void;
  /** Turn the card over. */
  onFlip: (sure?: number) => void;
  /** Grade after reveal — feeds FSRS (Again opens the alive-loop). */
  onGrade: (grade: ReviewGrade) => void;
  /** Toggle the micro-Socratic aside on a revealed card. */
  onToggleAside: () => void;
  /** The aside was written for a card — keep it on the card. */
  onExplained?: (cardId: string, explain: CardExplanation) => void;
  /** Failed card → re-teach now (routes back to Consume). */
  onReteach: () => void;
  /** Failed card → schedule the re-teach and continue the queue. */
  onContinue: () => void;
  /** The dealt card with its grade buttons read off the store as of now. */
  relabel?: (card: ReviewCard) => ReviewCard;
  /** Is there a grade or suspension to take back? */
  canUndo?: boolean;
  onUndo?: () => void;
  /** Take the card on screen out of rotation. */
  onSuspend?: () => void;
}

export default function RetainView({
  content,
  session,
  topic,
  nodeLabel,
  litNodes,
  adherence,
  litToday,
  onToggleReminder,
  backTo = "map",
  onExit,
  onFlip,
  onGrade,
  onToggleAside,
  onExplained,
  onReteach,
  onContinue,
  relabel,
  canUndo = false,
  onUndo,
  onSuspend,
}: RetainViewProps) {
  const t = useT(STRINGS);
  const { language } = useLanguage();
  // Re-read when the tab comes back, so a pass left open overnight doesn't
  // print yesterday's intervals on its buttons.
  useVisibleTick();
  const dealt = reviewCard(session, content);
  const card = relabel ? relabel(dealt) : dealt;
  const budget = retainBudget(session, content);
  const narrow = useNarrow();

  return (
    <Sheet data-testid="phase-retain" aria-label="Retain">
      <Masthead
        back={t[backTo]}
        onBack={onExit}
        kicker={t.retainReview}
        accent={color.accent}
      >
        <StreakFlame adherence={adherence} onToggleReminder={onToggleReminder} />
        <span
          style={{
            ...scale.note,
            ...figures,
            fontSize: narrow ? 13.5 : 15,
            color: color.inkMuted,
            whiteSpace: "nowrap",
          }}
        >
          {retainQueueLabel(session, content, language, !narrow)}
        </span>
      </Masthead>

      {/* Body — scrolls; card column + retention-health sidebar, stacked under
          the card on a phone (side by side it squeezed the card to a sliver). */}
      <div className="ses-scroll">
        <div
          className="ses-page"
          style={{
            maxWidth: 1010,
            display: "grid",
            // The pass is over: nothing is left beside the page to count.
            gridTemplateColumns:
              narrow || session.finished
                ? "minmax(0, 1fr)"
                : "minmax(0, 1fr) minmax(0, 252px)",
            gap: narrow ? 44 : 64,
            alignItems: "start",
          }}
        >
          <div style={{ minWidth: 0 }}>
            {session.finished ? (
              <>
                <Finished
                  litNodes={litNodes}
                  adherence={adherence}
                  litToday={litToday}
                  onToggleReminder={onToggleReminder}
                  exitLabel={t.leave[backTo]}
                  onExit={onExit}
                />
                {/* The last answer of the pass can be taken back too. */}
                {canUndo && onUndo && <CardTools canUndo onUndo={onUndo} />}
              </>
            ) : (
              <>
                <QueueRail session={session} content={content} />
                <ActiveCard
                  card={card}
                  session={session}
                  topic={topic}
                  nodeLabel={nodeLabel ?? t.thisNode}
                  compact={narrow}
                  onFlip={onFlip}
                  onGrade={onGrade}
                  onToggleAside={onToggleAside}
                  onExplained={onExplained}
                  onReteach={onReteach}
                  onContinue={onContinue}
                />
                {onUndo && onSuspend && (
                  <CardTools canUndo={canUndo} onUndo={onUndo} onSuspend={onSuspend} />
                )}
              </>
            )}
          </div>

          {!session.finished && <Sidebar content={content} budget={budget} />}
        </div>
      </div>
    </Sheet>
  );
}

/** Re-render when the page becomes visible again. */
function useVisibleTick(): void {
  const [, setTick] = useState(0);
  useEffect(() => {
    const on = () => {
      if (document.visibilityState === "visible") setTick((n) => n + 1);
    };
    document.addEventListener("visibilitychange", on);
    return () => document.removeEventListener("visibilitychange", on);
  }, []);
}

/** Below the phone breakpoint — the layout stacks and the card tightens. */
function useNarrow(): boolean {
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia(`(max-width: ${layout.phone - 1}px)`);
    const on = () => setNarrow(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return narrow;
}

/** What's left of each queue, the card on screen's in full ink. */
function QueueCounts({
  session,
  content,
}: {
  session: RetainSession;
  content: RetainContent;
}) {
  const t = useT(STRINGS);
  const counts = retainCounts(session, content);
  const current = session.finished
    ? undefined
    : (reviewCard(session, content).queue ?? "review");
  const names: Record<ReviewQueue, string> = {
    new: t.queueNew,
    learning: t.queueLearning,
    review: t.queueReview,
  };
  return (
    <span data-testid="queue-counts" style={{ display: "inline-flex", gap: 14 }}>
      {(["new", "learning", "review"] as const)
        // An empty pile is only news while its card is on the table.
        .filter((q) => counts[q] > 0 || current === q)
        .map((q) => (
          <span
            key={q}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              color: current === q ? color.ink : color.inkFaint,
            }}
          >
            <span
              aria-hidden
              style={{
                width: 6,
                height: 6,
                transform: "rotate(45deg)",
                background: QUEUE_COLOR[q],
              }}
            />
            {names[q]} {counts[q]}
          </span>
        ))}
    </span>
  );
}

/** The queue as a physical rail: one segment per card, tinted by the grade it
 *  was given, so the deck's shape is visible without counting cards. */
function QueueRail({
  session,
  content,
}: {
  session: RetainSession;
  content: RetainContent;
}) {
  const t = useT(STRINGS);
  const grades = Object.fromEntries(reviewGrades().map((g) => [g.key, g.color]));
  // The deck, not the content: a missed card is on the rail twice, and its
  // second slot stays unanswered until it has actually been answered again.
  const deck = retainDeck(session, content);
  return (
    <div style={{ marginBottom: 20 }}>
      <div style={{ display: "flex", gap: 4 }}>
        {deck.map((c, i) => {
          const graded = session.done[i];
          const current = i === session.idx && !session.finished;
          return (
            <div
              key={`${c.id}-${i}`}
              style={{
                flex: 1,
                height: 3,
                borderRadius: 2,
                background: graded
                  ? grades[graded]
                  : current
                    ? color.inkSoft
                    : "rgba(var(--ink),.13)",
                transition: transition(["background", "opacity"], "slow", "enter"),
                animation: current ? "railPulse 2.2s ease-in-out infinite" : undefined,
              }}
            />
          );
        })}
      </div>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginTop: 9,
          gap: 12,
          flexWrap: "wrap",
          ...scale.note,
          ...figures,
          color: color.inkMuted,
        }}
      >
        <span>{t.cardOf(Math.min(session.idx + 1, deck.length), deck.length)}</span>
        <QueueCounts session={session} content={content} />
      </div>
    </div>
  );
}
