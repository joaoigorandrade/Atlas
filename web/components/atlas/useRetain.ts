"use client";

// The daily Review queue: drafting the day's cards, turning them, grading them
// into FSRS, and the alive-loop back into the map on a miss. Lifted out of
// `useSpiral` on the `usePerform` precedent — Review is a global surface, not
// a rung the spiral hands into (it only ever opens it).

import type { CardExplanation } from "@/lib/cardExplain";
import { useCallback, useEffect, useRef } from "react";
import {
  CONFIDENCE_FELT,
  earnsRetained,
  retainReducer,
  retainStart,
  reviewCard,
  type ConceptNode,
  type ReviewCard,
  type ReviewGrade,
} from "@/lib/curriculum";
import {
  returnsThisPass,
  reviewStoredCard,
  toReviewCard,
  type StoredCard,
} from "@/lib/fsrs";
import { forecastRows, hasReviewWork, retainContentFromStore } from "@/lib/fsrsQueue";
import { judgeCardAnswer } from "@/components/atlas/recallJudge";
import type { Language } from "@/lib/i18n";
import { createGradeSync, type GradeSync } from "@/components/atlas/gradeSync";
import { useRetainDraft } from "@/components/atlas/useRetainDraft";
import { useRetainUndo, type UndoEntry } from "@/components/atlas/useRetainUndo";
import { useReviewStore } from "@/components/atlas/useReviewStore";
import { useLive } from "@/components/atlas/useLive";
import type { Screen } from "@/components/atlas/screen";
import type { ToastChannel } from "@/components/atlas/useToast";
import type { RunState } from "@/components/atlas/useRunState";
import type { SessionState } from "@/components/atlas/useSessionState";
import type { Generation } from "@/components/atlas/useGeneration";
import type { createWarmQueue } from "@/lib/warm";

/** Time on one card past which the measurement is a phone left on a table. */
const MAX_CARD_MS = 10 * 60_000;

