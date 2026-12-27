// One Review pass over every map of a continent, or of the whole library.
//
// The pass machinery (`retainReducer`, `todaysQueue`) works over one flat card
// store, and card and node ids are only unique within a map. So a continent
// pass holds every member map's cards with both ids namespaced by the map they
// came from: the queue sorts them as one deck (learning steps, then the most
// overdue reviews, then new cards — across maps), and every write is routed
// back to its own map by un-namespacing the id.

import type { ConceptGraph } from "@/lib/curriculum";
import type { StoredCard } from "@/lib/fsrs";

const SEP = "::";

export interface DeckOwner {
  topicId: string;
  subject: string;
  graph: ConceptGraph;
}

export interface ContinentDeck {
  /** Null: every map there is (the dashboard's review). */
  continentId: string | null;
  /** Map id → the map, for labels, the judge's topic and routing writes. */
  owners: Record<string, DeckOwner>;
  /** Every member map's cards, ids namespaced (`keyCard`). */
  cards: StoredCard[];
}

export const keyOf = (topicId: string, id: string) => `${topicId}${SEP}${id}`;

/** A namespaced id back to its map and its own id. */
export function unkey(key: string): { topicId: string; id: string } | null {
  const at = key.indexOf(SEP);
  return at < 0 ? null : { topicId: key.slice(0, at), id: key.slice(at + SEP.length) };
}

/** A map's card as the deck holds it. Atoms are namespaced too, so two maps'
 *  cards never pass for siblings (`spreadSiblings`). */
export function keyCard(topicId: string, card: StoredCard): StoredCard {
  return {
    ...card,
    id: keyOf(topicId, card.id),
    nodeId: keyOf(topicId, card.nodeId),
    ...(card.atoms ? { atoms: card.atoms.map((a) => keyOf(topicId, a)) } : null),
  };
}

/** The deck's card back as its own map stores it. */
export function unkeyCard(card: StoredCard): StoredCard {
  const id = unkey(card.id);
  const node = unkey(card.nodeId);
  return {
    ...card,
    id: id?.id ?? card.id,
    nodeId: node?.id ?? card.nodeId,
    ...(card.atoms ? { atoms: card.atoms.map((a) => unkey(a)?.id ?? a) } : null),
  };
}

export function buildDeck(
  continentId: string | null,
  members: (DeckOwner & { cards: StoredCard[] })[],
): ContinentDeck {
  return {
    continentId,
    owners: Object.fromEntries(
      members.map(({ cards: _c, ...o }) => [o.topicId, o] as const),
    ),
    cards: members.flatMap((m) => m.cards.map((c) => keyCard(m.topicId, c))),
  };
}

/** A namespaced node's label, read off its own map. */
export function deckNodeLabel(deck: ContinentDeck, nodeKey: string): string | undefined {
  const k = unkey(nodeKey);
  return k
    ? deck.owners[k.topicId]?.graph.nodes.find((n) => n.id === k.id)?.label
    : undefined;
}
