// ---- kind: retain ----------------------------------------------------------
import { arr, fail, filled, languageNote, obj, oneOf, slug, user } from "./common";
import { RETAIN_DRAFT_NODES, RetainContent, ReviewCard } from "@/lib/curriculum";
import { Language } from "@/lib/i18n";
import { generateJson, streamJsonObjects } from "@/lib/server/openrouter";
import type { StreamFrame } from "@/lib/server/stream";
import { sizeDeck } from "./jev";
import { logWarning } from "@/lib/log";

const CARD_TYPES = ["recall", "why", "apply"] as const;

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

/** One node's band: Jev's pick, never under seven a section. A node sent
 *  without its key ideas counts as one section. */
export function nodeDeckBand(
  sections: number,
  picked?: [number, number],
): { min: number; max: number } {
  const floor = CARDS_PER_SECTION * Math.max(1, sections);
  const min = Math.min(RETAIN_NODE_CARD_MAX, Math.max(floor, picked?.[0] ?? 0));
  const max = Math.min(
    RETAIN_NODE_CARD_MAX,
    Math.max(min + Math.ceil(min / 3), picked?.[1] ?? 0),
  );
  return { min, max };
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
) {
  return (raw: unknown): RetainContent => {
    const root = obj(raw, "payload");
    const cards = arr(root.cards, "cards", min, max).map((v, i) =>
      retainCard(v, i, nodeIds),
    );
    return { budgetMin, cards };
  };
}

/** One card, checked on its own — a draft's cards one by one, or a stream's
 *  as each closes. */
