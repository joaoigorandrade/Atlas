"use client";

// A concept's journey, as the drawer tells it: one row per phase of its plan,
// joined by the road between them. Done, next and later are three different
// objects — a filled station with a tick, a tinted row with its number struck
// in green, an open station with its number — so none of it rests on colour.

import {
  minutesLeft,
  phaseLabel,
  type ConceptNode,
  type PhaseId,
} from "@/lib/curriculum";
import {
  alpha,
  color,
  figures,
  font,
  kicker,
  motion,
  small,
  transition,
} from "@/lib/theme";
import { useCelebrate } from "@/lib/motion";
import { useT } from "@/lib/i18n";
import { STRINGS } from "@/components/map/nodeDetailCopy";

const STAMP_MS = motion.duration.deliberate;
const STATION = 26;

export default function PhaseSteps({
  node,
  plan,
  current,
  phasesDone = [],
  reading,
  onStep,
}: {
  node: ConceptNode;
  plan: readonly PhaseId[];
  /** Index of the phase owed next; -1 while the concept is locked. */
  current: number;
  phasesDone?: readonly PhaseId[];
  /** A reading pass that was started and not finished. */
  reading: { read: number; total: number } | null;
  onStep: (index: number) => void;
}) {
  const t = useT(STRINGS);
  // A phase closing is a small win and should read as one. Keyed on the node so
  // clicking through to a different concept doesn't stamp its whole history,
  // and on the phase id as well as the index, so a plan change can't stamp.
  const justClosed = useCelebrate(
    `${node.id}:${plan[current - 1] ?? ""}:${current}`,
    (next, prev) => {
      const [id, , at] = next.split(":");
      const [wasId, , wasAt] = prev.split(":");
      return id === wasId && Number(at) > Number(wasAt);
    },
    { ms: STAMP_MS },
  )
    ? current - 1
    : -1;
  const statusOf = (id: PhaseId, i: number) =>
    current < 0
      ? "later"
      : // Done because the ledger says so, not because it sits left of the
        // current rung (jumping ahead closes phases out of order). Retain keeps
        // the positional test: review closes it, not the ledger.
        phasesDone.includes(id) || i < current
        ? "done"
        : i === current
          ? "next"
          : "later";
  /** What one phase takes: the node's budget with every other phase finished. */
  const minutes = (id: PhaseId) =>
    minutesLeft(
      node,
      plan.filter((p) => p !== id),
    );
  const left = minutesLeft(node, phasesDone);

  return (
    <div className="at-steps" style={{ marginBottom: 20 }}>
      <div
        style={{
          display: "flex",
          alignItems: "baseline",
          justifyContent: "space-between",
          marginBottom: 6,
        }}
      >
        <span style={kicker(11)}>{t.phaseSpiral}</span>
        {left > 0 && current >= 0 && (
          <span style={{ ...figures, fontSize: 13, color: color.inkFaint }}>
            {t.minutesLeft(left)}
          </span>
        )}
      </div>
      {plan.map((id, i) => {
        const status = statusOf(id, i);
        const next = status === "next";
        const done = status === "done";
        const mins = minutes(id);
        return (
          <button
            key={id}
            className="at-press at-step"
            data-status={status}
            data-testid={`action-phase-${i}`}
            // The stable handle: `action-phase-${i}` means a different phase per
            // node once plan lengths vary.
            data-phase={id}
            aria-current={next ? "step" : undefined}
            // Done phases re-open, the next one starts, and later ones can be
            // jumped to (after the nudge). Only a locked node stays inert.
            disabled={current < 0}
            onClick={() => onStep(i)}
          >
            {/* The road to the next station, walked once this one is done. */}
            {i < plan.length - 1 && (
              <span
                aria-hidden
                style={{
                  position: "absolute",
                  left: 8 + STATION / 2 - 1,
                  top: `calc(50% + ${STATION / 2 + 2}px)`,
                  height: `calc(100% - ${STATION + 2}px)`,
                  width: 2,
                  borderRadius: 1,
                  background: done ? color.stateMastered : color.hairlineStrong,
                  transition: transition("background", "slow"),
                }}
              />
            )}
            <span
              aria-hidden
              style={{
                ...figures,
                position: "relative",
                flex: "0 0 auto",
                width: STATION,
                height: STATION,
                borderRadius: "50%",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: 14,
                fontWeight: next ? 600 : 400,
                background: done ? color.stateMastered : next ? color.accent : color.card,
                color: done || next ? color.accentInk : color.inkFaint,
                boxShadow:
                  done || next
                    ? next
                      ? `0 0 0 3px ${alpha(color.accent, 18)}`
                      : "none"
                    : `inset 0 0 0 1px ${color.hairlineStrong}`,
                transition: transition(["background", "color", "box-shadow"], "slow"),
              }}
            >
              {done ? (
                <svg
                  width={12}
                  height={12}
                  viewBox="0 0 12 12"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={1.8}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  style={{
                    animation:
                      i === justClosed
                        ? `stamp ${STAMP_MS}ms ${motion.ease.spring} both`
                        : undefined,
                  }}
                >
                  <path d="M2.2 6.5 L4.9 9.2 L9.8 3.2" />
                </svg>
              ) : (
                i + 1
              )}
            </span>
            <span style={{ flex: 1, minWidth: 0 }}>
              <span
                style={{
                  display: "block",
                  fontFamily: font.serif,
                  fontSize: next ? 17 : 16,
                  lineHeight: 1.25,
                  fontWeight: next ? 600 : 400,
                  color: status === "later" ? color.inkMuted : color.ink,
                }}
              >
                {phaseLabel(id)}
              </span>
              {!done && (
                <span
                  className="at-step-note"
                  style={{
                    display: "block",
                    fontFamily: font.serif,
                    fontSize: 13.5,
                    lineHeight: 1.3,
                    color: next ? color.inkSoft : color.inkFaint,
                  }}
                >
                  {t.purpose[id]}
                </span>
              )}
            </span>
            <span
              style={{
                ...figures,
                flex: "0 0 auto",
                fontSize: small(13),
                color: next ? color.accent : color.inkFaint,
              }}
            >
              {/* How far into the reading, on the reading's own row — the one
                  place "you're part-way through this" belongs. */}
              {i === 0 && reading
                ? t.readingProgress(reading.read, reading.total)
                : done
                  ? t.redo
                  : mins > 0
                    ? t.minutes(mins)
                    : null}
            </span>
          </button>
        );
      })}
    </div>
  );
}
