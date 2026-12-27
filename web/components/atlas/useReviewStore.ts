"use client";

// Where the open Review pass reads and writes its cards.
//
// A map's pass is the live run's card store, as it always was. A continent's
// pass (`continentDeck.ts`) is every member map's cards as one namespaced
// deck: each write lands on the deck, and is routed through to the map it
// came from — the live run's store when that map is the one open, the
// library's copy (`maps`) otherwise — so the dashboard and the continent count
// what was just reviewed. Grades and suspensions still go to the server per
// map, by the id this hands back (`route`).

import { useCallback, useMemo, useRef, useState } from "react";
import { logWarning } from "@/lib/log";
import { patchNodes, putCards } from "@/lib/persistence";
import { withRetry } from "@/lib/retry";
import { intervalLabels, type StoredCard } from "@/lib/fsrs";
import {
  reviewCard,
  type RetainContent,
  type RetainSession,
  type ReviewCard,
} from "@/lib/curriculum";
import type { Language } from "@/lib/i18n";
import type { RunState } from "@/components/atlas/useRunState";
import { useLive } from "@/components/atlas/useLive";
import {
  buildDeck,
  deckNodeLabel,
  keyCard,
  unkey,
  unkeyCard,
  type ContinentDeck,
} from "@/components/atlas/continentDeck";

