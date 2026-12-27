// ---- kind: retain ----------------------------------------------------------
import { flawedCards } from "./cardCheck";
import { arr, fail, filled, obj, oneOf, slug } from "./common";
import { amend, proofread } from "./proof";
import { bandOf, deckProblems, flaw, owedBy, owing, shortSections } from "./deckRules";
import { type CardBand, type RetainNode, retainPrompt } from "./retainPrompt";
import { generateSalvaging } from "./salvage";
import { knownIds } from "./spineNote";
import {
  CONSUME_SECTION_BOUNDS,
  type CardFormat,
  RETAIN_DRAFT_NODES,
  RetainContent,
  ReviewCard,
  spineIds,
} from "@/lib/curriculum";
import { Language } from "@/lib/i18n";
import { streamJsonObjects } from "@/lib/server/openrouter";
import type { StreamFrame } from "@/lib/server/stream";
import { sizeDeck } from "./jev";
import { logWarning } from "@/lib/log";

const CARD_TYPES = ["recall", "why", "apply"] as const;

/** The forms a question-and-answer card may name. A cloze is stamped from its
 *  shape, and `figure` needs a renderer the deck does not have yet. */
const FRONT_FORMATS: ReadonlySet<string> = new Set<CardFormat>([
  "qa",
  "reversed",
  "step",
  "contrast",
]);

/** The session a card is attributed to — the provenance line reads "from your
 *  {source} session". Stamped here, no longer asked for: the model was told to
 *  pick "which phase plausibly drafted it", which is metadata it could only
 *  invent, and a card attributed to a Socratic session on a procedure (whose
 *  plan has none) told the learner something false. Every plan opens with
 *  Consume, and a card asks only what the node's reading taught, so this one
 *  is true of every card. A truthful finer line needs the client to send the
 *  phases each node actually ran. */
const CARD_SOURCE = "Consume";

/** The validator's default band: any card count a draft may legally carry.
 *  The band a draft is asked for is per node — see `nodeDeckBand`. */
export const RETAIN_CARD_BOUNDS = { min: 1, max: RETAIN_DRAFT_NODES } as const;

/**
 * The Retain generation is a card FACTORY, not the queue.
 *
 * What it produces is converted once into `StoredCard`s and then lives in the
 * FSRS store forever; the queue the learner actually sees is rebuilt from that
 * store by `retainContentFromStore`. So three things this prompt used to ask
 * for were generated, validated, cached — and thrown away on arrival:
 *
 *   - `forecast`: rebuilt from real due dates by `forecastRows`.
 *   - each card's `fsrs` intervals: rebuilt from the real scheduler by
 *     `intervalLabels`. `newStoredCard` is typed `Omit<StoredCard, "fsrs">`
 *     precisely because it supplies its own.
 *   - each card's `id`: reassigned as `${node}-retain-${stamp}-${i}`.
 *
 * Together that was roughly a quarter of a blocking generation spent on
 * output nothing reads. Asking for plausible-looking spaced-repetition
 * intervals from a language model was always the wrong shape anyway — the
 * scheduler knows them exactly.
 */
export function validateRetain(
  budgetMin: number,
  nodeIds: Set<string>,
  max: number = RETAIN_CARD_BOUNDS.max,
  min: number = RETAIN_CARD_BOUNDS.min,
  known: ReadonlySet<string> = new Set(),
) {
  return (raw: unknown): RetainContent => {
    const root = obj(raw, "payload");
    const cards = arr(root.cards, "cards", min, max).map((v, i) =>
      retainCard(v, i, nodeIds, known),
    );
    return { budgetMin, cards };
  };
}

/** One card, checked on its own — a draft's cards one by one, or a stream's
 *  as each closes. */
