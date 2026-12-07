// The `retain` job: the card factory's draft for the nodes in rotation. Its
// own module because `job.ts` sits at its size ceiling.

import type { Language } from "@/lib/i18n";
import {
  generateRetain,
  generateRetainStream,
  retainNodes,
} from "@/lib/server/generate/retain";
import { contentKey } from "@/lib/server/contentCache";
import { badRequest, CAPS, type GenerateBody } from "./jobInput";
import type { Job } from "./job";

export function retainJob(body: GenerateBody, topic: string, language: Language): Job {
  const nodes = retainNodes(body.nodes, CAPS.listItems, CAPS.lesson);
  if (nodes.length === 0) throw badRequest("nodes must list learned nodes");
  const budgetMin =
    typeof body.budgetMin === "number" && body.budgetMin >= 3
      ? Math.min(30, Math.round(body.budgetMin))
      : 8;
  // Keyed without `budgetMin` (or `interests`): neither reaches the prompt,
  // and keying on them paid twice for the same cards.
  const params = { topic, nodes, language };
  const job: Job = {
    kind: "retain",
    key: contentKey("retain", params),
    run: async () => ({ content: await generateRetain({ ...params, budgetMin }) }),
  };
  // Streamed only when asked: the phone reads this kind as one JSON body.
  if (body.stream !== true) return job;
  return {
    ...job,
    stream: () => generateRetainStream({ ...params, budgetMin }),
    // The deck the cache stores; the `cards` frames ahead of it are for the
    // screen only, and a cache hit replays just this.
    shape: { content: "one" },
  };
}
