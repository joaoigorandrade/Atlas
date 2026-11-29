// ---- kind: cardExplain -----------------------------------------------------
// "Explain · quick aside" on a revealed review card. The learner has the
// question and the answer in front of them and wants to know why that answer —
// so this explains THIS card: what it is really asking, the idea that forces
// the answer, and how to reason from the question to it.
//
// Never cached: it is a few hundred tokens, a card's text is the learner's own
// deck (cards can be edited and suspended), and nothing else would read it.
import { arr, filled, languageNote, obj, user } from "./common";
import { Language } from "@/lib/i18n";
import { generateJson } from "@/lib/server/openrouter";

export interface CardExplainParams {
  topic: string;
  nodeLabel: string;
  /** "recall" | "why" | "apply" — how the answer is reached differs. */
  cardType: string;
  /** The card's question side (a cloze shows its blank as ___). */
  question: string;
  /** The card's back — the answer the explanation has to arrive at. */
  answer: string;
  language?: Language;
}

/** The aside: one line naming the key idea, then the reasoning in steps. */
export interface CardExplanation {
  gist: string;
  steps: string[];
}

export function validateCardExplain(raw: unknown): CardExplanation {
  const root = obj(raw, "payload");
  return {
    gist: filled(root.gist, "gist"),
    steps: arr(root.steps, "steps", 1, 5).map((s, i) => filled(s, `steps[${i}]`)),
  };
}

const HOW: Record<string, string> = {
  apply:
    "This is a worked problem. The steps are the solution path a sharp student would take: which rule or method the question calls for and how you recognise that from the givens, then each computation with its numbers, ending on the card's answer. If the question names a method (e.g. 'using X'), show the solution through THAT method.",
  why: "This asks for a reason. The steps walk the causal chain from the underlying principle to the stated answer, one link per step.",
  recall:
    "This asks the learner to recall a fact. The steps give what the fact means, why it is that way rather than something else, and a cue that makes it retrievable next time.",
};

export async function generateCardExplain(
  params: CardExplainParams,
): Promise<CardExplanation> {
  const { topic, nodeLabel, cardType, question, answer, language = "en" } = params;
  return generateJson(
    user(
      `A learner reviewing flashcards on "${nodeLabel}" (topic: ${topic}) just turned a card over and tapped "explain". Give a QUICK explanation of this card — what it is really asking and how to think your way to the answer — so they understand it, not just remember it.

The card's question:
<card_question>
${question}
</card_question>

The card's answer (correct — your explanation must arrive at exactly this):
<card_answer>
${answer}
</card_answer>

${HOW[cardType] ?? HOW.recall}

Rules:
- Specific to THIS card: use its own numbers, names and wording. Never generic study advice ("think about what forces the answer", "trace an example").
- "gist": one sentence, the key idea or rule that the whole card turns on.
- "steps": 2-4 short steps, each one sentence (under ~25 words), in the order you would think them. Plain text; **bold** at most one key term per step.
- Short: the whole thing reads in under 30 seconds.
- If the answer has a trap (a sign, a condition, a common wrong choice), the last step names it.

Return JSON: {"gist": "…", "steps": ["…", "…"]}${languageNote(language)}`,
    ),
    validateCardExplain,
    { label: "card-explain" },
  );
}
