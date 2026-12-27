import { expect, it } from "vitest";
import { DAILY_LIMIT, overDailyLimit } from "@/lib/server/quota";

const db = (rpc: unknown) => ({ rpc: async () => rpc }) as never;

it("refuses at the limit, and never because the count could not be read", async () => {
  expect(await overDailyLimit(db({ data: DAILY_LIMIT - 1, error: null }), "u")).toBe(
    false,
  );
  expect(await overDailyLimit(db({ data: DAILY_LIMIT, error: null }), "u")).toBe(true);
  expect(await overDailyLimit(db({ data: null, error: { message: "x" } }), "u")).toBe(
    false,
  );
});
