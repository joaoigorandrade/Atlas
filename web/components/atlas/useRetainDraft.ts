"use client";

// The Retain card factory's side of Review: which nodes still need cards,
// warming that draft ahead of the click, and drafting the rest behind an open
// queue so the learner never waits on a model to review what is already due.

import { useLive } from "@/components/atlas/useLive";
import { useCallback, useEffect, useRef } from "react";
import {
  afterClose,
  openGapIds,
  phasePlan,
  RETAIN_DRAFT_NODES,
  reviewableNodes,
  sectionText,
  retainReducer,
  uncoveredNodes,
  type ConceptNode,
  type RetainContent,
  type ReviewCard,
} from "@/lib/curriculum";
import { toReviewCard, type StoredCard } from "@/lib/fsrs";
import { fetchRetain, fetchStream, retainRequest } from "@/lib/api";
import { logWarning } from "@/lib/log";
import type { Language } from "@/lib/i18n";
import {
  MAX_BACKGROUND_DRAFTS,
  seedDrafted,
  withFiled,
} from "@/components/atlas/retainDraft";
import type { ToastChannel } from "@/components/atlas/useToast";
import type { RunState } from "@/components/atlas/useRunState";
import type { SessionState } from "@/components/atlas/useSessionState";
import type { createWarmQueue } from "@/lib/warm";

type RetainParams = Parameters<typeof retainRequest>[0];

