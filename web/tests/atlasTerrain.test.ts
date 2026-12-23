import { describe, expect, it } from "vitest";
import {
  hachures,
  regionsOf,
  seedOf,
  wash,
  type AtlasInput,
} from "@/components/map/atlasTerrain";
import { heightfield } from "@/components/map/atlasGround";
import { survey } from "@/components/map/atlasSurvey";
import { chain, contours, toPath } from "@/components/map/atlasTrace";
import { distanceFrom } from "@/components/map/atlasFields";
import { map } from "@/lib/theme";
import type { ConceptEdge, ConceptNode } from "@/lib/curriculum";

const node = (id: string, g: number): ConceptNode =>
  ({
    id,
    label: id.toUpperCase(),
    state: "unknown",
    g,
    week: 0,
    x: 0,
    y: 0,
  }) as ConceptNode;

describe("atlas terrain", () => {
  const input: AtlasInput = {
    ids: ["a", "b"],
    edges: [["a", "b"]],
    positions: { a: { x: 0, y: 0 }, b: { x: 300, y: 0 } },
    display: { a: "mastered", b: "learning" },
    region: { a: "a", b: "a" },
    names: { a: "Alpha" },
    seed: seedOf(["a", "b"]),
  };

  const FRAME = { x0: -200, y0: -200, w: 175, h: 100, res: 0.25 };

  it("is deterministic and raises land under every concept, reached or not", () => {
    const one = heightfield(input, -200, -200, 175, 100, 0.25);
    expect(heightfield(input, -200, -200, 175, 100, 0.25)).toEqual(one);
    expect(one[50 * 175 + 50]).toBeGreaterThan(0.5); // a at (0,0)
    expect(one[50 * 175 + 125]).toBeGreaterThan(0.5); // b at (300,0)
    expect(one[0]).toBeLessThan(0.5);
    const unreached = { ...input, display: {} };
    expect(heightfield(unreached, -200, -200, 175, 100, 0.25)).toEqual(one);
  });

  it("sets each region's name inland and resolves each point to its territory", () => {
    const { spots, prov, lit } = survey(input, FRAME);
    expect(lit[prov[50 * 175 + 50]]).toBe("a"); // a's city at (0,0)
    expect(lit[prov[50 * 175 + 125]]).toBe("b");
    expect(prov[0]).toBe(-1); // the corner is sea
    expect(Object.keys(spots)).toEqual(["a"]);
    expect(spots.a.x).toBeGreaterThan(0); // between a and b, not on either
    expect(spots.a.x).toBeLessThan(300);
  });

  it("traces a closed coast, one border between two territories, and its stages", () => {
    const s = survey({ ...input, stages: [0, 300] }, FRAME);
    expect(s.lines.coast.match(/Z/g)).toHaveLength(1); // one landmass
    expect(s.lines.borders.match(/M/g)).toHaveLength(1);
    expect(s.lines.marches).toBe(""); // one country, so nothing between two
    // A stage is told where the coast above it runs: north of its own city.
    expect(s.tops.every((y) => y < -40 && y > -200)).toBe(true);
    // Only ground nobody has reached is hachured.
    expect(hachures(s, { a: "mastered", b: "learning" })).toBe("");
    expect(hachures(s, { a: "mastered" })).not.toBe("");
  });

  it("washes a territory as deep as the learner's hold on it, and never the sea", () => {
    const s = survey(input, FRAME);
    const paint = (display: AtlasInput["display"]) => {
      const data = new Uint8ClampedArray(175 * 100 * 4);
      wash({ data } as unknown as ImageData, s, display, map.atlas.light);
      return data;
    };
    const at = (50 * 175 + 50) * 4 + 3;
    expect(paint({ a: "mastered" })[at]).toBeGreaterThan(paint({ a: "learning" })[at]);
    expect(paint({ a: "learning" })[at]).toBeGreaterThan(paint({})[at]);
    expect(paint({ a: "mastered" })[3]).toBe(0);
  });

  it("traces a circle back to within a tenth of a cell, and offsets it evenly", () => {
    const n = 64;
    const disc = Float32Array.from(
      { length: n * n },
      (_, k) => 20 - Math.hypot((k % n) - 32, Math.floor(k / n) - 32),
    );
    const radii = (pts: number[]) =>
      pts.flatMap((x, i) => (i % 2 ? [] : [Math.hypot(x - 32, pts[i + 1] - 32)]));
    const [ring, ...rest] = contours(disc, n, n, 0);
    expect(rest).toEqual([]);
    expect(ring.closed).toBe(true);
    for (const r of radii(ring.pts)) expect(Math.abs(r - 20)).toBeLessThan(0.1);
    const [line] = contours(distanceFrom(disc, 0, n, n), n, n, -6);
    for (const r of radii(line.pts)) expect(Math.abs(r - 26)).toBeLessThan(1);
    const d = toPath([ring], { x0: 0, y0: 0, w: n, h: n, res: 1 });
    expect(d).toMatch(/^M[^M]+Z$/);
  });

  it("joins segments end to end and stops where three meet", () => {
    const at = (id: number): [number, number] => [id, 0];
    const star = chain(
      [
        [1, 0],
        [0, 2],
        [3, 0],
        [3, 4],
      ],
      at,
    );
    expect(star).toHaveLength(3);
    expect(star.every((l) => !l.closed)).toBe(true);
    const loop = chain(
      [
        [1, 2],
        [3, 2],
        [3, 1],
      ],
      at,
    );
    expect(loop).toEqual([{ pts: [1, 0, 2, 0, 3, 0], closed: true }]);
  });

  it("gives a map of a handful no countries: each concept is its own", () => {
    const nodes = ["a", "b", "c", "d"].map((id, i) => node(id, i));
    expect(regionsOf(nodes, [["a", "b"]])).toEqual({
      of: { a: "a", b: "b", c: "c", d: "d" },
      name: {},
    });
  });

  it("carves countries from runs of stages, named for their capitals", () => {
    const ids = ["a0", "a1", "a2", "b0", "b1", "b2", "c0", "c1", "c2", "d0", "d1", "d2"];
    const nodes = ids.map((id, i) => node(id, Math.floor(i / 3)));
    // b1 and d1 carry the most roads, so they are the capitals.
    const edges: ConceptEdge[] = [
      ["a0", "b1"],
      ["a1", "b1"],
      ["b1", "b0"],
      ["b1", "b2"],
      ["c0", "d1"],
      ["c1", "d1"],
      ["d1", "d0"],
      ["d1", "d2"],
    ];
    const { of, name } = regionsOf(nodes, edges);
    expect(new Set(ids.slice(0, 6).map((id) => of[id]))).toEqual(new Set(["b1"]));
    expect(new Set(ids.slice(6).map((id) => of[id]))).toEqual(new Set(["d1"]));
    expect(name).toEqual({ b1: "B1", d1: "D1" });
  });
});