function retainCard(v: unknown, i: number, nodeIds: Set<string>): ReviewCard {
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

type RetainNode = {
  id: string;
  label: string;
  state: string;
  summary?: string;
  /** The reading's key ideas — each one a fact that can be missed alone. */
  takeaways?: string[];
  /** The whole reading (`sectionText`): what a Jev-sized deck must cover. */
  reading?: string;
};

/**
 * The card factory's prompt, organised around what a card has to survive:
 * months of reviews, weeks apart, by someone who has not seen the material
 * since. So it carries the card-writing rules a person would learn the hard
 * way (focused, precise, consistent, effortful, standing alone), picks the
 * card TYPE by what the node is rather than as a quota, and says plainly that
 * `back` is the grading key — a typed answer is judged against all of it
 * (`retainFlip` in `useRetain`), so anything extra written there becomes
 * something the learner is marked down for not reproducing.
 *
 * `budgetMin` and `interests` are not in the prompt: the daily budget sizes
 * the queue (`lib/fsrs.ts`), never a card, and a flash card has no analogy to
 * flavour. Interests are out of the cache key too (job.ts).
 */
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
    nodes.map((n) =>
      draftCards(
        topic,
        budgetMin,
        n,
        nodeDeckBand(n.takeaways?.length ?? 1, sized?.[n.id]),
        language,
      ),
    ),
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
 * A node whose stream ends under its floor is topped up by a single-shot draft
 * told what it already has. A node that still owes cards after streaming some
 * fails the whole stream: those cards are on screen, but a short deck is never
 * cached for every learner on the lesson.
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
    nodes.map((n) =>
      streamNode(
        topic,
        budgetMin,
        n,
        nodeDeckBand(n.takeaways?.length ?? 1, sized?.[n.id]),
        language,
      ),
    ),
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
  band: { min: number; max: number },
  language: Language,
): AsyncGenerator<ReviewCard> {
  const ids = new Set([node.id]);
  const got: ReviewCard[] = [];
  try {
    for await (const card of streamJsonObjects(
      retainPrompt(topic, node, band, language, []),
      (v, i) => retainCard(v, i, ids),
      { label: "retain-stream" },
    )) {
      if (got.length >= band.max) break;
      got.push(card);
      yield card;
    }
  } catch (err) {
    logWarning("retain_stream_short", err, { topic, node: node.id, got: got.length });
  }
  if (got.length >= band.min) return;
  try {
    const owed = { min: band.min - got.length, max: band.max - got.length };
    yield* (await draftCards(topic, budgetMin, node, owed, language, got)).cards;
  } catch (err) {
    // Nothing sent for this node: drop it, as `generateRetain` does.
    if (got.length) throw err;
    logWarning("retain_node_failed", err, { topic, node: node.id });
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
  band: { min: number; max: number },
  language: Language,
  written: ReviewCard[] = [],
): Promise<RetainContent> {
  return generateJson(
    retainPrompt(topic, node, band, language, written),
    // The floor is the band's own: a draft asked for 14 that returns 5 goes
    // back through the corrective retry with the count it owes.
    validateRetain(budgetMin, new Set([node.id]), band.max, band.min),
    { label: "retain" },
  );
}

/** One node's card prompt. `written` lists cards a stream already sent, so a
 *  top-up writes the ones still owed rather than those again. */
function retainPrompt(
  topic: string,
  node: RetainNode,
  band: { min: number; max: number },
  language: Language,
  written: ReviewCard[],
) {
  const nodes = [node];
  return user(
    `Write the review cards for the topic "${topic}": the spaced-repetition cards that keep these concepts alive for months. Each card will be answered many times, weeks apart, by someone who has not looked at the material since — so a card is a small retrieval task you are designing for that future learner.

The concepts in rotation (id: label — state — what it taught):
${nodes.map((n) => `- ${n.id}: ${n.label} — ${n.state}${n.takeaways?.length ? `\n${n.takeaways.map((k) => `    · ${k}`).join("\n")}` : n.summary ? ` — ${n.summary.slice(0, 400)}` : ""}${n.reading ? `\n  The reading it taught:\n<<<\n${n.reading}\n>>>` : ""}`).join("\n")}

Every card asks only for what its node teaches, as summarised here, or what a standard course on exactly this concept treats as part of it (its rules, conditions, exceptions and classic pitfalls). Never a real-world spec, typical value, date or name the node does not cover: a card about something the learner was never taught grades trivia, not memory. If a card needs a value to be answered, state it on the card.

WHAT MAKES A CARD WORK:
- Focused: one detail per card. Never a list or a set on one card.
- Precise: exactly one answer counts, so any careful reviewer would mark the same answer right.
- Consistent: the same answer on every review.
- Effortful: the answer has to be retrieved, not recognised — no yes/no, nothing readable off the question's own wording.
- Standing alone: weeks from now, out of context, the learner must know what it asks, so name the topic or the case on the card itself.
- Distinct: no two cards share a cue, and no card is answered by another concept's answer.
- Short: a question under about 20 words, an answer of a few words.

PICK THE TYPE BY WHAT THE CONCEPT IS:
- "recall" for a definition, a name, a value, a symbol or a condition. A cloze: "cloze" is one sentence split around ONE blank, and "answer" fills it. The blank is the meaningful term — the quantity, the name, the relation — never a function word, and the words around it leave only one possible fill.
- "why" for a cause, a mechanism or a reason the concept rests on: "front" asks why or how; "back" is the reason, in one sentence.
- "apply" for a method or a rule: "front" gives a small concrete case, with any values it needs, and asks for the result or the next move; "back" is that result.

"back" is the key a typed answer is graded against. For "why" and "apply", put in it only what the learner must produce — the one sentence that counts, nothing added to explain it. For "recall", "back" is the answer alone: the filled blank already shows the whole sentence, and both apps hide a back that only repeats it.
"reExplain" is shown when the card is missed: under 60 words, it points at what forces the answer — the earlier idea it rests on, or one concrete case traced through — rather than restating the back, and it ends with one question.

SIZE: write ${band.min}-${band.max} cards — the learner must remember EVERYTHING important here, edge cases included: at least seven for each key idea's section. Cover every key idea (·) first, then every special case, exception or warning the reading names — each its own card, for each method or situation it applies to — then spend the rest on what a learner gets wrong: boundary conditions, exceptions to the rule, the case where it does NOT apply, the look-alike it is confused with, a sign or unit that flips the result, a common wrong answer and why it fails. An edge case must follow from the concept itself, not from trivia it never covers. Ask every important fact from more than one angle — recall it, explain why it holds, apply it to a fresh case — since each is a separate retrieval. Each card still asks one distinct thing, never the same question reworded. "atom" names the one fact a card asks about in 1-3 words, and cards that ask the same fact from different angles share it exactly.

DIFFICULTY: these cards keep someone who studied the concept sharp, so none may be passed by common sense or by reading the question. A cloze blank is never a word the sentence's grammar, the rule's own name or an everyday meaning gives away: blank the condition, value or rule a learner actually forgets. At most a third of the cards are "recall", and a definition's own wording is never one. Test every cloze before keeping it: could someone who never studied this fill the blank from the rest of the sentence or the word's everyday sense? If so, drop it and write an "apply" or "why" card instead. An "apply" case needs the method itself to solve — at least two real steps of it, with its values stated — never a single sum, one division or a one-step lookup, and its case differs from the reading's worked examples. Prefer the case that catches the classic mistake: the sign, the condition or the exception that a learner who half-knows the rule gets wrong.
An "apply" case states every given and has exactly one reading: nothing is left for the learner to assume about how its parts relate. Before its "back", write "work": the full solution step by step, then check the result a second way (substitute it back, or another method). If the check disagrees, fix the case and solve again; "back" is the checked result only.

Write the cards only. Scheduling — when each card is next due, and what each grade button is worth — is the scheduler's job, not yours.

Return JSON:
{
  "cards": [   // ${band.min}-${band.max} cards
    {
      "type": "recall" | "why" | "apply",
      "node": "a node id from the list",
      "cloze": ["text before the blank", "text after the blank"],   // recall only
      "answer": "…",                                                // recall only
      "front": "…",                                                 // why / apply only
      "work": "…",                                                  // apply only: solved, then checked
      "atom": "1-3 words naming the fact it asks",
      "back": "…",
      "reExplain": "…"
    }, ...
  ]
}

Two filled-in cards from an unrelated concept (reading a 24-hour clock), to show the precision expected — copy their FORM, never their content:
{"type": "recall", "node": "…", "cloze": ["On a 24-hour clock, an hour past 12 becomes the 12-hour time when you", "from it."], "answer": "subtract 12", "atom": "afternoon hours", "back": "subtract 12", "reExplain": "The 24-hour clock keeps counting after noon instead of starting again at 1. So 13 is one hour past noon. What do you take away from 13 to land back on 1?"}
{"type": "why", "node": "…", "front": "On a 24-hour clock, why is 00:30 just after midnight rather than just after noon?", "atom": "hour zero", "back": "Because the 24-hour day starts counting at midnight, so hour 00 is the first hour after it.", "reExplain": "Noon is halfway through the count, at 12. Where does a count of 24 hours have to start for 12 to land in the middle?"}${
      written.length
        ? `\n\nThese cards are already written. Write ${band.min}-${band.max} MORE that ask what they do not — never one of these again:\n${written.map((c) => `- ${c.front ?? c.cloze?.join(" ___ ")}`).join("\n")}`
        : ""
    }${languageNote(language)}`,
  );
}
