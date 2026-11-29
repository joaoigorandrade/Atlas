// The `cardExplain` job: "Explain · quick aside" on one revealed review card.
// Its own module because `job.ts` sits at its size ceiling.
//
// Never cached — see lib/server/generate/cardExplain.ts.

import type { Language } from "@/lib/i18n";
import { generateCardExplain } from "@/lib/server/generate/cardExplain";
import { CAPS, badRequest, s, type GenerateBody } from "./jobInput";
import type { Job } from "./job";

export function cardExplainJob(
  body: GenerateBody,
  base: { topic: string; nodeLabel: string; language: Language },
): Job {
  const question = s(body.brief).slice(0, CAPS.freeText).trim();
  const answer = s(body.answer).slice(0, CAPS.freeText).trim();
  if (!question || !answer) throw badRequest("brief and answer are required");
  const params = { ...base, cardType: s(body.cardType), question, answer };
  return {
    kind: "cardExplain",
    key: null,
    run: async () => ({ ...(await generateCardExplain(params)) }),
  };
}