export function useReviewStore(run: RunState) {
  const {
    cardsRef,
    setCards,
    topicIdRef,
    graphRef,
    formRef,
    maps,
    setMaps,
    setReviewedNodes,
  } = run;
  const mapsRef = useLive(maps);
  const [deck, setDeckState] = useState<ContinentDeck | null>(null);
  const deckRef = useRef<ContinentDeck | null>(null);
  const setDeck = useCallback((d: ContinentDeck | null) => {
    deckRef.current = d;
    setDeckState(d);
  }, []);

  /** Write a plain card to its own map: the run's store, or the library's. */
  const writeThrough = useCallback(
    (topicId: string, card: StoredCard) => {
      if (topicId === topicIdRef.current)
        setCards((prev) => prev.map((c) => (c.id === card.id ? card : c)));
      setMaps((prev) =>
        prev.map((t) =>
          t.id === topicId
            ? { ...t, cards: (t.cards ?? []).map((c) => (c.id === card.id ? card : c)) }
            : t,
        ),
      );
    },
    [setCards, setMaps, topicIdRef],
  );

  const store = useMemo(() => {
    const all = (): StoredCard[] => deckRef.current?.cards ?? cardsRef.current;

    /** A pass card's map and its id there. */
    const route = (id: string): { topicId: string; id: string } | null => {
      if (deckRef.current) return unkey(id);
      const topicId = topicIdRef.current;
      return topicId ? { topicId, id } : null;
    };

    /** Replace a pass card (as the pass holds it) wherever it lives. */
    const put = (card: StoredCard) => {
      const d = deckRef.current;
      if (!d) {
        setCards((prev) => prev.map((c) => (c.id === card.id ? card : c)));
        return;
      }
      setDeck({ ...d, cards: d.cards.map((c) => (c.id === card.id ? card : c)) });
      const r = unkey(card.id);
      if (r) writeThrough(r.topicId, unkeyCard(card));
    };

    /** Does this pass node belong to the map open in the run? */
    const isLive = (node: string) =>
      !deckRef.current || unkey(node)?.topicId === topicIdRef.current;

    /** A node of the live run, by its own id — or undefined for another map's. */
    const liveNode = (node: string) => {
      if (!deckRef.current) return node;
      const r = unkey(node);
      return r && r.topicId === topicIdRef.current ? r.id : undefined;
    };

    /** "Retained ✓" on a node, or taken back: the run's own list, or the
     *  other map's node row. */
    const setRetained = (node: string, on: boolean) => {
      const own = liveNode(node);
      if (own !== undefined) {
        setReviewedNodes((prev) =>
          on
            ? prev.includes(own)
              ? prev
              : [...prev, own]
            : prev.filter((n) => n !== own),
        );
        return;
      }
      const r = unkey(node);
      if (!r) return;
      setMaps((prev) =>
        prev.map((t) =>
          t.id === r.topicId
            ? {
                ...t,
                reviewedNodes: on
                  ? [...new Set([...t.reviewedNodes, r.id])]
                  : t.reviewedNodes.filter((n) => n !== r.id),
              }
            : t,
        ),
      );
      withRetry(() => patchNodes(r.topicId, [{ id: r.id, reviewed: on }])).catch(
        (err: unknown) => logWarning("continent_retained_failed", err),
      );
    };

    /** What a card is about — the judge's topic and the aside's. */
    const subject = (node: string): string => {
      const d = deckRef.current;
      const r = d ? unkey(node) : null;
      return (r && d?.owners[r.topicId]?.subject) || formRef.current.topic;
    };

    /** The node's label, read off whichever map it belongs to. */
    const label = (node: string): string | undefined =>
      deckRef.current
        ? deckNodeLabel(deckRef.current, node)
        : graphRef.current.nodes.find((n) => n.id === node)?.label;
    const passNode = (cur: RetainSession | null, content: RetainContent | null) =>
      cur && content?.cards.length ? reviewCard(cur, content).node : undefined;

    return {
      deckRef,
      all,
      find: (id: string) => all().find((c) => c.id === id),
      route,
      put,
      isLive,
      liveNode,
      setRetained,
      label,
      subject,
      /** The topic of the card on screen — the aside is written within it. */
      passTopic: (cur: RetainSession | null, content: RetainContent | null): string => {
        const node = passNode(cur, content);
        return node ? subject(node) : formRef.current.topic;
      },
      /** The label of the card on screen's node, whichever map it is from. */
      passLabel: (cur: RetainSession | null, content: RetainContent | null) => {
        const node = passNode(cur, content);
        return node ? label(node) : undefined;
      },
      /** A dealt card with its grade buttons read off its stored copy now. */
      relabel: (card: ReviewCard, lang: Language): ReviewCard => {
        const held = all().find((c) => c.id === card.id);
        return held ? { ...card, fsrs: intervalLabels(held, new Date(), lang) } : card;
      },
      /** The map a pass node belongs to, if it is another than the live one. */
      foreignSubject: (node: string): string | undefined => {
        const d = deckRef.current;
        const r = d ? unkey(node) : null;
        return r && r.topicId !== topicIdRef.current
          ? d?.owners[r.topicId]?.subject
          : undefined;
      },
      /** A card the server overruled, by its own map's id: its pass id, or
       *  null when this pass doesn't hold it. */
      adopt: (topicId: string, card: StoredCard): string | null => {
        const d = deckRef.current;
        if (!d) {
          if (topicId !== topicIdRef.current) return null;
          setCards((prev) => prev.map((c) => (c.id === card.id ? card : c)));
          return card.id;
        }
        if (!d.owners[topicId]) {
          writeThrough(topicId, card);
          return null;
        }
        const keyed = keyCard(topicId, card);
        setDeck({ ...d, cards: d.cards.map((c) => (c.id === keyed.id ? keyed : c)) });
        writeThrough(topicId, card);
        return keyed.id;
      },
      /** A card's content changed (its aside written): saved on its map. A map
       *  other than the live one has no card diff, so it is sent here. */
      putContent: (id: string, edit: (c: StoredCard) => StoredCard) => {
        const held = all().find((c) => c.id === id);
        if (!held) return;
        const card = edit(held);
        put(card);
        const r = route(card.id);
        if (deckRef.current && r && r.topicId !== topicIdRef.current)
          withRetry(() => putCards(r.topicId, [unkeyCard(card)])).catch((err: unknown) =>
            logWarning("continent_card_put_failed", err),
          );
      },
      /** Open a continent's pass, or with null the whole library's: every
       *  member map's cards as one deck. */
      openContinent: (continentId: string | null): ContinentDeck => {
        const live = topicIdRef.current;
        const d = buildDeck(
          continentId,
          mapsRef.current
            .filter((t) => !continentId || t.continent?.id === continentId)
            .map((t) => ({
              topicId: t.id,
              subject: t.subject,
              graph: t.id === live ? graphRef.current : t.graph,
              cards: t.id === live ? cardsRef.current : (t.cards ?? []),
            })),
        );
        setDeck(d);
        return d;
      },
      close: () => setDeck(null),
    };
  }, [
    cardsRef,
    setCards,
    topicIdRef,
    graphRef,
    formRef,
    mapsRef,
    setMaps,
    setReviewedNodes,
    setDeck,
    writeThrough,
  ]);
  return { store, deck };
}

export type ReviewStore = ReturnType<typeof useReviewStore>["store"];
