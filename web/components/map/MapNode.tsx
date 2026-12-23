"use client";

// One concept on the map, drawn the way a war map draws a city: the concept
// is its territory (painted by `atlasTerrain.ts`), and this is the city at its
// heart — a town mark whose shape and colour say how far the learner has come
// (`CityMark`), a country's capital ringed twice, its name set underneath on a
// paper halo. A concept on the frontier sends out a beacon; the selected one is
// ringed and its name set on a slip of vellum; one on the "learn these first"
// path gets an amber ring of its own.
//
// Marks and names are held near one size on screen (`--k`, see `legible`), so a
// map framed whole on a phone still reads.

import { useMemo } from "react";
import {
  STATE_COLOR,
  baseIdOf,
  coreGraph,
  levelsOf,
  phasePlan,
  planGates,
  stateLabel,
  type ConceptEdge,
  type ConceptNode,
  type NodeState,
  type PhaseId,
} from "@/lib/curriculum";
import { useLanguage } from "@/lib/i18n";
import { RETENTION_TARGET } from "@/lib/fsrs";
import {
  alpha,
  color,
  elevation,
  font,
  map,
  motion,
  radius,
  transition,
} from "@/lib/theme";
import { WaxSeal } from "@/components/ui/Ornaments";
import { CityMark, Relief, rankOf } from "@/components/map/Relief";

/** The city's hit box in map units. `MapCanvas` sizes the peek's clearance
 *  from it. */
export const SEAL = 24;
export const CELEBRATE_MS = 900;

// Two blurs, not four: Safari re-rasterises every label's shadow on each zoom
// frame of the scaled layer, and the 2px + 6px pair reads as the same halo.
const HALO = `0 0 2px ${color.card}, 0 0 7px ${color.card}`;

