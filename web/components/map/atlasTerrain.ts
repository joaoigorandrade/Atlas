// The generated atlas the concepts are drawn as, like a war map: every
// concept is a territory with a city at its heart, grouped into countries.
// The land is static — raised under every concept and roughened by seeded
// noise, so the coast never moves as the learner works — and progress shows
// as colour: a territory is washed in its country's colour as it is won, and
// hachured as terra incognita until it is reached.
//
// Two halves, both pure. `survey` (`atlasSurvey.ts`) works out the ground and
// traces its lines as vector paths; `wash`, here, lays the colour, which is soft
// and so stays a small bitmap. A mastery change only needs the second.

import type { ConceptEdge, ConceptNode, NodeState } from "@/lib/curriculum";
import type { Pt } from "@/components/map/mapGeometry";
import { hatch, type Frame } from "@/components/map/atlasTrace";

export { seedOf } from "@/components/map/atlasFields";

/** How strongly each state washes its territory in its country's colour. */
const HOLD: Record<NodeState, number> = {
  unknown: 0.1,
  frontier: 0.42,
  gap: 0.42,
  learning: 0.7,
  shaky: 0.6,
  mastered: 1,
};
/** A map this small has no countries to group: every concept is its own. */
const LONE = 5;

/**
 * Which country each concept belongs to. A curriculum is a journey through
 * its stages, so countries are runs of consecutive stages, about five
 * concepts each (at most six countries). Neither the domain nor the roots
 * work here: most maps have one root, and a domain is a stance, not a place.
 * Each country is named after its capital, the concept with the most roads.
 * A map of a handful has none: each territory is coloured as its own.
 */
export function regionsOf(nodes: ConceptNode[], edges: ConceptEdge[]) {
  const of: Record<string, string> = {};
  const name: Record<string, string> = {};
  const degree: Record<string, number> = {};
  for (const [a, b] of edges) {
    degree[a] = (degree[a] ?? 0) + 1;
    degree[b] = (degree[b] ?? 0) + 1;
  }
  if (nodes.length <= LONE)
    return { of: Object.fromEntries(nodes.map((n) => [n.id, n.id])), name };
  const stages = [...new Set(nodes.map((n) => n.g))].sort((a, b) => a - b);
  const count = Math.min(6, Math.max(1, Math.round(nodes.length / 5)));
  const target = nodes.length / count;
  const countries: ConceptNode[][] = [[]];
  for (const g of stages) {
    const stage = nodes.filter((n) => n.g === g);
    const cur = countries[countries.length - 1];
    // Close the country when adding this stage would overshoot more than stopping.
    const overshoot =
      Math.abs(cur.length + stage.length - target) > Math.abs(cur.length - target);
    if (cur.length && overshoot && countries.length < count) countries.push([...stage]);
    else cur.push(...stage);
  }
  for (const members of countries) {
    if (!members.length) continue; // no nodes yet: a reloaded map mounts before its graph
    const capital = members.reduce((best, n) =>
      (degree[n.id] ?? 0) > (degree[best.id] ?? 0) ? n : best,
    );
    for (const n of members) of[n.id] = capital.id;
    // The name is the capital's own label: on a country of a few cities it only
    // repeats a name the map already prints, set big over the top of it.
    if (members.length > 3) name[capital.id] = capital.label;
  }
  return { of, name };
}

export interface AtlasInput {
  ids: string[];
  edges: ConceptEdge[];
  positions: Record<string, Pt>;
  display: Record<string, NodeState>;
  region: Record<string, string>;
  /** Each country's name, keyed like `region` — sizes its label. */
  names: Record<string, string>;
  seed: number;
  /** Where the stages stand, left to right — each is told how far north the
   *  coast runs there, so its name can be set at sea. */
  stages?: number[];
}

type RGB = readonly [number, number, number];
export interface AtlasPalette {
  /** Hand-colouring, one per country, washed in along its edges. */
  regions: readonly RGB[];
}

/** A country's name, laid out: centre, type size and letter spacing. */
export interface Spot extends Pt {
  size: number;
  spacing: number;
}

/** The atlas's lines, as SVG path data in map units. */
export interface Lines {
  coast: string;
  /** Engraved water lining, nearest the coast first. */
  water: string[];
  /** Borders between countries, and the lighter ones between territories. */
  marches: string;
  borders: string;
}

/** The ground as surveyed: everything about the atlas but its colours. */
export interface Survey {
  frame: Frame;
  lit: string[];
  /** The territory under every cell, an index into `lit`, -1 at sea. */
  prov: Int16Array;
  /** Cells to the coast, negative at sea, and to the nearest border on land. */
  coast: Float32Array;
  border: Float32Array;
  /** Each territory's country, an index into the palette. */
  tint: number[];
  lines: Lines;
  spots: Record<string, Spot>;
  /** The northernmost land at each of `input.stages`, in map units. */
  tops: number[];
}

/** Terra incognita's hachures: short strokes along the edges of ground nobody
 *  has reached, its middle left bare for the city's name. */
export function hachures(s: Survey, display: Record<string, NodeState>): string {
  const { prov, coast, border, frame } = s;
  const dark = s.lit.map((id) => (display[id] ?? "unknown") === "unknown");
  const depth = HACHURE * frame.res;
  return hatch(frame, Math.max(3, Math.round(6.5 * frame.res)), (k) => {
    if (prov[k] < 0 || !dark[prov[k]]) return false;
    const d = Math.min(coast[k], border[k]);
    return d > 1 && d < depth;
  });
}
const HACHURE = 15;

/**
 * Lays the colour into `img`: each territory washed in its country's colour,
 * pooled along its edges as pigment does and as deep as the learner's hold on
 * it. Alpha falls off across the coast itself, so the soft bitmap never shows
 * past the drawn line.
 */
export function wash(
  img: ImageData,
  s: Survey,
  display: Record<string, NodeState>,
  pal: AtlasPalette,
) {
  const { data } = img;
  const { prov, coast, border } = s;
  const pool = 24 * s.frame.res;
  const hold = s.lit.map((id) => HOLD[display[id] ?? "unknown"]);
  const tint = s.tint.map((c) => pal.regions[c % pal.regions.length]);
  for (let k = 0; k < prov.length; k++) {
    const p = prov[k];
    if (p < 0) continue;
    const d = Math.min(coast[k], border[k]);
    const edge = Math.max(0, 1 - d / pool);
    const depth = (0.3 + edge * edge * 0.62) * hold[p];
    // A hair of bare paper either side of a border, as a careful hand leaves.
    const inside = Math.min(1, 0.35 + border[k]) * Math.min(1, coast[k] + 0.5);
    const c = tint[p];
    data[k * 4] = c[0];
    data[k * 4 + 1] = c[1];
    data[k * 4 + 2] = c[2];
    data[k * 4 + 3] = 255 * Math.min(1, depth) * inside;
  }
}
