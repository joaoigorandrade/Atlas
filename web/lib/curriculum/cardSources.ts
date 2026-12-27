// Which cards are the Retain factory's own. A leaf on purpose — no imports —
// because `adherence` reads it and the colour modules sit above that.

/** The sources whose cards are not the factory's. Connect cards test a link
 *  between two nodes, Drill cards a leftover call and Exam cards one question
 *  the learner missed; none asks for the node itself, so none means the node
 *  has its own card. */
const PHASE_SOURCES = new Set(["Connect", "Drill", "Exam"]);

/** Is this a card the Retain factory drafted — the one that asks for the node
 *  itself? Older factory cards carry whatever session the model attributed
 *  them to, so this is "not a phase's", not "equals Consume". */
export function isFactoryCard(card: { source: string }): boolean {
  return !PHASE_SOURCES.has(card.source);
}

/** The fewest cards a section of the reading is owed (docs/PLAN-FLOW.md §5),
 *  and so the fewest any concept's deck can be. */
export const CARDS_PER_SECTION = 7;

/** Touched nodes whose factory deck is missing or was cut short — what the
 *  next Retain draft is for. A node with only Connect or Drill cards still
 *  needs the cards that ask for the node itself. One card used to count as
 *  covered, so a tab closed while the deck was being written left it at
 *  whatever had landed, for good. */
export function uncoveredNodes<N extends { id: string }>(
  nodes: readonly N[],
  cards: ReadonlyArray<{ nodeId: string; source: string }>,
  /** A deck shorter than this is still owed. 1 asks for nodes with no card. */
  floor = CARDS_PER_SECTION,
): N[] {
  const held = new Map<string, number>();
  for (const c of cards)
    if (isFactoryCard(c)) held.set(c.nodeId, (held.get(c.nodeId) ?? 0) + 1);
  return nodes.filter((n) => (held.get(n.id) ?? 0) < floor);
}
