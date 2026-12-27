// Which models a call may reach, first choice first.

/** Cheap default that reliably produces the structured JSON this app needs.
 *  `deepseek/deepseek-chat` is OpenRouter's alias for DeepSeek's latest V3
 *  flagship chat model — cheap and strong at structured JSON. */
export const DEFAULT_MODEL = "deepseek/deepseek-chat";

/** Which model role a call wants: bulk content, the stricter judge (#28), the
 *  blind solver that checks a closed item's key, or content with web search. */
export type ModelRole = "content" | "judge" | "verify" | "search";

export function modelChain(role: ModelRole): string[] {
  const content = process.env.OPENROUTER_MODEL || DEFAULT_MODEL;
  const judge = process.env.OPENROUTER_JUDGE_MODEL || content;
  const verify = process.env.OPENROUTER_VERIFY_MODEL || judge;
  const primary = { content, judge, verify, search: content }[role];
  // The default closes the chain: a configured fallback whose slug has been
  // retired answers 404, and used to leave no second model at all.
  const fallbacks = (process.env.OPENROUTER_FALLBACK_MODEL ?? "").split(",");
  const chain = [primary, ...fallbacks.map((s) => s.trim()), DEFAULT_MODEL];
  // Every model of a search is one that searches: a fallback answering from
  // memory would pass for a look-up.
  return [...new Set(chain.filter(Boolean))].map((m) =>
    role === "search" ? `${m}:online` : m,
  );
}
