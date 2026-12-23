"use client";

// The phase ledger: the record of what a learner has finished on each node,
// and the mastery state derived from it.
//
// This is the inversion, and it is its own module for two reasons. It is the
// one piece of `useSpiral` that is pure bookkeeping rather than a surface, and
// every phase handler calls into it from inside a `useCallback` — so each
// function here has to be stable, and a stable identity is easier to guarantee
// in one small file than among two thousand lines of session logic.
//
// What it replaced: six handlers each writing their own mastery literal —
// `learning` on leaving a reading pass, `shaky` after Connect, `mastered` in
// exactly one place after Crucible. That is why every node on every map ran
// the same six rungs, and why a plan without a Crucible in it could never go
// green.

import { useCallback, useRef } from "react";
import { recordAttempt } from "@/lib/attempts";
import {
  afterClose,
  consumeSignals,
  heldUntil,
  noteSignals,
  NOTE_SLOT,
  openGapIds,
  phasePlan,
  planGates,
  proofGate,
  stateFromPlan,
  type ConceptGraph,
  type ConceptNode,
  type ConsumeChunk,
  type ConsumeProgress,
  type PhaseId,
  type PhaseProgress,
  type PhasesDoneMap,
  type ProgressState,
  type ShakyReason,
  type SpineSignal,
  type StateMap,
} from "@/lib/curriculum";

