// The ledger after a phase closes: which gates a node now holds, including
// the ones a challenge or a clean first try earns without being run.

import { reasonAfter, stateFromPlan } from "./calibration";
import { planGates, proofGate, type PhaseId } from "./phases";
import type { ShakyReason } from "./types";

/**
 * The ledger after `phase` closes on a node.
 *
 * Normally that phase is appended. Under a "prove it" challenge — the learner
 * said they already know this and was sent straight to the plan's `proofGate`
 * — passing that gate credits every gate before it, in plan order after what was
 * already done. Passing the hardest test cold is the proof the skipped rungs
 * exist to build; failing it spawns the gap as any attempt does and credits
 * nothing. Retain never enters the ledger — review history closes it.
 */
export function ledgerAfter(
  plan: readonly PhaseId[],
  prev: readonly PhaseId[],
  phase: PhaseId,
  challenged: boolean,
  /** A clean first try — no gap, no re-run (W3.2). */
  clean = false,
): PhaseId[] {
  const gates = planGates(plan);
  if (challenged && phase === proofGate(plan))
    return [...prev, ...gates.filter((p) => !prev.includes(p))];
  const next = prev.includes(phase) ? [...prev] : [...prev, phase];
  if (!clean) return next;
  // Earned skips: a harder phase passed clean on the first try is the proof an
  // easier unfinished gate before it exists to build.
  const before = gates.slice(0, gates.indexOf(phase));
  const earned = (CREDITS[phase] ?? []).filter(
    (p) => before.includes(p) && !next.includes(p),
  );
  return [...next, ...earned];
}

/**
 * Which easier gates a clean first-try pass credits (W3.2): teaching the
 * concept back with no gap is the reasoning Socratic draws out; running the
 * procedure right first time is the walk Trace rehearses. A cold Crucible is
 * the challenge above and credits everything.
 */
export const CREDITS: Partial<Record<PhaseId, readonly PhaseId[]>> = {};

/**
 * A node once `phase` closes: its ledger, its Shaky reason and its state. What
 * `completePhase` writes, and what Perform's open asks for ahead of the pass —
 * one derivation, so the card draft warmed then and the Review the pass opens
 * address the same cache row.
 */
export function afterClose(
  plan: readonly PhaseId[],
  prev: readonly PhaseId[],
  phase: PhaseId,
  o: {
    challenged?: boolean;
    clean?: boolean;
    /** How the phase closed — see `reasonAfter`. */
    shaky?: ShakyReason | null;
    /** The reason the node already carries. */
    held?: ShakyReason;
    gaps?: number;
  } = {},
) {
  const done = ledgerAfter(plan, prev, phase, !!o.challenged, o.clean);
  const reason = reasonAfter(plan, done, phase, o.shaky, o.held);
  return {
    done,
    reason,
    state: stateFromPlan(plan, done, { shaky: reason, gaps: o.gaps }),
  };
}
