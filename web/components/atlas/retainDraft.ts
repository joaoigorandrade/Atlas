// Turning a Retain draft into stored cards. Pure — the hook decides when.

import {
  isFactoryCard,
  traceOf,
  uncoveredNodes,
  type RetainContent,
  type ReviewCard,
} from "@/lib/curriculum";
import { newStoredCard, type StoredCard } from "@/lib/fsrs";

/** How many further drafts one Review open runs behind the open queue. Each
 *  covers `RETAIN_DRAFT_NODES` nodes, so this is how many newly learned
 *  concepts get cards before the next open picks up the rest. */
export const MAX_BACKGROUND_DRAFTS = 4;

/** What a card asks, whatever its id. */
const asks = (node: string, c: Pick<ReviewCard, "front" | "cloze">) =>
  `${node}|${(c.front ?? c.cloze?.join("_") ?? "").toLowerCase().replace(/\s+/g, " ")}`;

/**
 * The drafted cards worth filing, as brand-new scheduled cards.
 *
 * A node that gained a full deck while this draft was out (an earlier draft
 * landed, another device drafted one) keeps the one it has — filing these as
 * well would deal the same fact twice. One cut short is topped up with the
 * cards it does not hold: a question already held is skipped. Connect and Drill cards don't count:
 * they never ask for the node itself.
 */
export function seedDrafted(
  content: RetainContent,
  held: readonly StoredCard[],
  now: Date = new Date(),
  /** Cards this draft already filed: a streamed draft files one at a time. */
  from = 0,
): StoredCard[] {
  const factory = held.filter(isFactoryCard);
  const nodes = [...new Set(content.cards.map((c) => c.node))].map((id) => ({ id }));
  const short = new Set(uncoveredNodes(nodes, factory).map((n) => n.id));
  const taken = new Set(factory.map((c) => asks(c.nodeId, c)));
  const stamp = now.getTime();
  return content.cards
    .filter((c) => short.has(c.node) && !taken.has(asks(c.node, c)))
    .map((c, i) =>
      newStoredCard(
        {
          id: `${c.node}-retain-${stamp}-${from + i}`,
          nodeId: c.node,
          type: c.type,
          source: c.source,
          cloze: c.cloze,
          answer: c.answer,
          front: c.front,
          back: c.back,
          reExplain: c.reExplain,
          // Its trace: what it asks and where that came from, so a lapse can
          // name the idea and `spreadSiblings` can deal its twins apart.
          ...traceOf(c),
        },
        now,
      ),
    );
}

/** The cards the hook knows about: the store as last rendered, plus what this
 *  run of drafts has filed and React has not rendered yet. */
export function withFiled(
  store: readonly StoredCard[],
  filed: readonly StoredCard[],
): StoredCard[] {
  const ids = new Set(store.map((c) => c.id));
  return [...store, ...filed.filter((c) => !ids.has(c.id))];
}
