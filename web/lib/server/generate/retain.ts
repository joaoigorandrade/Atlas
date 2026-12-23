// ---- kind: retain ----------------------------------------------------------
import { arr, fail, filled, obj, oneOf, slug } from "./common";
import { type CardBand, type RetainNode, retainPrompt } from "./retainPrompt";
import { generateSalvaging } from "./salvage";
import { knownIds, uncovered } from "./spineNote";
import {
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

/** The most cards one node may carry. Each node is drafted in its own call,
 *  so a big deck never has to fit one model request's timeout. */
export const RETAIN_NODE_CARD_MAX = 36;

/** Every section of the reading gets at least this many cards (docs/PLAN-FLOW
 *  §5) — the user's rule, with no ceiling but the per-call cap above. */
export const CARDS_PER_SECTION = 7;

/** One node's band: Jev's pick, never under seven a section, and never under
 *  one card per spine item owed. A node sent without its key ideas counts as
 *  one section. */
export function nodeDeckBand(
  sections: number,
  picked?: [number, number],
  owed = 0,
): CardBand {
  const floor = Math.max(owed, CARDS_PER_SECTION * Math.max(1, sections));
  const min = Math.min(RETAIN_NODE_CARD_MAX, Math.max(floor, picked?.[0] ?? 0));
  const max = Math.min(
    RETAIN_NODE_CARD_MAX,
    Math.max(min + Math.ceil(min / 3), picked?.[1] ?? 0),
  );
  return { min, max };
}

const bandOf = (n: RetainNode, picked?: [number, number]) =>
  nodeDeckBand(n.takeaways?.length ?? 1, picked, owedBy(n, []).length);

/** The spine items a deck owes a card and has none for yet: every key idea,
 *  boundary and misconception. A situation is a setting, not a thing to recall. */
const owedBy = (node: RetainNode, cards: readonly ReviewCard[]): string[] =>
  node.spine
    ? uncovered(
        spineIds(node.spine),
        cards.map((c) => c.spine),
        "KEM",
      )
    : [];

/** A cloze whose own sentence contains the answer, as a whole word, asks nothing. */
export function givesItselfAway(c: ReviewCard): boolean {
  const words = (t: string) =>
    ` ${t
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, " ")
      .trim()} `;
  const answer = words(c.answer ?? "");
  return answer.length > 5 && !!c.cloze?.some((half) => words(half).includes(answer));
}

/** The longest a `back` may run: a typed answer is graded against all of it. */
const BACK_WORDS = 40;

/** What a whole deck owes beyond its shape, as the correction to make. */
export function deckProblems(
  cards: readonly ReviewCard[],
  node: RetainNode,
  /** Cards a stream already sent: they count for coverage, not as mistakes. */
  written: readonly ReviewCard[] = [],
): string | null {
  const owed = owedBy(node, [...written, ...cards]);
  const at = (test: (c: ReviewCard) => boolean) =>
    cards.flatMap((c, i) => (test(c) ? [`cards[${i}]`] : [])).join(", ");
  const leaks = at(givesItselfAway);
  const long = at((c) => c.back.split(/\s+/).length > BACK_WORDS);
  const problems = [
    owed.length ? `no card asks ${owed.join(", ")} — write one for each` : "",
    leaks ? `${leaks}: the cloze sentence contains its own answer — reword it` : "",
    long
      ? `${long}: "back" is graded whole — cut it to the one sentence that counts`
      : "",
  ].filter(Boolean);
  return problems.length ? problems.join("; ") : null;
}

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

/** A draft's nodes as keyed: learned nodes only, each with at most four of its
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
        .slice(0, 4)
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
    nodes.map((n) => draftCards(topic, budgetMin, n, bandOf(n, sized?.[n.id]), language)),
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
  yield { p: "content", v: { budgetMin, cards } satisfies RetainContent };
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
  try {
    for await (const card of streamJsonObjects(
      retainPrompt(topic, node, band, language),
      (v, i) => retainCard(v, i, ids, known),
      { label: "retain-stream" },
    )) {
      if (got.length >= band.max) break;
      if (givesItselfAway(card)) continue;
      got.push(card);
      yield card;
    }
  } catch (err) {
    logWarning("retain_stream_short", err, { topic, node: node.id, got: got.length });
  }
  const uncarded = owedBy(node, got);
  if (got.length >= band.min && !uncarded.length) return;
  try {
    const min = Math.max(band.min - got.length, uncarded.length);
    const owed = { min, max: Math.max(min, band.max - got.length) };
    yield* (await draftCards(topic, budgetMin, node, owed, language, got)).cards;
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
    retainPrompt(topic, node, band, language, written, owedBy(node, written)),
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