export function useRetainDraft(deps: {
  run: RunState;
  sessions: SessionState;
  warm: ReturnType<typeof createWarmQueue>;
  toast: ToastChannel;
  languageRef: React.RefObject<Language>;
  /** Cards dealt into the open pass. Must be stable. */
  onDealt: (cards: ReviewCard[]) => void;
  /** Whether the open pass takes this map's fresh cards (a continent's doesn't). */
  dealsInto: () => boolean;
}) {
  const { run, sessions, warm, toast, languageRef } = deps;
  const dealsIntoRef = useLive(deps.dealsInto);
  const {
    formRef,
    graphRef,
    statesRef,
    consumeCacheRef,
    cardsRef,
    topicIdRef,
    setCards,
    retainContentRef,
    phasesDoneRef,
    shakyReasonsRef,
  } = run;
  const { setRetain, retainRef } = sessions;
  const { showToast, tc } = toast;
  // A ref, so a fresh closure from the caller each render costs nothing here.
  const onDealtRef = useRef(deps.onDealt);
  onDealtRef.current = deps.onDealt;
  const onDealt = useCallback((cards: ReviewCard[]) => onDealtRef.current(cards), []);
  const drafting = useRef(false);

  /**
   * What the Review queue would generate right now: the card factory only runs
   * for touched nodes that have no factory card yet (a node carded only by
   * Connect or Drill still needs the card that asks for the node itself).
   * Derived in one place so a warm and the real entry address the same cache
   * row. `store` overrides the rendered cards while a draft run is filing;
   * `passing` plans as if that node's Perform had just passed (`afterClose`). */
  const retainPlan = useCallback(
    (store: readonly StoredCard[] = cardsRef.current, passing?: ConceptNode) => {
      const budgetMin = Math.min(15, Math.max(5, Math.round(formRef.current.target / 2)));
      let states = statesRef.current;
      let done = phasesDoneRef.current;
      if (passing) {
        const after = afterClose(phasePlan(passing), done[passing.id] ?? [], "perform", {
          held: shakyReasonsRef.current[passing.id],
          gaps: openGapIds(graphRef.current, passing.id).length,
        });
        states = { ...states, [passing.id]: after.state };
        done = { ...done, [passing.id]: after.done };
      }
      const touched = reviewableNodes(
        graphRef.current.nodes,
        states,
        formRef.current.goal,
        done,
      );
      // One draft covers one draft's worth of nodes. Sending every uncovered
      // node asked for more cards than the factory will ever return, so the
      // surplus was silently dropped; the background run drafts the rest.
      const uncovered = uncoveredNodes(touched, store).slice(0, RETAIN_DRAFT_NODES);
      return {
        budgetMin,
        touched,
        uncovered,
        key: `retain:${uncovered.map((n) => n.id).join(",")}`,
        params: {
          topic: formRef.current.topic,
          budgetMin,
          nodes: uncovered.map((n) => ({
            id: n.id,
            label: n.label,
            state: states[n.id]!,
            ...(n.summary ? { summary: n.summary } : null),
            // What the reading taught, so each key idea gets its own card.
            takeaways: consumeCacheRef.current[n.id]?.map((c) => c.takeaway),
            // And the reading itself, so a deck can cover all of it.
            reading: consumeCacheRef.current[n.id]?.map(sectionText).join("\n\n"),
          })),
          interests: formRef.current.interests,
          language: languageRef.current,
        },
      };
    },
    [
      cardsRef,
      formRef,
      graphRef,
      statesRef,
      consumeCacheRef,
      languageRef,
      phasesDoneRef,
      shakyReasonsRef,
    ],
  );

  /** Draft the day's new cards ahead of the click — or, given a node, the ones
   *  its Perform pass will ask for. The result is discarded: its point is
   *  filling the shared cache so opening Review is a lookup. */
  const warmRetain = useCallback(
    (passing?: ConceptNode) => {
      const plan = retainPlan(undefined, passing);
      if (plan.uncovered.length === 0) return;
      warm.warm(plan.key, () => fetchRetain(plan.params, { prefetch: true }));
    },
    [retainPlan, warm],
  );

  // A Perform pass opens Review on the node's first draft, over half a minute
  // of writing, and the pass is minutes off when Perform opens — so the draft
  // starts then. Only with the reading in hand: it is part of the draft's key,
  // and the pass will have it.
  const performing = sessions.perform?.nodeId;
  useEffect(() => {
    const node = graphRef.current.nodes.find((n) => n.id === performing);
    if (node && consumeCacheRef.current[node.id]) warmRetain(node);
  }, [performing, graphRef, consumeCacheRef, warmRetain]);

  /** Freshly drafted cards, dealt at the end of the open pass. */
  const dealFresh = useCallback(
    (seeded: StoredCard[], quiet = false) => {
      const cur = retainRef.current;
      const content = retainContentRef.current;
      if (!cur || !content || cur.finished || !dealsIntoRef.current()) return;
      const now = new Date();
      const cards = seeded.map((c) => toReviewCard(c, now, languageRef.current));
      if (cards.length === 0) return;
      setRetain((prev) =>
        prev && retainContentRef.current
          ? retainReducer(prev, { type: "deal", cards }, retainContentRef.current)
          : prev,
      );
      onDealt(cards);
      if (!quiet) showToast(tc().cardsDealt(cards.length));
    },
    [
      languageRef,
      onDealt,
      retainContentRef,
      retainRef,
      setRetain,
      showToast,
      tc,
      dealsIntoRef,
    ],
  );

  /**
   * Draft cards for the rest of the uncovered nodes behind an open queue —
   * one draft's worth at a time, never blocking the review. `filed` is cards
   * already drafted this open that React may not have rendered yet.
   */
  const draftInBackground = useCallback(
    async (filed: StoredCard[] = []) => {
      if (drafting.current) return;
      drafting.current = true;
      const topicId = topicIdRef.current;
      const known = () => withFiled(cardsRef.current, filed);
      try {
        for (let i = 0; i < MAX_BACKGROUND_DRAFTS; i++) {
          const plan = retainPlan(known());
          if (plan.uncovered.length === 0) break;
          // Through the warm queue: a warm of this same draft may be in flight,
          // and calling past it paid for the deck twice.
          const content = await warm.run(plan.key, () => fetchRetain(plan.params), true);
          // The learner opened another map meanwhile: these are not its cards.
          if (topicIdRef.current !== topicId) break;
          const seeded = seedDrafted(content, known());
          // Nothing new — the model skipped these nodes; the next open retries.
          if (seeded.length === 0) break;
          filed.push(...seeded);
          setCards((prev) => withFiled(prev, seeded));
          dealFresh(seeded);
        }
      } catch (err) {
        logWarning("retain_background_draft_failed", err);
      } finally {
        drafting.current = false;
      }
    },
    [cardsRef, dealFresh, retainPlan, setCards, topicIdRef, warm],
  );

  /**
   * The first draft, for a learner with nothing due. One node's deck is over
   * half a minute of writing, so it streams: `fetch` resolves on the first
   * card, `ready` opens Review on it, and every later card is filed and dealt
   * into the pass as it is written. Background drafting waits for the stream
   * to end — until then its nodes look uncovered and would be drafted twice.
   */
  const firstDraft = useCallback(
    (params: RetainParams, open: (store: StoredCard[]) => boolean) => {
      const held = cardsRef.current;
      const now = new Date();
      const filed: StoredCard[] = [];
      let opened = false;
      let streamed = Promise.resolve();
      const file = (cards: ReviewCard[]) => {
        const seeded = seedDrafted({ ...params, cards }, held, now, filed.length);
        filed.push(...seeded);
        setCards((prev) => withFiled(prev, seeded));
        if (opened) dealFresh(seeded, true);
      };
      const fetch = () =>
        new Promise<RetainContent>((resolve, reject) => {
          let seen = false;
          const card = (c: ReviewCard) => {
            file([c]);
            resolve({ budgetMin: params.budgetMin, cards: [] });
          };
          streamed = fetchStream({ ...retainRequest(params), stream: true }, (f) => {
            if (f.partial) return;
            if (f.p === "cards") {
              seen = true;
              card(f.v as ReviewCard);
            }
            // A cache hit replays the stored deck alone.
            else if (f.p === "content" && !seen)
              (f.v as RetainContent).cards.forEach(card);
          }).then(() => {});
          // Past the first card this is a short deck already on screen.
          streamed.catch((err) => {
            reject(err);
            if (filed.length) logWarning("retain_stream_failed", err);
          });
        });
      const ready = (content: RetainContent) => {
        // Joined a warm of the same draft: the whole deck, at once.
        if (content.cards.length) file(content.cards);
        opened = open(withFiled(cardsRef.current, filed));
        if (opened)
          void streamed.then(
            () => draftInBackground(filed),
            () => {},
          );
      };
      return { fetch, ready };
    },
    [cardsRef, dealFresh, draftInBackground, setCards],
  );

  return { retainPlan, warmRetain, draftInBackground, firstDraft };
}