export function useRetain(deps: {
  run: RunState;
  sessions: SessionState;
  gen: Generation;
  toast: ToastChannel;
  warm: ReturnType<typeof createWarmQueue>;
  languageRef: React.RefObject<Language>;
  setScreen: React.Dispatch<React.SetStateAction<Screen>>;
  later: (fn: () => void, ms: number) => void;
  /** The reading — where a missed card's re-teach goes back into the loop. */
  enterSession: (node: ConceptNode) => void;
}) {
  const { run, sessions, gen, toast, warm, languageRef, setScreen, later, enterSession } =
    deps;
  const {
    graphRef,
    cards,
    cardsRef,
    setRetainContent,
    retainContentRef,
    recordCalib,
    switchMap,
  } = run;
  // The pass's cards: the run's, or every map of a continent as one deck.
  const { store, deck } = useReviewStore(run);
  const storeRef = useLive(store);
  const { setRetain, retainRef } = sessions;
  const { generate } = gen;
  const { showToast, tc } = toast;

  // Grades go to the server as grades (`gradeSync`); the store's copy is the
  // server's to write. When it overrules ours — a stale copy refused, an undo
  // answered — its card replaces the local one.
  const syncRef = useRef<GradeSync | null>(null);
  /** Drops an undo the server just overruled (set below, once the undo exists). */
  const forgetUndoRef = useRef<(cardId: string) => void>(() => undefined);
  useEffect(() => {
    const sync = createGradeSync((topicId, card, refused) => {
      const id = storeRef.current.adopt(topicId, card);
      // A refused grade wrote nothing: its undo would take back another's.
      if (id && refused) forgetUndoRef.current(id);
    });
    syncRef.current = sync;
    return () => {
      sync.dispose();
      syncRef.current = null;
    };
  }, [storeRef]);

  // The forecast beside an open pass follows the store: it was read once at
  // open, so a draft landing behind it, or a grade, left it counting the old
  // due cards.
  useEffect(() => {
    setRetainContent((prev) =>
      prev
        ? {
            ...prev,
            forecast: forecastRows(deck?.cards ?? cards, new Date(), languageRef.current),
          }
        : prev,
    );
  }, [cards, deck, setRetainContent, languageRef]);

  /** When the card on screen was dealt — the review log's duration. */
  const shownAtRef = useRef(0);
  const { undoRef, canUndo, setUndo, retainSuspend, retainUndo } = useRetainUndo({
    run,
    sessions,
    toast,
    syncRef,
    shownAtRef,
    store,
  });
  forgetUndoRef.current = (cardId) => {
    if (undoRef.current?.kind === "grade" && undoRef.current.card.id === cardId)
      setUndo(null);
  };

  const { retainPlan, warmRetain, draftInBackground, firstDraft } = useRetainDraft({
    run,
    sessions,
    warm,
    toast,
    languageRef,
    // Cards dealt after a grade are kept by its undo.
    onDealt: (cards) => undoRef.current?.dealt.push(...cards),
    // A continent's pass holds its own deck: a draft for the open map waits
    // for that map's next pass.
    dealsInto: () => !storeRef.current.deckRef.current,
  });

  /** Open a pass over these cards — the run's, or a continent's deck. The
   *  queue reads from the real card store (#21): due cards, real intervals on
   *  the grade buttons, forecast from actual due dates. */
  const openPass = useCallback(
    (from: StoredCard[], budgetMin: number): boolean => {
      if (!hasReviewWork(from)) {
        showToast(tc().queueClear);
        return false;
      }
      setRetainContent(
        retainContentFromStore(from, budgetMin, new Date(), languageRef.current),
      );
      setRetain(retainStart());
      setUndo(null);
      shownAtRef.current = Date.now();
      setScreen("review");
      return true;
    },
    [showToast, tc, setRetainContent, languageRef, setRetain, setUndo, setScreen],
  );

  /**
   * Open the daily Review queue — a global surface. Cards already due open at
   * once; cards for newly learned concepts are drafted behind them and dealt
   * into the pass as they land. Only a learner with nothing due at all waits
   * on the first draft.
   */
  const enterReview = useCallback(() => {
    store.close();
    const { budgetMin, touched, uncovered, key, params } = retainPlan();
    const openFrom = (from: StoredCard[]) => openPass(from, budgetMin);
    if (touched.length === 0) {
      showToast(tc().nothingToReview);
      return;
    }
    if (hasReviewWork(cardsRef.current)) {
      openFrom(cardsRef.current);
      if (uncovered.length) void draftInBackground();
      return;
    }
    if (uncovered.length === 0) {
      openFrom(cardsRef.current);
      return;
    }
    // Nothing due yet: the first draft is what there is to review.
    const draft = firstDraft(params, openFrom);
    generate(key, tc().kickerRetain, tc().draftingCards, draft.fetch, draft.ready);
  }, [
    tc,
    generate,
    retainPlan,
    showToast,
    cardsRef,
    draftInBackground,
    firstDraft,
    openPass,
    store,
  ]);

  /** One pass over every map of a continent: their due cards as one deck,
   *  sorted together (learning steps, then the most overdue reviews, then new
   *  cards — whichever map each is from). Nothing is drafted here: a map's
   *  new concepts are carded from its own pass. */
  const enterContinentReview = useCallback(
    (continentId: string) => {
      const d = store.openContinent(continentId);
      if (!openPass(d.cards, retainPlan().budgetMin)) store.close();
    },
    [store, openPass, retainPlan],
  );

  /** A dealt card with its grade buttons read off the store as of now. The
   *  labels were computed when the deck opened, and a pass left open for an
   *  hour showed intervals an hour stale. */
  const relabel = useCallback(
    (card: ReviewCard): ReviewCard => store.relabel(card, languageRef.current),
    [store, languageRef],
  );

  /** Turn the card — and when an answer was written or spoken first (W4.3),
   *  ask whether it came back, as a one-row retrieval (the Recall judge). The
   *  verdict is a suggestion on the grade buttons, never a grade. */
  const retainFlip = (sure?: number, said?: string) => {
    const cur = retainRef.current;
    const content = retainContentRef.current;
    if (!cur || !content) return;
    setRetain(retainReducer(cur, { type: "flip", sure, said }, content));
    const answer = said?.trim();
    if (!answer || cur.stage !== "question") return;
    const card = reviewCard(cur, content);
    judgeCardAnswer(card, answer, {
      topic: store.subject(card.node),
      nodeLabel: store.label(card.node) ?? "",
      language: languageRef.current,
    })
      .then(({ grade, read }) =>
        setRetain((prev) =>
          prev && retainContentRef.current
            ? retainReducer(
                prev,
                { type: "suggest", idx: cur.idx, grade, read },
                retainContentRef.current,
              )
            : prev,
        ),
      )
      // The flip stands without it: the grade was always the learner's.
      .catch(() => undefined);
  };

  const retainToggleAside = () => {
    setRetain((prev) => {
      if (!prev || !retainContentRef.current) return prev;
      return retainReducer(prev, { type: "toggleAside" }, retainContentRef.current);
    });
  };

  const retainContinue = () => {
    shownAtRef.current = Date.now();
    setRetain((prev) => {
      if (!prev || !retainContentRef.current) return prev;
      return retainReducer(prev, { type: "continue" }, retainContentRef.current);
    });
  };

  const nodeLabel = (id: string) => store.label(id) ?? tc().thisNode;

  /**
   * Grade a card — feeds FSRS and advances. "Again" is the alive-loop: the
   * fail stage opens and the card's node is flagged Shaky, so retention
   * failure re-enters Phase 1.
   */
  const retainGrade = (grade: ReviewGrade) => {
    const cur = retainRef.current;
    const content = retainContentRef.current;
    // Only a turned card is graded: a second press on the fail stage would
    // otherwise review the card twice.
    if (!cur || !content || (cur.stage !== "reveal" && cur.stage !== "aside")) return;
    const card = reviewCard(cur, content);
    // Every trip is a real review, as in Anki: the store holds the card as the
    // last grade left it, so a second answer schedules from the step the first
    // one put it on. A card the scheduler brings back inside the learn-ahead
    // window is dealt again before the pass ends, with that step's intervals.
    const firstTrip = cur.idx < content.cards.length;
    const held = store.find(card.id);
    const now = new Date();
    const durationMs = Math.min(
      MAX_CARD_MS,
      Math.max(0, now.getTime() - shownAtRef.current),
    );
    const graded = held ? reviewStoredCard(held, grade, now, durationMs) : undefined;
    const next = graded?.card;
    const returns =
      next && !next.suspended && returnsThisPass(next, now)
        ? toReviewCard(next, now, languageRef.current)
        : undefined;
    const after = retainReducer(cur, { type: "grade", grade, returns }, content);
    setRetain(after);
    if (after.stage !== "failed") shownAtRef.current = Date.now();
    if (held && next) {
      // The local copy moves now, so the requeue and the next buttons read it;
      // the server's copy moves with the grade itself (`gradeSync`).
      store.put(next);
      const to = store.route(next.id);
      if (to)
        syncRef.current?.push({
          kind: "grade",
          topicId: to.topicId,
          cardId: to.id,
          grade,
          reviewedAt: now.toISOString(),
          durationMs,
          expectReps: held.fsrs.reps ?? 0,
        });
    }
    // The flip's confidence tap, against whether it came back at all — read
    // off the judged answer when there was one (W4.3): a grade given after
    // seeing the back is the fluency this reading exists to catch.
    const cameBack = (cur.suggest?.grade ?? grade) !== "again";
    // Calibration is the run's: another map's card isn't sampled into it.
    const liveNode = store.liveNode(card.node);
    if (firstTrip && cur.sure !== undefined && liveNode !== undefined)
      recordCalib(liveNode, CONFIDENCE_FELT[cur.sure], cameBack ? 100 : 0);
    // Real review history — what finally earns "Retained ✓" (#13) — and only
    // across a real interval: read off the card *before* this grade moved it.
    let retained: string | undefined;
    if (held && earnsRetained(grade, held.fsrs)) {
      retained = card.node;
      store.setRetained(card.node, true);
    }
    // A miss never touches the map (docs/PLAN-FLOW.md §5): the card shows its
    // re-explanation and a way back to the section, and FSRS re-deals it.
    const shaky: UndoEntry["shaky"] = undefined;
    // A leech is pulled from rotation by the grade itself; the fail stage's
    // re-teach is the way back to it.
    if (graded?.leech) showToast(tc().cardLeech(nodeLabel(card.node)));
    setUndo(
      held
        ? { kind: "grade", before: cur, card: held, dealt: [], shaky, retained }
        : null,
    );
  };

  const retainReteach = () => {
    const cur = retainRef.current;
    const content = retainContentRef.current;
    if (!cur || !content) return;
    const card = reviewCard(cur, content);
    // Another map's card goes back to its own map: open it.
    const other = store.foreignSubject(card.node);
    const own = store.liveNode(card.node);
    const node = graphRef.current.nodes.find((n) => n.id === own);
    setRetain(null);
    setUndo(null);
    store.close();
    if (other) {
      switchMap(other);
    } else if (node) {
      enterSession(node);
      later(() => showToast(tc().reEnteringLoop(node.label)), 420);
    } else {
      setScreen("map");
    }
  };

  const exitReview = () => {
    // A continent's pass goes back to the continent it was opened from.
    setScreen(store.deckRef.current ? "continent" : "map");
    store.close();
    setRetain(null);
    setUndo(null);
  };

  return {
    retainPlan,
    warmRetain,
    enterReview,
    enterContinentReview,
    /** Everything the Review sheet calls, under the props it takes them as. */
    reviewActions: {
      // The card's own map's topic, read as the sheet renders — the card
      // aside writes within it.
      topic: store.passTopic(sessions.retain, run.retainContent),
      nodeLabel: store.passLabel(sessions.retain, run.retainContent),
      backTo: deck ? ("continent" as const) : ("map" as const),
      onExit: exitReview,
      onFlip: retainFlip,
      onGrade: retainGrade,
      onToggleAside: retainToggleAside,
      // Saved on the card, so the card diff files it and it's never written twice.
      onExplained: (id: string, explain: CardExplanation) =>
        store.putContent(id, (c) => ({ ...c, explain })),
      onReteach: retainReteach,
      onContinue: retainContinue,
      relabel,
      canUndo,
      onUndo: retainUndo,
      onSuspend: retainSuspend,
    },
  };
}
