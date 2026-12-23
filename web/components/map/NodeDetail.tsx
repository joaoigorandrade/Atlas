"use client";

import { memoLatest } from "@/components/ui/memoLatest";
import { useEffect, useRef, useState } from "react";
import {
  STATE_COLOR,
  neighboursOf,
  nextStopOf,
  phaseIndex,
  phaseLabel,
  phasePlan,
  phaseSkipNudge,
  proofGate,
  provesOnSight,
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
  type ShakyReason,
} from "@/lib/curriculum";
import {
  alpha,
  asText,
  color,
  elevation,
  kicker,
  layout,
  motion,
  type,
} from "@/lib/theme";
import { usePresence, type PresenceState } from "@/lib/motion";
import { useLanguage, useT } from "@/lib/i18n";

import Rich from "@/components/Rich";
import { SkeletonBars } from "@/components/Pending";
import { STRINGS } from "@/components/map/nodeDetailCopy";
import NodeSeal from "@/components/map/NodeSeal";
import { WaxSeal } from "@/components/ui/Ornaments";
import Button from "@/components/ui/Button";
import { plateStyle } from "@/components/ui/Plate";
import PhaseSteps from "@/components/map/PhaseSteps";
import StateMark from "@/components/map/StateMark";
import { SkipNudge } from "@/components/map/SkipNudge";
import DepthLevels from "@/components/map/DepthLevels";

/** A locked node with nothing on the way to it: drawn, but inert. */
const LOCKED = {
  cursor: "default",
  background: color.inkWash,
  color: color.inkFaint,
  boxShadow: `inset 0 0 0 1px ${color.hairline}`,
};

interface NodeDetailProps {
  node: ConceptNode;
  displayState: NodeState;
  /** The live graph — spawned gap nodes appear here too. */
  nodes: ConceptNode[];
  edges: ConceptEdge[];
  /** Display state of every node — colors the prerequisite/unlock chips. */
  display: Record<string, NodeState>;
  /** Real review history exists for this node — gates "Retained ✓" (#13). */
  reviewed: boolean;
  /** Which phases of this node's plan the learner has finished. Mastery state
   *  is derived from it, and so is which rung of the plan reads as current. */
  phasesDone?: readonly PhaseId[];
  /** How the node became Shaky, when it is — selects honest copy (#14). */
  shakyReason?: ShakyReason;
  /** This node's own sentence is missing and is being written right now — the
   *  summary box shows the shape of it instead of falling back to copy about
   *  the mastery state. False once the attempt has failed (or offline), which
   *  is what keeps the fallback reachable. */
  summaryWriting?: boolean;
  /** How far into this node's reading pass the learner got, when they have
   *  opened it — the phase spiral reads it so a part-read node doesn't get
   *  Consume *and* Socratic ticked off (§6). */
  consumeProgress?: ConsumeProgress;
  onSelect: (id: string) => void;
  onPrimaryAction: (node: ConceptNode, displayState: NodeState) => void;
  /** A phase-row action: re-do a done phase, start the current, or jump ahead. */
  onPhaseAction: (node: ConceptNode, displayState: NodeState, phaseIdx: number) => void;
  /** Prune a frontier node as diagnosed-known — the aggressive faster lever. */
  onSkipKnown: (node: ConceptNode) => void;
  /** Open the next deeper level of a mastered node (`useDepth`). */
  onGoDeeper?: (fromId: string) => void;
}

/**
 * The right rail. A drawer, so it arrives from the edge it lives on and leaves
 * the same way — `open` going false starts the exit rather than deleting the
 * panel mid-air, and the last node is held back so there is something to
 * animate out.
 */
function NodeDetail({
  visible,
  node,
  displayState,
  ...rest
}: Omit<NodeDetailProps, "node" | "displayState"> & {
  /** Collapsed by the narrow-viewport rail, and false with nothing selected. */
  visible: boolean;
  node: ConceptNode | null;
  displayState: NodeState | null;
}) {
  const open = visible && Boolean(node && displayState);
  const { mounted, state } = usePresence(open, EXIT_MS);
  const last = useRef<NodeDetailProps | null>(null);
  useEffect(() => {
    if (node && displayState) last.current = { node, displayState, ...rest };
  });

  const shown = node && displayState ? { node, displayState, ...rest } : last.current;
  if (!mounted || !shown) return null;
  return <NodeDetailBody {...shown} presence={state} />;
}

const EXIT_MS = motion.duration.base;

