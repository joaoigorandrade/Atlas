import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { generateImage } from "@/lib/server/image";

const reply = (body: unknown) => {
  const fetchMock = vi.fn(
    async (_url: string, _init: RequestInit) => new Response(JSON.stringify(body)),
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
};

describe("generateImage", () => {
  beforeEach(() => {
    vi.stubEnv("OPENROUTER_API_KEY", "test");
    vi.stubEnv("OPENROUTER_IMAGE_MODEL", "meta/muse-image-2");
    vi.spyOn(console, "log").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("asks the images endpoint, which is the only one image models answer on", async () => {
    const b64 = Buffer.from("pixels").toString("base64");
    const fetchMock = reply({
      created: 1,
      data: [{ b64_json: b64, media_type: "image/webp" }],
      usage: { cost: 0.04 },
    });
    const img = await generateImage("Draw a cell");
    expect(img.bytes.toString()).toBe("pixels");
    expect(img).toMatchObject({ mime: "image/webp", cost: 0.04 });

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toMatch(/\/api\/v1\/images$/);
    const body = JSON.parse(String(init.body));
    expect(body).toMatchObject({ model: "meta/muse-image-2", aspect_ratio: "4:3" });
    expect(body.prompt).toContain("Draw a cell");
  });

  it("throws when no image comes back", async () => {
    reply({ created: 1, data: [] });
    await expect(generateImage("Draw a cell")).rejects.toThrow(/no image/);
  });
});
