// ---- rules worth a retry, never worth a lesson --------------------------------
// A validator in `generateJson` has one verdict: valid, or thrown away after
// the second try. That is right for a payload no screen can render, and wrong
// for one that merely misses a rule of ours — a key idea left out, a step with
// no id. Those are worth the corrective retry, and if the retry misses too the
// learner still gets the pass that was paid for, with the miss logged.

import { logWarning } from "@/lib/log";
import { generateJson, type ChatMessage } from "@/lib/server/openrouter";
import { fail } from "./common";

export async function generateSalvaging<T>(
  messages: ChatMessage[],
  /** What the screens need: throws on a payload that cannot be used at all. */
  validate: (raw: unknown) => T,
  /** What the prompt asked for beyond that, as the correction the model reads —
   *  or null when it is all there. */
  owes: (value: T, raw: unknown) => string | null,
  opts: { label: string; think?: boolean },
): Promise<T> {
  let usable: { value: T; missing: string } | null = null;
  try {
    return await generateJson(
      messages,
      (raw) => {
        const value = validate(raw);
        const missing = owes(value, raw);
        if (missing) {
          usable = { value, missing };
          fail(missing);
        }
        return value;
      },
      opts,
    );
  } catch (err) {
    // Assigned inside the callback, which control-flow analysis cannot see.
    const kept = usable as { value: T; missing: string } | null;
    if (!kept) throw err;
    logWarning("salvaged", kept.missing, { label: opts.label });
    return kept.value;
  }
}
