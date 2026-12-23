// The `spine` job: one concept-level's ranked inventory (docs/PLAN-FLOW.md §2).
// Its own module because `job.ts` sits at its size ceiling. Keyed on what the
// prompt reads and nothing a learner brings — no interests, no lesson — so
// every learner on the same map shares the row.

import type { Language } from "@/lib/i18n";
import { generateSpine } from "@/lib/server/generate/spine";
import { contentKey } from "@/lib/server/contentCache";
import { badRequest, boundary, nodeAxes, type GenerateBody } from "./jobInput";
import type { Job } from "./job";

/** A level node is `<base>~2` / `<base>~3` (`spawnDepth`); anything else is level I. */
export function spineLevel(nodeId: string): 1 | 2 | 3 {
  const n = Number(nodeId.split("~")[1]);
  return n === 2 || n === 3 ? n : 1;
}

export function spineJob(
  body: GenerateBody,
  base: { topic: string; nodeId: string; nodeLabel: string; language: Language },
): Job {
  if (!base.nodeId || !base.nodeLabel)
    throw badRequest("nodeId and nodeLabel are required");
  const { nodeKind, domain } = nodeAxes(body);
  // Server-stamped (`makeSpine`): what the levels below this one taught.
  const taught = Object.values(body.spines ?? {}).flat();
  const params = {
    ...base,
    ...boundary(body),
    ...(taught.length ? { taught: taught.map(({ id, text }) => ({ id, text })) } : {}),
    ...(nodeKind ? { nodeKind } : {}),
    ...(domain ? { domain } : {}),
    level: spineLevel(base.nodeId),
  };
  return {
    kind: "spine",
    key: contentKey("spine", params),
    run: async () => ({ spine: await generateSpine(params) }),
  };
}
