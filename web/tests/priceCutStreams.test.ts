import { afterEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { modelUsageRow, priceCutStreams } from "@/lib/server/usageLog";

// A stream cut off before its usage chunk: the exam's `break` once the paper is full.
describe("priceCutStreams", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("keeps the generation id on a row that arrived with no price", () => {
    const r = modelUsageRow("exam-stream", "m", "abandoned", 7000, { id: "gen-1" });
    expect(r).toMatchObject({ kind: "exam", cost_usd: null, generation_id: "gen-1" });
  });

  it("prices unpriced rows from OpenRouter's generation record", async () => {
    vi.stubEnv("OPENROUTER_API_KEY", "k");
    const updates: Array<[Record<string, unknown>, number]> = [];
    const query = {
      select: () => query,
      is: () => query,
      not: () => query,
      lt: () => query,
      order: () => query,
      limit: async () => ({
        data: [
          { id: 1, generation_id: "gen-1" },
          { id: 2, generation_id: "gen-late" },
        ],
        error: null,
      }),
      update: (fields: Record<string, unknown>) => ({
        eq: async (_: string, id: number) => void updates.push([fields, id]),
      }),
    };
    const db = { from: () => query } as unknown as SupabaseClient;
    const fetcher = (async (url: string) =>
      url.endsWith("gen-1")
        ? Response.json({
            data: {
              total_cost: 0.0042,
              native_tokens_prompt: 900,
              native_tokens_completion: 1200,
              native_tokens_cached: 0,
            },
          })
        : new Response("not yet", { status: 404 })) as typeof fetch;

    await priceCutStreams(db, fetcher);

    // gen-late isn't published yet: left unpriced for the next load.
    expect(updates).toEqual([
      [
        {
          cost_usd: 0.0042,
          prompt_tokens: 900,
          completion_tokens: 1200,
          cached_tokens: 0,
        },
        1,
      ],
    ]);
  });
});