function retainCard(
  v: unknown,
  i: number,
  nodeIds: Set<string>,
  known: ReadonlySet<string>,
): ReviewCard {
  const c = obj(v, `cards[${i}]`);
  const node = slug(c.node, `cards[${i}].node`);
  if (!nodeIds.has(node)) fail(`cards[${i}].node "${node}" is not a learned node id`);
  const type = oneOf(c.type, CARD_TYPES, `cards[${i}].type`);
  const hasCloze = Array.isArray(c.cloze) && typeof c.answer === "string";
  const card: ReviewCard = {
    id: `r${i + 1}`,
    type,
    source: CARD_SOURCE,
    node,
    // A cloze card's answer IS its back; models routinely omit `back`
    // there, and rejecting that blocked the whole Review queue.
    back: filled(hasCloze ? (c.back ?? c.answer) : c.back, `cards[${i}].back`),
    fails: true,
    reExplain: filled(c.reExplain, `cards[${i}].reExplain`),
  };
  // The one fact it asks about: cards on the same fact from another
  // angle are dealt apart (`spreadSiblings`), or one cues the next.
  if (typeof c.atom === "string" && c.atom.trim())
    card.atoms = [`${node}:${c.atom.trim().toLowerCase().slice(0, 40)}`];
  // The reading's own section id (`c1`…), so a floor can be counted per section.
  const section = Number(c.section);
  if (section >= 1 && section <= CONSUME_SECTION_BOUNDS.max)
    card.section = `c${Math.trunc(section)}`;
  const spine = knownIds(c.spine, known);
  if (spine.length) card.spine = spine;
  card.format = hasCloze
    ? "cloze"
    : FRONT_FORMATS.has(c.format as string)
      ? (c.format as CardFormat)
      : "qa";
  if (hasCloze) {
    // A blank that ends the sentence leaves nothing after it: the model
    // writes "…" or "" there, which is a full stop, not a missing part.
    const cloze = arr(c.cloze, `cards[${i}].cloze`, 2, 2).map((s, j) =>
      j === 1 && typeof s === "string" && /^[.…\s]*$/.test(s)
        ? "."
        : filled(s, `cards[${i}].cloze[${j}]`),
    );
    card.cloze = [cloze[0], cloze[1]];
    card.answer = filled(c.answer, `cards[${i}].answer`);
  } else {
    card.front = filled(c.front, `cards[${i}].front`);
  }
  return card;
}

/** A draft's nodes as keyed: learned nodes only, each with its
 *  reading's key ideas — a section each (`nodeDeckBand` counts them) — and
 *  the reading itself, capped at `readingCap`. A node sent without either keys
 *  exactly as it did before they existed. */
export function retainNodes(raw: unknown, cap: number, readingCap = 0): RetainNode[] {
  return (Array.isArray(raw) ? raw : [])
    .filter(
      (n): n is RetainNode & { takeaways?: unknown; reading?: unknown } =>
        typeof n === "object" &&
        n !== null &&
        [n.id, n.label, n.state].every((v) => typeof v === "string") &&
        (!("summary" in n) || typeof n.summary === "string"),
    )
    .slice(0, cap)
    .map(({ takeaways, reading, ...rest }) => {
      const ideas = (Array.isArray(takeaways) ? takeaways : [])
        .filter((x): x is string => typeof x === "string" && !!x.trim())
        .slice(0, CONSUME_SECTION_BOUNDS.max)
        .map((x) => x.slice(0, 300));
      const text = typeof reading === "string" ? reading.trim().slice(0, readingCap) : "";
      return {
        ...rest,
        ...(ideas.length ? { takeaways: ideas } : null),
        ...(text ? { reading: text } : null),
      };
    });
}

