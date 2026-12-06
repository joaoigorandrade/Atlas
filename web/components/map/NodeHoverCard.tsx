"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  STATE_COLOR,
  meetsPrereq,
  minutesLeft,
  phaseIndex,
  phaseLabel,
  phasePlan,
  primaryPhase,
  readingProgress,
  shakyLine,
  stateConfidence,
  stateLabel,
  type ConceptEdge,
  type ConceptNode,
  type PhaseId,
  type ConsumeProgress,
  type NodeState,
  type ProgressState,
  type ShakyReason,
} from "@/lib/curriculum";
import { color, font, motion, small } from "@/lib/theme";
import { usePresence } from "@/lib/motion";
import NodeSeal from "@/components/map/NodeSeal";
import { minutesLine, settlementLine } from "@/components/map/Relief";
import { SEAL } from "@/components/map/MapNode";
import type { ViewTransform } from "@/components/map/mapGeometry";
import { useLanguage, useT } from "@/lib/i18n";

const STRINGS = {
  en: {
    next: (phase: string) => `Next · ${phase}`,
    inReview: "In review",
    locked: "Locked",
    prereqsMet: (met: number, total: number) => `${met}/${total} prereqs met`,
    unlocks: (n: number) => `Unlocks ${n}`,
    openGaps: (n: number) => `${n} open ${n === 1 ? "gap" : "gaps"}`,
    reading: (read: number, total: number) => `${read} of ${total} read`,
    open: "Double-click to open",
    select: "Click to select",
  },
  "pt-BR": {
    next: (phase: string) => `Próximo · ${phase}`,
    inReview: "Em revisão",
    locked: "Bloqueado",
    prereqsMet: (met: number, total: number) => `${met}/${total} pré-requisitos`,
    unlocks: (n: number) => `Desbloqueia ${n}`,
    openGaps: (n: number) => `${n} ${n === 1 ? "lacuna aberta" : "lacunas abertas"}`,
    reading: (read: number, total: number) => `${read} de ${total} lidas`,
    open: "Clique duplo para abrir",
    select: "Clique para selecionar",
  },
} as const;

export interface NodeHoverCardProps {
  node: ConceptNode;
  displayState: NodeState;
  /** Display state of every node — decides which prerequisites are met. */
  display: Record<string, NodeState>;
  edges: ConceptEdge[];
  /** Real review history for this node — the spiral's last tick (#13). */
  reviewed: boolean;
  /** Which phases of this node's plan the learner has finished. Mastery state
   *  is derived from it, and so is which rung of the plan reads as current. */
  phasesDone?: readonly PhaseId[];
  shakyReason?: ShakyReason;
  consumeProgress?: ConsumeProgress;
  /** Screen-space centre of the node chip, in canvas pixels. */
  x: number;
  y: number;
  /** Half the chip's on-screen height — how far the card clears the node. */
  reach: number;
  /** Open upward: the node sits too low for the card to fit beneath it. */
  above: boolean;
}

/**
 * The peek: what a node is, without opening it.
 *
 * Hovering a node already lit its prerequisite chain and started warming its
 * first surface; the one thing it didn't do was say anything. This is the
 * node's state, where it sits in the spiral, and what it costs or unlocks —
 * the rail's answer to "should I click this", at a glance and without
 * committing a selection to it.
 *
 * Pointer-only by construction (`pointer-events: none`, `aria-hidden`): every
 * line here is already reachable in the detail rail, which is what the
 * keyboard and a screen reader get.
 */
export default function NodeHoverCard({
  shown,
}: {
  /** Null closes the card; it stays mounted through its exit. */
  shown: NodeHoverCardProps | null;
}) {
  const { mounted, state } = usePresence(Boolean(shown), EXIT_MS);
  const last = useRef<NodeHoverCardProps | null>(null);
  useEffect(() => {
    if (shown) last.current = shown;
  });

  const props = shown ?? last.current;
  if (!mounted || !props) return null;
  return <Body {...props} presence={state === "in"} />;
}

const EXIT_MS = motion.duration.fast;

