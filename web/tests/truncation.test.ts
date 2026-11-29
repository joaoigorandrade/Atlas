import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// A reply cut off at the output limit is not a mistake a corrective prompt can
// fix, and a cut stream that meets a kind's lower bound must never be cached.

let server: Server;
const bodies: Array<{ max_tokens?: number; stream?: boolean }> = [];

beforeAll(async () => {
  process.env.OPENROUTER_API_KEY = "test-key";
  process.env.OPENROUTER_MODEL = "test/model";
  process.env.OPENROUTER_FALLBACK_MODEL = "";
  server = createServer((req, res) => {
    let raw = "";
    req.on("data", (chunk) => (raw += chunk));
    req.on("end", () => {
      const body = JSON.parse(raw);
      bodies.push(body);
      if (body.stream) {
        res.writeHead(200, { "Content-Type": "text/event-stream" });
        const frame = (v: unknown) => res.write(`data: ${JSON.stringify(v)}\n\n`);
        frame({ choices: [{ delta: { content: '{"p":"one"} {"p":"tw' } }] });
        frame({ choices: [{ delta: { content: "" }, finish_reason: "length" }] });
        res.end("data: [DONE]\n\n");
        return;
      }
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify(
          body.max_tokens
            ? {
                choices: [{ message: { content: '{"ok":true}' }, finish_reason: "stop" }],
              }
            : {
                choices: [{ message: { content: '{"ok":' }, finish_reason: "length" }],
                usage: { completion_tokens: 6000 },
              },
        ),
      );
    });
  });
  await new Promise<void>((r) => server.listen(0, r));
  process.env.OPENROUTER_BASE_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(() => new Promise<void>((r) => server.close(() => r())));

describe("a reply cut off at the output limit", () => {
  it("is asked for again with a higher cap, not 'corrected'", async () => {
    const { generateJson } = await import("@/lib/server/openrouter");
    bodies.length = 0;
    await expect(
      generateJson([{ role: "user", content: "x" }], (raw) => raw),
    ).resolves.toEqual({ ok: true });
    expect(bodies.map((b) => b.max_tokens)).toEqual([undefined, 12_000]);
  });

  it("fails a stream, whatever objects landed before the cut", async () => {
    const { streamJsonObjects } = await import("@/lib/server/openrouter");
    const got: unknown[] = [];
    await expect(async () => {
      for await (const v of streamJsonObjects([{ role: "user", content: "x" }], (r) => r))
        got.push(v);
    }).rejects.toThrow(/output limit/);
    expect(got).toEqual([{ p: "one" }]);
  });
});