export async function generateRetain(params: {
  topic: string;
  budgetMin: number;
  nodes: RetainNode[];
  language?: Language;
}): Promise<RetainContent> {
  const { topic, budgetMin, nodes, language = "en" } = params;
  // Jev sizes each node's deck — everything important plus its edge cases —
  // and never under seven cards a section; without Jev the floor stands
  // alone. Each node is drafted on its own, in parallel, so the deck can be
  // large. There is no thin path: a one-card-per-fact deck cached for every
  // learner on a lesson was the opposite of the rule.
  const sized = await sizeDeck(topic, nodes);
  const drafts = await Promise.allSettled(
    nodes.map((n) => soundDeck(topic, budgetMin, n, bandOf(n, sized?.[n.id]), language)),
  );
  drafts.forEach((d, i) => {
    if (d.status === "rejected")
      logWarning("retain_node_failed", d.reason, { topic, node: nodes[i].id });
  });
  const cards = drafts.flatMap((d) => (d.status === "fulfilled" ? d.value.cards : []));
  // Every node failed: surface the error the caller already handles.
  if (!cards.length) throw (drafts[0] as PromiseRejectedResult).reason;
  return { budgetMin, cards: cards.map((c, i) => ({ ...c, id: `r${i + 1}` })) };
}

/**
 * `generateRetain`, streamed: every card goes out the moment its object closes
 * (`cards[i]`), so Review opens on the first one instead of on a whole deck —
 * one node's deck is thousands of words and over half a minute. The complete
 * deck follows as `content`, the slot the cache stores, so a streamed draft
 * and a single-shot one write the same row.
 *
 * A node whose stream ends under its floor, or with a spine item no card asks,
 * is topped up by a single-shot draft told what it already has and what is
 * still owed. A node that still owes cards after streaming some
 * fails the whole stream: those cards are on screen, but a short deck is never
 * cached for every learner on the lesson. A full deck whose top-up fails is
 * whole all the same: what it misses is logged.
 */
export async function* generateRetainStream(params: {
  topic: string;
  budgetMin: number;
  nodes: RetainNode[];
  language?: Language;
}): AsyncGenerator<StreamFrame> {
  const { topic, budgetMin, nodes, language = "en" } = params;
  const sized = await sizeDeck(topic, nodes);
  const cards: ReviewCard[] = [];
  for await (const card of merged(
    nodes.map((n) => streamNode(topic, budgetMin, n, bandOf(n, sized?.[n.id]), language)),
  )) {
    const i = cards.push({ ...card, id: `r${cards.length + 1}` }) - 1;
    yield { p: "cards", i, v: cards[i] };
  }
  if (!cards.length) throw new Error("retain: every node failed");
  // The deck every later learner gets, read back whole. The cards already on
  // this learner's screen were each checked as they landed (`streamNode`).
  const sound = await proofDeck(topic, nodes, cards, language);
  yield { p: "content", v: { budgetMin, cards: sound } satisfies RetainContent };
}

/** A deck with the errors a second reader found in it put right. */
async function proofDeck(
  topic: string,
  nodes: readonly RetainNode[],
  cards: ReviewCard[],
  language: Language,
): Promise<ReviewCard[]> {
  const text = cards
    .map((c) =>
      [
        `Question: ${c.front ?? c.cloze?.join(" ___ ")}`,
        `Answer: ${c.back}`,
        `Hint: ${c.reExplain}`,
      ].join("\n"),
    )
    .join("\n\n");
  const nodeLabel = nodes.map((n) => n.label).join(", ");
  return amend(cards, await proofread({ topic, nodeLabel, language, text }));
}

/** One node's deck, checked: a card that fails is dropped, and what the deck
 *  then owes is written once more. */
