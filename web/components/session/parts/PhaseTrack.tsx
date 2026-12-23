"use client";

import { phaseLabel, type PhaseId } from "@/lib/curriculum";
import { asText, color } from "@/lib/theme";

const STEPS = { en: "Steps for this concept", "pt-BR": "Etapas deste conceito" } as const;

/**
 * Where this session stands on the concept's ladder — the one phase indicator
 * every surface on it wears. A child of the `Masthead`: beside the title on a
 * wide screen, and a strip hung under the bar below 1024px (`.ses-track` in
 * session.css), which is why `.ses-under-track` pads what follows it.
 */
export default function PhaseTrack({
  phase,
  plan,
  accent = color.accent,
  done,
  lang,
}: {
  /** The phase on screen; absent on a page between two of them. */
  phase?: PhaseId;
  plan: readonly PhaseId[];
  /** The phase's own ink — on its mark, never on its name. */
  accent?: string;
  /** Phases already closed. Without it, every one before `phase` is. */
  done?: readonly PhaseId[];
  lang: "en" | "pt-BR";
}) {
  const at = phase ? plan.indexOf(phase) : -1;
  return (
    <ol className="ses-track" data-testid="phase-stepper" aria-label={STEPS[lang]}>
      {plan.map((id, i) => {
        const now = i === at;
        const closed = !now && (i < at || !!done?.includes(id));
        return (
          <li
            key={id}
            aria-current={now ? "step" : undefined}
            style={{
              color: now ? color.ink : closed ? color.inkMuted : color.inkFaint,
            }}
          >
            <svg width={11} height={11} viewBox="-6 -6 12 12" aria-hidden>
              {closed ? (
                <path
                  d="M-4 0.4L-1.2 3.2L4.4 -3"
                  fill="none"
                  stroke={asText(color.stateMastered)}
                  strokeWidth={1.7}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              ) : (
                <path
                  d="M0 -4.6L4.6 0L0 4.6L-4.6 0Z"
                  fill={now ? accent : "none"}
                  stroke={now ? accent : color.inkGhost}
                  strokeWidth={1}
                />
              )}
            </svg>
            <span>{phaseLabel(id)}</span>
          </li>
        );
      })}
    </ol>
  );
}
