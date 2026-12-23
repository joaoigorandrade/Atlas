// Where one learner stands on each item of a concept's spine: held, missed, or
// not asked yet. Derived, never stored as such — from what each phase already
// leaves behind, with the latest evidence on an item deciding it.
//
// The evidence is of two kinds. Each phase that closes (or fails) notes what it
// asked and how it went, dated, in the node's `phase_progress` (`noted`), so it
// survives the sitting and reaches every device; the same signals go to the
// attempts log, which is what the exam's weighting reads on the server
// (`store/weakSpines.ts`). Cards carry their own dates.

import type { CardTrace, SpineSignal } from "./spine";
import type { ConsumeChunk, ConsumeProgress } from "./consume";
import type { ExplainContent, ExplainSession } from "./explain";
import type { PerformContent, PerformSession } from "./perform";
import type { PhaseProgress } from "./phases";
import { spineIds, type Spine } from "./spine";

export type Standing = "held" | "missed" | "untested";

/** One dated answer to "do they have this item?". */
export interface SpineEvidence {
  id: string;
  /** Epoch milliseconds. */
  at: number;
  held: boolean;
}

// ---- what each phase says --------------------------------------------------

/** The reading: each section's check, for the items the section covers. Only the
 *  first answer is kept, so a miss stays a miss until something later holds. */
export function consumeSignals(
  chunks: readonly ConsumeChunk[] | undefined,
  progress: ConsumeProgress | undefined,
): SpineSignal[] {
  return (chunks ?? []).flatMap((c) => {
    const check = progress?.checks?.[c.id];
    if (!c.covers?.length || !check) return [];
    return [{ phase: "consume" as const, spine: c.covers, passed: check.correct }];
  });
}

/** The reply that defuses the trap: held when it was the first one tried. */
export function explainSignals(
  content: ExplainContent | undefined,
  session: ExplainSession,
): SpineSignal[] {
  if (!content?.spine?.length || (!session.done && !session.tried.length)) return [];
  const passed = session.done && !session.tried.length;
  return [{ phase: "explain", spine: content.spine, passed }];
}

/** The run, step by step. A step left out says nothing about its items: it was
 *  not shown wrong, only not shown. */
export function performSignals(
  content: PerformContent | undefined,
  session: PerformSession | undefined,
): SpineSignal[] {
  if (!session?.reported) return [];
  return (content?.steps ?? []).flatMap((s) => {
    const verdict = session.ran[s.id];
    if (!s.spine?.length || !verdict || verdict === "skipped") return [];
    return [{ phase: "perform" as const, spine: s.spine, passed: verdict === "good" }];
  });
}

/** A card as the evidence reads it — `StoredCard` without the scheduler. */
export interface CardEvidence extends Pick<CardTrace, "spine"> {
  source: string;
  fsrs: { state: number; due: string; last_review?: string };
}

/** ts-fsrs `State`: learning its first steps, and relearning after a lapse. */
const LEARNING = 1;
const RELEARNING = 3;
/** A missed new card is dealt again a minute later; any other grade waits longer. */
const MISS_STEP_MS = 90_000;

/**
 * What a card's schedule says about its items. A card never answered says
 * nothing, but for the one an exam miss wrote: that is the miss itself.
 */
export function cardEvidence(card: CardEvidence): SpineEvidence[] {
  const ids = card.spine ?? [];
  const { state, due, last_review } = card.fsrs;
  if (!ids.length || (!last_review && card.source !== "Exam")) return [];
  const at = Date.parse(last_review ?? due);
  const held =
    !!last_review &&
    state !== RELEARNING &&
    !(state === LEARNING && Date.parse(due) - at <= MISS_STEP_MS);
  return Number.isFinite(at) ? ids.map((id) => ({ id, at, held })) : [];
}

/** Signals as evidence. An item two of them name in one sitting is held only
 *  when both were. */
export function signalEvidence(
  signals: readonly SpineSignal[],
  at: number,
): SpineEvidence[] {
  const held = new Map<string, boolean>();
  for (const s of signals)
    for (const id of s.spine) held.set(id, (held.get(id) ?? true) && s.passed);
  return [...held].map(([id, ok]) => ({ id, at, held: ok }));
}

/** The latest word on each item. A tie goes to the later one in the list. */
export function latestEvidence(
  evidence: readonly SpineEvidence[],
): Map<string, SpineEvidence> {
  const out = new Map<string, SpineEvidence>();
  for (const e of evidence) if (e.at >= (out.get(e.id)?.at ?? -1)) out.set(e.id, e);
  return out;
}

// ---- the note kept on the node ---------------------------------------------

/** Where the note lives: the reading's own slot of `phase_progress`, which is
 *  otherwise unused — the pass itself parks in `consume_progress`. */
export const NOTE_SLOT = "consume" as const;
type Note = Record<string, { at: number; held: boolean }>;

export const noted = (slots: PhaseProgress | undefined): Note =>
  (slots?.[NOTE_SLOT] as { spine?: Note } | undefined)?.spine ?? {};

/** The note with these signals in it — what `patchSlot` merges into the slot. */
export function noteSignals(
  slots: PhaseProgress | undefined,
  signals: readonly SpineSignal[],
  now = Date.now(),
): { spine: Note } {
  const fresh = signalEvidence(signals, now).map(({ id, at, held }) => [
    id,
    { at, held },
  ]);
  return { spine: { ...noted(slots), ...Object.fromEntries(fresh) } };
}

// ---- the standing ----------------------------------------------------------

export interface StandingInput {
  chunks?: readonly ConsumeChunk[];
  progress?: ConsumeProgress;
  performContent?: PerformContent;
  /** This node's `phase_progress`: the note, and a parked Perform run. */
  slots?: PhaseProgress;
  /** This node's cards. */
  cards?: readonly CardEvidence[];
}

export function spineStanding(
  spine: Spine,
  from: StandingInput,
): Record<string, Standing> {
  const run = from.slots?.perform as PerformSession | undefined;
  const latest = latestEvidence([
    // Undated, so anything dated outranks them: a pass still open, or one closed
    // on a client that writes no note.
    ...signalEvidence(consumeSignals(from.chunks, from.progress), 0),
    ...signalEvidence(performSignals(from.performContent, run?.ran ? run : undefined), 1),
    ...Object.entries(noted(from.slots)).map(([id, n]) => ({ id, ...n })),
    ...(from.cards ?? []).flatMap(cardEvidence),
  ]);
  return Object.fromEntries(
    spineIds(spine).map((id) => {
      const e = latest.get(id);
      return [id, !e ? "untested" : e.held ? "held" : "missed"];
    }),
  );
}