export function usePhaseLedger(deps: {
  /** Read for the gaps still open under a node, which hold it off mastery.
   *  `attachGap` and `removeGapNode` write it through in the same tick, so a
   *  phase that spawns gaps and closes in one handler sees them. */
  graphRef: React.RefObject<ConceptGraph>;
  phasesDoneRef: React.MutableRefObject<PhasesDoneMap>;
  setPhasesDone: React.Dispatch<React.SetStateAction<PhasesDoneMap>>;
  shakyReasonsRef: React.MutableRefObject<Record<string, ShakyReason>>;
  setShakyReason: (id: string, reason: ShakyReason | null) => void;
  setStates: React.Dispatch<React.SetStateAction<StateMap>>;
  /** Written through as well as set, like `phasesDoneRef`. */
  statesRef: React.MutableRefObject<StateMap>;
  /** Where a spacing hold is written — the held phase's own slot. */
  setPhaseProgress: React.Dispatch<React.SetStateAction<Record<string, PhaseProgress>>>;
  /** Written through as well as set: a hand-off reads a hold in the same tick. */
  phaseProgressRef: React.MutableRefObject<Record<string, PhaseProgress>>;
  /** Read when the reading closes: its checks, and what each one tested. */
  consumeCacheRef: React.RefObject<Record<string, ConsumeChunk[]>>;
  consumeProgressRef: React.RefObject<Record<string, ConsumeProgress>>;
  /** Pull the next phase's material forward while the learner is in this one.
   *  Retain is excluded: its draft is the shared review queue's, warmed by
   *  `useRetainDraft` when Perform opens. */
  warmOne: (kind: Exclude<PhaseId, "retain">, node: ConceptNode) => void;
}) {
  const {
    graphRef,
    phasesDoneRef,
    setPhasesDone,
    shakyReasonsRef,
    setShakyReason,
    setStates,
    statesRef,
    setPhaseProgress,
    phaseProgressRef,
    consumeCacheRef,
    consumeProgressRef,
    warmOne,
  } = deps;
  /** The node under a "prove it" challenge, if any. Session-only on purpose:
   *  a reload drops it, which fails safe — the attempt just credits itself. */
  const challengeRef = useRef<string | null>(null);

  /** Merge `fields` into one phase slot — through the ref as well as the
   *  state, because the hand-off after a phase closes reads it in this tick. */
  const patchSlot = useCallback(
    (id: string, phase: PhaseId, fields: object) => {
      const patch = (p: Record<string, PhaseProgress>) => ({
        ...p,
        [id]: { ...p[id], [phase]: { ...(p[id]?.[phase] as object), ...fields } },
      });
      phaseProgressRef.current = patch(phaseProgressRef.current);
      setPhaseProgress(patch);
    },
    [phaseProgressRef, setPhaseProgress],
  );
  /** End a hold early — a "prove it" challenge is exempt from the night. */
  const release = useCallback(
    (id: string, phase: PhaseId) => {
      if (heldUntil(phaseProgressRef.current[id]?.[phase]))
        patchSlot(id, phase, { opensAt: 0 });
    },
    [phaseProgressRef, patchSlot],
  );

  /** Keep what a phase showed about the spine (`spineStanding`), and hand back
   *  the attempt `detail` that carries it to the log. */
  const evidence = useCallback(
    (id: string, signals: SpineSignal[]): { signals?: SpineSignal[] } => {
      if (!signals.length) return {};
      patchSlot(id, NOTE_SLOT, noteSignals(phaseProgressRef.current[id], signals));
      return { signals };
    },
    [patchSlot, phaseProgressRef],
  );

  const gapsOf = useCallback(
    (id: string) => openGapIds(graphRef.current, id).length,
    [graphRef],
  );

  /**
   * A phase closed. Record it, and let mastery state fall out of the record —
   * which is returned, so a caller deciding "did that make it green?" asks the
   * same function the map does instead of re-deriving it without the gaps.
   *
   * `shaky` is passed when the phase closed on a failed gate, and `null` to
   * clear a reason the phase has now cleared. Left off, the node's existing
   * reason stands — see `reasonAfter` for the one clean close that clears it.
   *
   * Every close lands one row in the attempts log (W0.2), with the phase's own
   * `score` where it has one. A failed gate that closes nothing logs itself,
   * where it fails.
   */
  const completePhase = useCallback(
    (
      node: ConceptNode,
      phase: PhaseId,
      shaky?: ShakyReason | null,
      score?: number,
      /** A clean first try, which earns skips (`CREDITS`, W3.2). */
      clean = false,
      /** What it showed about the spine; the reading's is read off its checks. */
      signals: SpineSignal[] = phase === "consume"
        ? consumeSignals(
            consumeCacheRef.current[node.id],
            consumeProgressRef.current[node.id],
          )
        : [],
    ): ProgressState => {
      const prev = phasesDoneRef.current[node.id] ?? [];
      const challenged = challengeRef.current === node.id;
      if (challenged) challengeRef.current = null; // one attempt, one verdict
      recordAttempt({
        nodeId: node.id,
        phase,
        passed: true,
        score,
        detail: {
          ...(shaky ? { shaky } : null),
          ...(challenged ? { challenged } : null),
          ...(clean ? { clean } : null),
          ...evidence(node.id, signals),
        },
      });
      const held = shakyReasonsRef.current[node.id];
      const { done, reason, state } = afterClose(phasePlan(node), prev, phase, {
        challenged,
        clean,
        shaky,
        held,
        gaps: gapsOf(node.id),
      });
      // Written through the refs as well as the setters: the handlers below run
      // several of these in one tick, and each needs to see the last — as does
      // the Review a pass opens, which drafts the node's cards as it now stands.
      phasesDoneRef.current = { ...phasesDoneRef.current, [node.id]: done };
      setPhasesDone((p) => ({ ...p, [node.id]: done }));
      if (held && !reason) setShakyReason(node.id, null);
      statesRef.current = { ...statesRef.current, [node.id]: state };
      setStates((p) => ({ ...p, [node.id]: state }));
      return state;
    },
    [
      phasesDoneRef,
      setPhasesDone,
      shakyReasonsRef,
      setShakyReason,
      setStates,
      statesRef,
      gapsOf,
      evidence,
      consumeCacheRef,
      consumeProgressRef,
    ],
  );

  /**
   * Re-read a node whose gaps changed with no phase closing — the last one
   * under it was just closed. Only a node that has finished its gates moves:
   * anywhere earlier, the next `completePhase` settles it anyway. Returns the
   * new state, or undefined when nothing was re-read.
   */
  const settle = useCallback(
    (node: ConceptNode): ProgressState | undefined => {
      const plan = phasePlan(node);
      const done = phasesDoneRef.current[node.id] ?? [];
      if (!planGates(plan).every((p) => done.includes(p))) return undefined;
      const shaky = shakyReasonsRef.current[node.id];
      const state = stateFromPlan(plan, done, { shaky, gaps: gapsOf(node.id) });
      setStates((p) => (p[node.id] === state ? p : { ...p, [node.id]: state }));
      return state;
    },
    [phasesDoneRef, shakyReasonsRef, setStates, gapsOf],
  );

  /** Mark work begun on a node that has finished no phase yet — a part-read
   *  reading pass. Without it, two sections in reads as "never started". */
  const markStarted = useCallback(
    (node: ConceptNode) => {
      setStates((p) =>
        p[node.id] === "unknown" || p[node.id] === undefined
          ? {
              ...p,
              [node.id]: stateFromPlan(phasePlan(node), phasesDoneRef.current[node.id], {
                started: true,
              }),
            }
          : p,
      );
    },
    [phasesDoneRef, setStates],
  );

  /**
   * Opening a phase warms the one after it in this node's plan — reading takes
   * minutes, and the questioning pass behind it can be written in that time.
   *
   * The hand-offs used to be four hard-coded pairs, which is why the chain
   * stopped dead at Crucible. Following the plan means it no longer can.
   */
  const warmNext = useCallback(
    (node: ConceptNode, phase: PhaseId) => {
      const plan = phasePlan(node);
      const next = plan[plan.indexOf(phase) + 1];
      // Retain's draft is the shared review queue's, not this node's: it is
      // warmed when Perform opens (`useRetainDraft`).
      if (next && next !== "retain") warmOne(next, node);
    },
    [warmOne],
  );

  /** "I already know this": the next close of this node's proof gate credits
   *  the whole plan (`ledgerAfter`). Any ordinary entry disarms it, and so does
   *  a failed first attempt — only a cold pass is proof. */
  const armChallenge = useCallback(
    (id: string) => {
      challengeRef.current = id;
      // The claim is that it was known before this sitting: the night a
      // studied gate waits does not apply to it (W4.1).
      const node = graphRef.current.nodes.find((n) => n.id === id);
      if (node) release(id, proofGate(phasePlan(node)));
    },
    [graphRef, release],
  );
  const disarmChallenge = useCallback(() => {
    challengeRef.current = null;
  }, []);

  return {
    completePhase,
    evidence,
    settle,
    gapsOf,
    markStarted,
    warmNext,
    armChallenge,
    disarmChallenge,
  };
}