async function soundDeck(
  topic: string,
  budgetMin: number,
  node: RetainNode,
  band: CardBand,
  language: Language,
): Promise<RetainContent> {
  const sound = async (cards: ReviewCard[], held: ReviewCard[] = []) => {
    const bad = await flawedCards(topic, node, cards);
    const kept: ReviewCard[] = [];
    cards.forEach((c, i) => {
      if (!bad.has(i) && !flaw(c, node, [...held, ...kept])) kept.push(c);
    });
    return kept;
  };
  const { cards } = await draftCards(topic, budgetMin, node, band, language);
  let kept = await sound(cards);
  const owed = owing(node, kept, band);
  if (owed)
    try {
      const more = await draftCards(topic, budgetMin, node, owed, language, kept);
      kept = [...kept, ...(await sound(more.cards, kept))];
    } catch (err) {
      logWarning("retain_topup_failed", err, { topic, node: node.id });
    }
  // The floor outranks a doubt: rather than file a short deck, the cards only
  // the checker objected to come back.
  for (const c of cards) {
    if (kept.length >= band.min) break;
    if (!flaw(c, node, kept)) kept.push(c);
  }
  return { budgetMin, cards: await proofDeck(topic, [node], kept, language) };
}

async function* streamNode(
  topic: string,
  budgetMin: number,
  node: RetainNode,
  band: CardBand,
  language: Language,
): AsyncGenerator<ReviewCard> {
  const ids = new Set([node.id]);
  const known = new Set(node.spine ? spineIds(node.spine) : []);
  const got: ReviewCard[] = [];
  // Every card is on screen the moment it is sent, so each is checked before
  // it goes: about half a second a card, while the next one is being written.
  const keep = async (card: ReviewCard) =>
    !flaw(card, node, got) && !(await flawedCards(topic, node, [card])).size;
  try {
    for await (const card of streamJsonObjects(
      retainPrompt(topic, node, band, language),
      (v, i) => retainCard(v, i, ids, known),
      { label: "retain-stream" },
    )) {
      if (got.length >= band.max) break;
      if (!(await keep(card))) continue;
      got.push(card);
      yield card;
    }
  } catch (err) {
    logWarning("retain_stream_short", err, { topic, node: node.id, got: got.length });
  }
  const uncarded = owedBy(node, got);
  const owed = owing(node, got, band);
  if (!owed) return;
  try {
    for (const card of (await draftCards(topic, budgetMin, node, owed, language, got))
      .cards) {
      // The floor outranks a doubt, as in `soundDeck`.
      if (got.length >= band.min && !(await keep(card))) continue;
      got.push(card);
      yield card;
    }
  } catch (err) {
    // Nothing sent for this node: drop it, as `generateRetain` does. Cards sent
    // but a floor not met: fail, so a short deck is never cached.
    if (got.length && got.length < band.min) throw err;
    if (got.length)
      logWarning("retain_uncovered", err, { topic, node: node.id, ids: uncarded });
    else logWarning("retain_node_failed", err, { topic, node: node.id });
  }
}

/** Items from several generators, in the order they land. */
async function* merged<T>(gens: AsyncGenerator<T>[]): AsyncGenerator<T> {
  const next = (i: number) => gens[i].next().then((r) => ({ r, i }));
  const pending = new Map(gens.map((_, i) => [i, next(i)]));
  try {
    while (pending.size) {
      const { r, i } = await Promise.race(pending.values());
      if (r.done) pending.delete(i);
      else {
        pending.set(i, next(i));
        yield r.value;
      }
    }
  } finally {
    // A sibling that fails after the stream is over has nobody to tell.
    for (const p of pending.values()) p.catch(() => {});
  }
}

function draftCards(
  topic: string,
  budgetMin: number,
  node: RetainNode,
  band: CardBand,
  language: Language,
  written: ReviewCard[] = [],
): Promise<RetainContent> {
  return generateSalvaging(
    retainPrompt(
      topic,
      node,
      band,
      language,
      written,
      owedBy(node, written),
      shortSections(node, written),
    ),
    // The floor is the band's own: a draft asked for 14 that returns 5 goes
    // back through the corrective retry with the count it owes.
    validateRetain(
      budgetMin,
      new Set([node.id]),
      band.max,
      band.min,
      new Set(node.spine ? spineIds(node.spine) : []),
    ),
    (deck) => deckProblems(deck.cards, node, written),
    { label: "retain" },
  );
}