export default function MapNode({
  node,
  pos,
  state,
  capital,
  arrival,
  building,
  selected,
  onPath,
  matches,
  earned,
  gapLabel,
  fade,
  done = [],
  room = 200,
  levels = [],
  onSelect,
  onDown,
  onOpen,
  onHover,
}: {
  node: ConceptNode;
  pos: { x: number; y: number };
  state: NodeState;
  /** Its review deck's mean retrievability (`nodeRetention`), if reviewed. */
  fade?: number;
  /** The phases it has finished — how far its dial has filled. */
  done?: readonly PhaseId[];
  /** How wide its name may run before it wraps, in map units (`nameRoom`). */
  room?: number;
  /** The concept its country is named after — drawn as the capital. */
  capital: boolean;
  /** The `animation` for the assemble beat, decided by the canvas. */
  arrival: string;
  building: boolean;
  selected: boolean;
  onPath: boolean;
  matches: boolean;
  /** The state this node just earned, while the celebration runs. */
  earned?: NodeState;
  gapLabel: string;
  /** One entry per level (I, II, III) of a concept the map gave deeper
   *  levels: whether that level is mastered. Empty for every other node. */
  levels?: boolean[];
  onSelect: () => void;
  onDown: (e: React.MouseEvent) => void;
  onOpen: () => void;
  onHover: (on: boolean) => void;
}) {
  const { language } = useLanguage();
  const frontier = state === "frontier";
  // A node left unknown after derivation is locked by definition; keep the
  // assemble moment uniform while the map is building.
  const locked = state === "unknown" && !building;
  const rank = capital ? "city" : rankOf(node.importance);
  const gates = planGates(phasePlan(node));
  // A level can only be gone to from a mastered concept, so until then the pips
  // are three empty circles that mean nothing.
  const deep = levels.length > 0 && (selected || levels.some(Boolean));
  const ring = (inset: number, border: string, extra?: React.CSSProperties) => (
    <span
      aria-hidden
      style={{
        position: "absolute",
        inset,
        borderRadius: "50%",
        border,
        pointerEvents: "none",
        ...extra,
      }}
    />
  );

  return (
    // Positioner. Owns `left`/`top` and the centring transform, so the chip
    // inside is free to use `transform` for hover — the two must not share a
    // property or the class and the inline style collide. `assemble` animates
    // `transform` too, which is why the arrival sits here and not on the chip.
    <div
      style={{
        position: "absolute",
        left: pos.x,
        top: pos.y,
        transform: "translate(-50%,-50%)",
        zIndex: selected ? 6 : frontier ? 4 : 2,
        // While building, `left`/`top` are transitioned: streamed concepts are
        // placed with a provisional vertical offset and the settling pass at
        // the end of the stream moves them. Only while building — dragging a
        // node on the real map must track the cursor exactly.
        transition: building ? transition(["left", "top"], "slow", "enter") : undefined,
        animation: arrival,
      }}
    >
      <div style={{ transform: "scale(var(--k, 1))" }}>
        <div
          className="at-lift at-city"
          data-testid={`node-${node.id}`}
          data-state={state}
          role="button"
          tabIndex={0}
          aria-label={`${node.label} — ${stateLabel(state, language)}`}
          onKeyDown={(e) => {
            // The map is a mouse surface — pan, drag, double-click to begin —
            // and none of that is reachable from a keyboard. Enter selects
            // (opening the detail rail, whose phase buttons are ordinary
            // buttons), and that is the whole ladder: every action on a node
            // lives in that rail.
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              onSelect();
            }
          }}
          onMouseDown={onDown}
          onDoubleClick={onOpen}
          onMouseEnter={() => onHover(true)}
          onMouseLeave={() => onHover(false)}
          style={{
            position: "relative",
            width: SEAL,
            height: SEAL,
            borderRadius: "50%",
            cursor: "pointer",
            userSelect: "none",
            opacity: matches ? 1 : 0.24,
          }}
        >
          {frontier && (
            <>
              {ring(0, `1px solid ${map.trail}`, { opacity: 0.55 })}
              {ring(0, `1.5px solid ${map.trail}`, {
                opacity: 0,
                animation: "bloom 3.2s ease-out infinite",
              })}
            </>
          )}
          {capital && !selected && ring(0.5, `1px solid ${color.inkMuted}`)}
          {selected && ring(-3, `2px solid ${color.accent}`)}
          {onPath && !selected && ring(-2, `1.5px dashed ${map.trail}`)}
          <svg
            width={SEAL}
            height={SEAL}
            viewBox="-11 -11 22 22"
            style={{
              display: "block",
              overflow: "visible",
              // A mastered city fades as its cards come due (W4.2): forgetting
              // shown where the learner plans. Opacity, never a filter (Safari).
              opacity:
                state === "mastered" && fade !== undefined && fade < RETENTION_TARGET
                  ? 0.4 + 0.6 * (fade / RETENTION_TARGET)
                  : undefined,
              // A node changing state is the point of the whole product; the
              // colour arrives in the city, and the pop lands on top of it.
              animation: earned
                ? `markPop ${CELEBRATE_MS}ms ${motion.ease.spring} both`
                : undefined,
            }}
          >
            {/* How hard the climb is, drawn beside the city it leads to. */}
            {state !== "gap" && <Relief difficulty={node.difficulty} muted={locked} />}
            <CityMark
              importance={capital ? "core" : node.importance}
              state={state}
              share={gates.filter((g) => done.includes(g)).length / gates.length}
            />
          </svg>
          {earned &&
            earned !== "mastered" &&
            ring(-1, `2px solid ${STATE_COLOR[earned]}`, {
              animation: `bloom ${CELEBRATE_MS}ms ${motion.ease.enter} both`,
            })}
          {/* Mastery is sealed: wax pressed over the city, and pressed live the
              moment it is earned. */}
          {state === "mastered" && (
            <WaxSeal
              size={rank === "village" ? 17 : 21}
              stamp={earned === "mastered"}
              style={{ position: "absolute", inset: 0, margin: "auto" }}
            />
          )}
          <span
            style={{
              position: "absolute",
              top: SEAL + (selected ? 9 : 4),
              left: "50%",
              transform: "translateX(-50%)",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: 4,
              width: "max-content",
              maxWidth: `calc(${room}px / var(--k, 1))`,
              padding: "1px 8px 2px",
              textAlign: "center",
              textWrap: "balance",
              fontFamily: font.display,
              fontSize: capital ? 18.5 : rank === "village" ? 15 : 16.5,
              lineHeight: 1.16,
              // A spawned gap is a lacuna in its parent, not a place of its own.
              fontStyle: state === "gap" ? "italic" : undefined,
              color: locked && !selected ? color.inkMuted : color.ink,
              ...(selected
                ? {
                    background: color.card,
                    borderRadius: radius.control - 1,
                    boxShadow: `0 0 0 1px ${color.hairlineStrong}, ${elevation.rest}`,
                  }
                : { textShadow: HALO }),
            }}
          >
            {node.label}
            {/* I · II · III, filled as each is mastered — plain shapes, no
                filter, so Safari's zoom never re-rasterises them. */}
            {deep && (
              <svg
                data-testid="depth-pips"
                aria-label={`${levels.filter(Boolean).length}/${levels.length}`}
                width={levels.length * 13 - 3}
                height={4}
                style={{ flex: "0 0 auto", marginBottom: 2 }}
              >
                {levels.map((done, i) => (
                  <rect
                    key={i}
                    x={i * 13 + 0.5}
                    y={0.5}
                    width={9}
                    height={3}
                    rx={1.5}
                    fill={done ? STATE_COLOR.mastered : color.card}
                    stroke={done ? STATE_COLOR.mastered : color.inkFaint}
                    strokeWidth={0.9}
                  />
                ))}
              </svg>
            )}
            {state === "gap" && (
              <span
                style={{
                  fontFamily: font.caps,
                  fontSize: 10.5,
                  fontStyle: "normal",
                  letterSpacing: "0.06em",
                  textTransform: "uppercase",
                  color: map.gapInk,
                  background: color.card,
                  border: `1px solid ${alpha(map.gapInk, 40)}`,
                  borderRadius: 3,
                  padding: "0 6px 1px",
                  textShadow: "none",
                }}
              >
                {gapLabel}
              </span>
            )}
          </span>
        </div>
      </div>
    </div>
  );
}

/**
 * What the canvas draws of a graph that holds deeper levels. A level is a
 * hidden node: the map draws only the map proper, gives a base with levels its
 * pips (I · II · III, filled per mastered level), and rings the base's dot
 * while one of its levels is the selection.
 */
export function useLevels(
  allNodes: ConceptNode[],
  allEdges: ConceptEdge[],
  selectedId: string | null,
  display: Record<string, NodeState>,
) {
  const core = useMemo(
    () => coreGraph({ nodes: allNodes, edges: allEdges }),
    [allNodes, allEdges],
  );
  const pips = useMemo(() => {
    const out: Record<string, boolean[]> = {};
    for (const n of core.nodes)
      if (n.deeper?.length)
        out[n.id] = levelsOf({ nodes: allNodes }, n).map(
          (l) => !!l && display[l.id] === "mastered",
        );
    return out;
  }, [core, allNodes, display]);
  return { ...core, selectedId: selectedId && baseIdOf(selectedId), pips };
}