function Body({
  node,
  displayState,
  display,
  edges,
  reviewed,
  phasesDone,
  shakyReason,
  consumeProgress,
  x,
  y,
  reach,
  above,
  presence,
}: NodeHoverCardProps & { presence: boolean }) {
  const t = useT(STRINGS);
  const { language } = useLanguage();
  const stateColor = STATE_COLOR[displayState];

  const prereqIds = edges
    .filter(([, to, dashed]) => to === node.id && !dashed)
    .map(([from]) => from);
  const met = prereqIds.filter((id) => meetsPrereq(display[id] as ProgressState)).length;
  const unlocks = edges.filter(([from, , dashed]) => from === node.id && !dashed).length;
  const gaps = edges.filter(([from, , dashed]) => from === node.id && dashed).length;

  const plan = phasePlan(node);
  const phase = phaseIndex(plan, phasesDone, displayState, reviewed);
  const nextUp = primaryPhase(plan, phasesDone, displayState);
  const reading =
    consumeProgress && !consumeProgress.finished && consumeProgress.total > 0
      ? readingProgress(consumeProgress)
      : null;
  // Same order the detail rail uses: what the concept IS first, and copy about
  // its mastery state only for a node that has no sentence of its own. The
  // facts row below already carries where this node stands, so the state copy
  // was saying it twice.
  const line =
    node.summary?.trim() ||
    (displayState === "shaky"
      ? shakyLine(shakyReason, language, plan)
      : stateConfidence(displayState, language, plan));

  // The one thing worth saying about where this node stands: the phase it is
  // owed, or the reason it can't be entered at all.
  const standing =
    displayState === "unknown"
      ? t.prereqsMet(met, prereqIds.length)
      : phase < 0
        ? t.locked
        : // Same function the rail's CTA names itself from, so the peek can't
          // promise a phase the click won't open.
          nextUp
          ? t.next(phaseLabel(nextUp))
          : t.inReview;

  // What the node costs: its rank and relief, and the work it still owes.
  const owed =
    node.gap || displayState === "mastered" ? 0 : minutesLeft(node, phasesDone);
  const facts = [
    node.gap ? null : settlementLine(node, language),
    owed > 0 ? minutesLine(owed, language) : null,
    reading ? t.reading(reading.read, reading.total) : null,
    gaps > 0 ? t.openGaps(gaps) : null,
    unlocks > 0 ? t.unlocks(unlocks) : null,
  ].filter(Boolean) as string[];

  return (
    // Positioner. It owns the centring transform and the placement, leaving
    // `transform` on the card itself free for the peek animation.
    <div
      aria-hidden
      style={{
        position: "absolute",
        left: x,
        [above ? "bottom" : "top"]: above
          ? `calc(100% - ${y - reach - 12}px)`
          : y + reach + 12,
        transform: "translateX(-50%)",
        zIndex: 12,
        pointerEvents: "none",
      }}
    >
      <div
        style={{
          width: 272,
          background: color.card,
          border: `1px solid ${color.rule}`,
          outline: `1px solid ${color.hairline}`,
          outlineOffset: -4,
          borderTop: `3px solid ${stateColor}`,
          borderRadius: 3,
          boxShadow: "0 16px 40px rgba(var(--shade),.17)",
          padding: "12px 14px 11px",
          transformOrigin: above ? "50% 100%" : "50% 0",
          animation: presence
            ? `peekIn ${motion.duration.fast}ms ${motion.ease.enter} both`
            : `peekOut ${EXIT_MS}ms ${motion.ease.exit} both`,
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 7,
            marginBottom: 5,
          }}
        >
          <NodeSeal node={node} state={displayState} done={phasesDone} size={18} />
          <span
            style={{
              fontFamily: font.mono,
              fontSize: small(9.5),
              letterSpacing: "0.13em",
              textTransform: "uppercase",
              color: stateColor,
            }}
          >
            {stateLabel(displayState, language)}
          </span>
        </div>

        <div
          style={{
            fontFamily: font.serif,
            fontSize: 17,
            lineHeight: 1.18,
            fontStyle: displayState === "gap" ? "italic" : "normal",
            marginBottom: 7,
          }}
        >
          {node.label}
        </div>

        <div
          style={{
            fontSize: 12.5,
            lineHeight: 1.5,
            color: color.inkSoft,
            // Three lines of the confidence copy; the rail carries the rest.
            display: "-webkit-box",
            WebkitLineClamp: 3,
            WebkitBoxOrient: "vertical",
            overflow: "hidden",
          }}
        >
          {line}
        </div>

        <div
          style={{
            marginTop: 10,
            paddingTop: 9,
            borderTop: `1px solid ${color.hairline}`,
            fontFamily: font.mono,
            fontSize: small(10),
            letterSpacing: "0.06em",
            color: color.inkMuted,
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              flexWrap: "wrap",
              gap: "3px 10px",
            }}
          >
            <span style={{ color: stateColor }}>{standing}</span>
            {facts.map((fact) => (
              <span key={fact}>{fact}</span>
            ))}
          </div>
          {/* What the pointer can do about any of it, kept on its own line so
              a long fact never pushes it out of the card. */}
          <div style={{ marginTop: 5, color: color.inkGhost }}>
            {displayState === "unknown" ? t.select : t.open}
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Hold a hovered value until the cursor has settled on it.
 *
 * A map is mostly the space between nodes; without this, crossing three of
 * them on the way somewhere flashes three cards. The first open waits for a
 * real pause, and once a card is up, moving to the next node swaps it fast —
 * by then the learner is reading, not passing through.
 */
export function useDwell(value: string | null, ms = 300, handoffMs = 90): string | null {
  const [settled, setSettled] = useState<string | null>(null);
  const open = settled !== null;

  useEffect(() => {
    if (value === null) {
      setSettled(null);
      return;
    }
    if (value === settled) return;
    const timer = setTimeout(() => setSettled(value), open ? handoffMs : ms);
    return () => clearTimeout(timer);
  }, [value, settled, open, ms, handoffMs]);

  return settled;
}

/** Half the peek card's width, and how much room it needs below a node. */
const CARD_HALF = 136;
const CARD_CLEARANCE = 190;

/**
 * Where the peek for `peekId` sits on screen, and what it says: beside the
 * node at the current view, kept inside the canvas, opening upward when there
 * is no room below.
 */
export function usePeek(
  peekId: string | null,
  view: ViewTransform,
  box: { w: number; h: number },
  map: {
    nodes: ConceptNode[];
    positions: Record<string, { x: number; y: number }>;
    display: Record<string, NodeState>;
    edges: ConceptEdge[];
    reviewedNodes?: string[];
    shakyReasons?: Record<string, ShakyReason>;
    phasesDone?: Record<string, readonly PhaseId[]>;
    consumeProgress?: Record<string, ConsumeProgress>;
  },
): NodeHoverCardProps | null {
  const {
    nodes,
    positions,
    display,
    edges,
    reviewedNodes,
    shakyReasons,
    phasesDone,
    consumeProgress,
  } = map;
  return useMemo(() => {
    const node = peekId ? nodes.find((n) => n.id === peekId) : null;
    const pos = node ? positions[node.id] : null;
    if (!node || !pos || !box.h) return null;
    const x = view.x + pos.x * view.scale;
    const y = view.y + pos.y * view.scale;
    // The seal and the name under it, scaled — the card clears both.
    const reach = (SEAL / 2 + 26) * view.scale;
    return {
      node,
      displayState: display[node.id] ?? "unknown",
      display,
      edges,
      reviewed: reviewedNodes?.includes(node.id) ?? false,
      phasesDone: phasesDone?.[node.id],
      shakyReason: shakyReasons?.[node.id],
      consumeProgress: consumeProgress?.[node.id],
      // Kept inside the canvas so a node near an edge doesn't push its card
      // off-screen.
      x: Math.min(
        Math.max(x, CARD_HALF + 8),
        Math.max(box.w - CARD_HALF - 8, CARD_HALF + 8),
      ),
      y,
      reach,
      above: y + reach + CARD_CLEARANCE > box.h,
    };
  }, [
    peekId,
    nodes,
    positions,
    view,
    display,
    edges,
    reviewedNodes,
    shakyReasons,
    phasesDone,
    consumeProgress,
    box,
  ]);
}
