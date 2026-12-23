"use client";

// A concept's two cost axes, drawn the way an engraved atlas draws a place.
//
// Importance is settlement rank, which is also the bar the node is held to: a
// concept the learner must master is a city, one they only need to use is a
// town — a smaller open ring, its name in italic — and one they only need to
// recognise is a village, the smallest ring an atlas sets. Difficulty is relief: nothing on the
// ordinary ground, and a small range of peaks to the left of the city for a hard
// concept, shaded on the lee side. These are pictorial glyphs, not the relief
// shading `atlasTerrain.ts` removed on purpose — they say "this will take a
// climb" without turning the map back into a heightfield.
//
// All inline SVG strokes, no filters, so each glyph costs what a letter costs.

import {
  STATE_COLOR,
  type ConceptNode,
  type NodeDifficulty,
  type NodeState,
} from "@/lib/curriculum";
import { color, font, transition } from "@/lib/theme";
import type { Language } from "@/lib/i18n";

/** One peak: a crest, its lit side bare and its lee side hachured. */
function Peak({ x, y, ink, h }: { x: number; y: number; ink: string; h: number }) {
  const w = h * 0.62;
  return (
    <g transform={`translate(${x} ${y})`} fill="none" stroke={ink} strokeLinejoin="round">
      <path
        d={`M${-w} 0 L${-w * 0.35} ${-h * 0.62} L0 ${-h} L${w * 0.42} ${-h * 0.5} L${w} 0`}
        fill={color.card}
        strokeWidth={0.95}
        strokeLinecap="round"
      />
      <path
        d={[0.12, 0.34, 0.56, 0.76]
          .map((t) => `M${w * t} ${-h * (1 - t) * 0.94} L${w * t * 0.72} ${-h * 0.1}`)
          .join(" ")}
        strokeWidth={0.5}
        strokeLinecap="round"
      />
    </g>
  );
}

/**
 * The relief beside a city, in the city's own coordinates (the city at 0,0):
 * a small range for a hard concept, and nothing at all for the rest. Every
 * concept of ordinary difficulty used to wear one hill, which said nothing and
 * read as a stray mark.
 */
export function Relief({
  difficulty,
  muted,
}: {
  difficulty?: NodeDifficulty;
  muted?: boolean;
}) {
  if (difficulty !== "hard") return null;
  const ink = muted ? color.inkFaint : color.inkMuted;
  return (
    <g aria-hidden>
      <Peak x={-34} y={-5} ink={ink} h={10} />
      <Peak x={-17} y={-6} ink={ink} h={11} />
      <Peak x={-26} y={-4} ink={ink} h={15} />
    </g>
  );
}

/** The settlement a node's importance is drawn as. */
export type Rank = "city" | "town" | "village";

export function rankOf(importance: ConceptNode["importance"]): Rank {
  return importance === "working"
    ? "town"
    : importance === "peripheral"
      ? "village"
      : "city";
}

const WORDS = {
  en: {
    city: "City",
    town: "Town",
    village: "Village",
    bar: { city: "master it", town: "use it", village: "recognise it" },
    easy: "Lowland",
    medium: "In the hills",
    hard: "In the mountains",
    hills: "Mountains — a hard concept",
    minutes: (n: number) => `~${n} min left`,
  },
  "pt-BR": {
    city: "Cidade",
    town: "Vila",
    village: "Aldeia",
    bar: { city: "domine", town: "use", village: "reconheça" },
    easy: "Planície",
    medium: "Nas colinas",
    hard: "Nas montanhas",
    hills: "Montanhas — conceito difícil",
    minutes: (n: number) => `~${n} min restantes`,
  },
} as const;

/** "Town · In the mountains" — the node's two axes in atlas words. */
export function settlementLine(
  node: Pick<ConceptNode, "importance" | "difficulty">,
  lang: Language,
): string {
  const w = WORDS[lang];
  return `${w[rankOf(node.importance)]} · ${w[node.difficulty ?? "medium"]}`;
}