function NodeDetailBody({
  presence,
  node,
  displayState,
  nodes,
  edges,
  display,
  reviewed,
  phasesDone,
  shakyReason,
  consumeProgress,
  summaryWriting,
  onSelect,
  onPrimaryAction,
  onPhaseAction,
  onSkipKnown,
  onGoDeeper,
}: NodeDetailProps & { presence: PresenceState }) {
  const t = useT(STRINGS);
  const { language } = useLanguage();
  const labelOf = (id: string) => nodes.find((n) => n.id === id)?.label ?? id;
  const stateColor = STATE_COLOR[displayState];
  // This node's own ladder — its stored plan, not one fixed list for the whole
  // map. Rung count and rung meaning both vary by what kind of thing it is.
  const plan = phasePlan(node);
  const currentPhase = phaseIndex(plan, phasesDone, displayState, reviewed);
  // What the primary button opens — and therefore what it has to be called.
  const ctaPhase = primaryPhase(plan, phasesDone, displayState);
  const ctaPhaseLabel = ctaPhase ? phaseLabel(ctaPhase) : "";
  // Shown on the Consume row when there is a real, unfinished pass behind it.
  const reading =
    consumeProgress && !consumeProgress.finished && consumeProgress.total > 0
      ? readingProgress(consumeProgress)
      : null;
  const locked = displayState === "unknown";
  // Every section known before it was read: the ladder is re-teaching (W3.4).
  const proving = provesOnSight(
    plan,
    phasesDone,
    displayState,
    consumeProgress,
    shakyReason,
  );
  // A lacuna is not a map topic: no six-phase spiral, no green CTA. It is one
  // targeted Socratic pass hanging off its parent, and it reads that way.
  const isGap = displayState === "gap";
  // What this concept *is*, which is what the learner opened the node to find
  // out. Copy about the mastery state is the fallback, not the headline: it
  // only shows for a node with no summary — a run persisted before summaries,
  // or a concept whose sentence the generation dropped — and even then only
  // once backfilling that sentence has actually been ruled out, since the same
  // paragraph under every Learning concept says nothing about this one.
  const summary = node.summary?.trim();
  const stateLine =
    displayState === "shaky"
      ? shakyLine(shakyReason, language, plan)
      : stateConfidence(displayState, language, plan);

  // A tapped ahead-of-recommendation phase awaiting the gentle skip nudge.
  const [pendingSkip, setPendingSkip] = useState<number | null>(null);
  useEffect(() => setPendingSkip(null), [node.id, displayState]);
  const runPhase = (i: number) => (
    setPendingSkip(null),
    onPhaseAction(node, displayState, i)
  );

  // An edge means a different thing per domain, so the words on it must too:
  // "set the stage for" where the map is read in time, "finish before you
  // can start" where the material does not go back.
  const edgeLabel =
    node.domain === "interpretive"
      ? { back: t.ledHere, forward: t.ledTo }
      : node.domain === "craft"
        ? { back: t.finishFirst, forward: t.thenComes }
        : { back: locked ? t.learnFirst : t.prerequisites, forward: t.unlocks };
  const { gapIds, parentIds, prereqIds, dependentIds } = neighboursOf(
    { nodes, edges },
    node,
  );
  // A finished ladder that open gaps hold off green: the button closes one.
  const gapCta = !ctaPhase && displayState === "learning" ? gapIds[0] : undefined;
  // A node just learned walks on to what it opened: its cards were kept in the
  // "Guardar" pass right after Perform, and their due status shows on its own.
  const walkOn = nextStopOf(displayState, dependentIds, display);
  const owed = () => onPrimaryAction(node, displayState);
  const second: [string, string, () => void] | null = proving
    ? ["action-walk-ladder", t.walkLadder(ctaPhaseLabel), owed]
    : displayState === "frontier"
      ? ["action-skip-known", t.skipKnown, () => onSkipKnown(node)]
      : null;

  // A locked concept's own button can do nothing, so it points at the first
  // thing on the way to it that can be started.
  const way = (id: string, seen: string[] = []): string | undefined =>
    edges
      .filter(([from, to, dashed]) => to === id && !dashed && !seen.includes(from))
      .map(([from]) => from)
      .filter((from) => display[from] !== "mastered")
      .map((from) =>
        (display[from] ?? "unknown") === "unknown" ? way(from, [...seen, id]) : from,
      )
      .find(Boolean);
  const first = locked ? way(node.id) : undefined;

  const chips = (title: string, ids: string[]) =>
    ids.length > 0 && (
      <div style={{ marginTop: 22 }}>
        <div style={{ ...kicker(11), marginBottom: 8 }}>{title}</div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          {ids.map((id) => (
            <button
              key={id}
              className="at-press at-chip"
              onClick={() => onSelect(id)}
              title={stateLabel(display[id] ?? "unknown", language)}
            >
              <StateMark state={display[id] ?? "unknown"} size={13} />
              {labelOf(id)}
            </button>
          ))}
        </div>
      </div>
    );

  return (
    <div
      data-testid="panel-node"
      className="at-node-panel at-stagger"
      data-node={node?.id ?? ""}
      role="complementary"
      aria-label={node?.label}
      style={{
        position: "absolute",
        top: layout.topBar,
        bottom: 0,
        right: 0,
        width: layout.nodePanel,
        background: `url(/paper-grain.png) 0 0 / 256px, ${isGap ? color.dangerBg : color.card}`,
        borderLeft: `1px solid ${isGap ? alpha(stateColor, 45) : color.hairlineStrong}`,
        boxShadow: elevation.rest,
        padding: "26px 24px 32px",
        zIndex: 15,
        overflowY: "auto",
        animation:
          presence === "in"
            ? `drawerIn ${motion.duration.slow}ms ${motion.ease.enter} both`
            : `drawerOut ${EXIT_MS}ms ${motion.ease.exit} both`,
      }}
    >
      {/* The same mark the map draws this concept with, at field-card size —
          ring and all, so the phases below have a picture above them. */}
      <div style={{ display: "flex", alignItems: "center", gap: 14, marginBottom: 14 }}>
        <span style={{ position: "relative", flex: "0 0 auto" }}>
          <NodeSeal node={node} state={displayState} done={phasesDone} size={50} />
          {displayState === "mastered" && (
            <WaxSeal size={24} style={{ position: "absolute", right: -8, bottom: -6 }} />
          )}
        </span>
        <div style={{ minWidth: 0 }}>
          <div style={{ ...kicker(12, "0.1em", asText(stateColor)), marginBottom: 3 }}>
            {stateLabel(displayState, language)}
          </div>
          <div
            style={{
              ...type.title,
              fontSize: isGap ? 22 : 27,
              fontStyle: isGap ? "italic" : "normal",
              lineHeight: 1.12,
              textWrap: "balance",
            }}
          >
            {node.label}
          </div>
        </div>
      </div>

      <div
        style={{
          ...type.body,
          lineHeight: 1.5,
          color: color.inkSoft,
          marginBottom: 22,
          ...(summary || !summaryWriting
            ? null
            : { display: "flex", flexDirection: "column", gap: 8 }),
        }}
      >
        {summary ? (
          <Rich text={summary} />
        ) : summaryWriting ? (
          <SkeletonBars widths={["100%", "78%"]} heights={11} />
        ) : (
          <Rich text={stateLine} />
        )}
      </div>

      <DepthLevels {...{ node, nodes, display, onSelect, onGoDeeper }} />
      {isGap ? (
        <>
          <div style={{ ...kicker(11), marginBottom: 8 }}>{t.repair}</div>
          <div
            style={{
              ...plateStyle,
              display: "flex",
              alignItems: "center",
              gap: 12,
              padding: "13px 15px",
            }}
          >
            <StateMark state="gap" size={18} />
            <span style={{ ...type.note, fontSize: 16, fontWeight: 600 }}>
              {t.repairStep}
            </span>
            <span style={{ ...type.note, marginLeft: "auto", color: color.inkMuted }}>
              {t.repairNote}
            </span>
          </div>
          {chips(t.spawnedFrom, parentIds)}
          <div style={{ height: 22 }} />
        </>
      ) : (
        <>
          <PhaseSteps
            node={node}
            plan={plan}
            current={currentPhase}
            phasesDone={phasesDone}
            reading={reading}
            onStep={(i) =>
              i > currentPhase ? setPendingSkip(i) : onPhaseAction(node, displayState, i)
            }
          />

          {pendingSkip !== null && currentPhase >= 0 && (
            <SkipNudge
              nudge={phaseSkipNudge(plan[currentPhase], language)}
              doFirst={t.doFirst(phaseLabel(plan[currentPhase]))}
              skipTo={t.skipTo(phaseLabel(plan[pendingSkip]))}
              onDoFirst={() => runPhase(currentPhase)}
              onSkip={() => runPhase(pendingSkip)}
            />
          )}
        </>
      )}

      {/* The one thing to press. On a phone it stays at the foot of the sheet
          however long the concept's story runs (map.css). */}
      <div className="at-node-cta">
        <Button
          data-testid="action-primary"
          onClick={() =>
            proving
              ? onSkipKnown(node)
              : first
                ? onSelect(first)
                : walkOn
                  ? onSelect(walkOn)
                  : owed()
          }
          style={locked && !first ? LOCKED : undefined}
        >
          {/* A part-read node's primary action is to get back into the reading,
              not to start something new. */}
          {proving
            ? t.proveNow(phaseLabel(proofGate(plan)))
            : reading
              ? t.resumeReading
              : gapCta
                ? t.closeGap(labelOf(gapCta))
                : first
                  ? t.learnThis(labelOf(first))
                  : walkOn
                    ? t.walkOn(labelOf(walkOn))
                    : t.cta[displayState](ctaPhaseLabel)}
        </Button>
      </div>

      {second && (
        <div style={{ textAlign: "center", marginTop: 8 }}>
          <Button
            variant="quiet"
            data-testid={second[0]}
            onClick={second[2]}
            style={{ fontSize: 15.5 }}
          >
            {second[1]}
          </Button>
        </div>
      )}

      {chips(t.openGaps, gapIds)}
      {chips(edgeLabel.back, prereqIds)}
      {chips(edgeLabel.forward, dependentIds)}
    </div>
  );
}
export default memoLatest(NodeDetail);