/** "Learning · Town · In the mountains" — a state label with the node's axes.
 *  A gap is a sub-point of its parent, so it has no rank or relief of its own. */
export function withSettlement(
  label: string,
  node: Pick<ConceptNode, "importance" | "difficulty" | "gap">,
  lang: Language,
): string {
  return node.gap ? label : `${label} · ${settlementLine(node, lang)}`;
}

/** "~38 min left" — what the node still owes, from `minutesLeft`. */
export function minutesLine(minutes: number, lang: Language): string {
  return WORDS[lang].minutes(minutes);
}

/** The legend row: the three settlement marks with the bar each holds a node
 *  to, then the two relief glyphs, in words. */
export function SettlementLegend({ lang }: { lang: Language }) {
  const w = WORDS[lang];
  const item = (
    glyph: React.ReactNode,
    label: string,
    italic?: boolean,
    hill?: boolean,
  ) => (
    <span style={{ display: "flex", alignItems: "center", gap: 11 }}>
      <svg
        width={16}
        height={16}
        viewBox={hill ? "-34 -26 36 36" : "-9 -9 18 18"}
        aria-hidden
        style={{ overflow: "visible" }}
      >
        {glyph}
      </svg>
      <span style={{ fontStyle: italic ? "italic" : undefined }}>{label}</span>
    </span>
  );
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 6,
        marginTop: 14,
        fontFamily: font.serif,
        fontSize: 14,
        color: color.inkMuted,
      }}
    >
      {item(<CityMark importance="core" />, `${w.city} — ${w.bar.city}`)}
      {item(<CityMark importance="working" />, `${w.town} — ${w.bar.town}`, true)}
      {item(
        <CityMark importance="peripheral" />,
        `${w.village} — ${w.bar.village}`,
        true,
      )}
      {item(<Relief difficulty="hard" />, w.hills, false, true)}
    </div>
  );
}

/**
 * The settlement mark itself: a ring sized by rank, filled as far as the learner
 * has come. Each state has its own shape as well as its colour — an empty ring
 * nobody has reached, a gilt ring with an open heart that can be entered, a disc
 * filling like a dial while it is worked, the same dial on a broken ring when it
 * didn't hold, and a full disc under the wax once it is learned.
 */
export function CityMark({
  importance,
  state = "unknown",
  share = 0,
}: {
  importance?: ConceptNode["importance"];
  state?: NodeState;
  /** How much of its ladder is behind it, 0–1. */
  share?: number;
}) {
  const r = { city: 7.4, town: 6.4, village: 5 }[rankOf(importance)];
  const tint = STATE_COLOR[state];
  const locked = state === "unknown";
  const working = state === "learning" || state === "shaky";
  const open = state === "frontier";
  return (
    <>
      <circle
        r={r}
        fill={open || state === "mastered" ? tint : color.card}
        stroke={locked ? color.inkFaint : state === "gap" ? tint : color.ink}
        strokeWidth={locked ? 1.2 : 1.6}
        strokeDasharray={
          state === "shaky" ? "3.4 2" : state === "gap" ? "2.4 2" : undefined
        }
        style={{ transition: transition("fill", "fast") }}
      />
      {working && <path d={sector(r - 1.9, Math.max(0.25, share))} fill={tint} />}
      {open && <circle r={r * 0.36} fill={color.card} />}
      {state === "gap" && <circle r={1.8} fill={tint} />}
    </>
  );
}

/** A slice of a disc from twelve o'clock, `share` of the way round. */
function sector(r: number, share: number) {
  const a = 2 * Math.PI * Math.min(share, 0.999);
  const to = `${(r * Math.sin(a)).toFixed(2)} ${(-r * Math.cos(a)).toFixed(2)}`;
  return `M0 0V${-r}A${r} ${r} 0 ${share > 0.5 ? 1 : 0} 1 ${to}Z`;
}
