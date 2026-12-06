"use client";

// The chrome every session surface has worn since Consume: the header with a
// way back and the phase's own kicker, the node's ladder as a stepper under
// it, and the scrolling body.
//
// This is layout, not an engine. Each phase still owns its reducer, its
// generator, its grader, its palette and its screen — what it does not own is
// a fifth copy of a 58-pixel header, which is the kind of duplication that
// makes a design change miss one surface.

import type { CSSProperties, ReactNode } from "react";
import { phaseLabel, type PhaseId } from "@/lib/curriculum";
import Sheet from "@/components/Sheet";
import Masthead from "@/components/ui/Masthead";
import { color, font } from "@/lib/theme";

const BACK = { en: "← Map", "pt-BR": "← Mapa" } as const;
const SESSION = { en: "Session", "pt-BR": "Sessão" } as const;
const STEPS = { en: "Steps for this concept", "pt-BR": "Etapas deste conceito" } as const;

/** A phase's action row, pinned to the foot of the body's scroll: under a tall
 *  work area the screen's main action used to sit below the fold on a phone. */
export const STICKY_FOOT: CSSProperties = {
  position: "sticky",
  bottom: 0,
  zIndex: 2,
  display: "flex",
  padding: "12px 0 calc(12px + env(safe-area-inset-bottom))",
  background: color.paper,
  borderTop: `1px solid ${color.hairline}`,
};

export default function PhaseShell({
  phase,
  kicker,
  accent,
  title,
  plan,
  lang,
  onExit,
  headerRight,
  children,
}: {
  /** Drives `data-testid="phase-<id>"` — the stable handle every spec uses. */
  phase: PhaseId;
  /** The phase's own product name, from its copy table. */
  kicker: string;
  accent: string;
  title: string;
  plan: readonly PhaseId[];
  lang: "en" | "pt-BR";
  onExit: () => void;
  /** Anything the phase wants in the header's right edge — a counter, a dial. */
  headerRight?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Sheet data-testid={`phase-${phase}`} aria-label={`${kicker} — ${title}`}>
      <Masthead
        back={BACK[lang]}
        onBack={onExit}
        backTestId="action-exit"
        kicker={`${SESSION[lang]} · ${kicker}`}
        accent={accent}
        title={title}
      >
        {headerRight}
      </Masthead>

      {/* The ladder as a stepper, at the top where it is read: it used to be a
          faint line of names along the bottom, so "3 of 4 done" never showed. */}
      <ol
        data-testid="phase-stepper"
        aria-label={STEPS[lang]}
        style={{
          display: "flex",
          gap: 6,
          margin: 0,
          padding: "10px clamp(16px, 5vw, 32px)",
          listStyle: "none",
          borderBottom: `1px solid ${color.hairline}`,
          overflowX: "auto",
        }}
      >
        {plan.map((id, i) => {
          const at = plan.indexOf(phase);
          const done = i < at;
          const now = i === at;
          return (
            <li
              key={id}
              aria-current={now ? "step" : undefined}
              style={{
                flex: "1 1 0",
                minWidth: 0,
                display: "flex",
                alignItems: "center",
                gap: 6,
                fontFamily: font.caps,
                fontSize: 13,
                letterSpacing: "0.04em",
                color: now ? color.ink : done ? color.inkMuted : color.inkFaint,
                whiteSpace: "nowrap",
              }}
            >
              <span
                aria-hidden
                style={{
                  flex: "0 0 auto",
                  width: 16,
                  height: 16,
                  borderRadius: "50%",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: 10,
                  color: color.accentInk,
                  background: now ? accent : done ? color.stateMastered : "transparent",
                  border: now || done ? "none" : `1.5px solid ${color.inkFaint}`,
                }}
              >
                {done ? "✓" : ""}
              </span>
              <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>
                {phaseLabel(id)}
              </span>
            </li>
          );
        })}
      </ol>

      <div
        style={{
          flex: 1,
          overflowY: "auto",
          padding: "26px clamp(16px, 5vw, 32px) 40px",
        }}
      >
        <div style={{ maxWidth: 620, margin: "0 auto" }}>{children}</div>
      </div>
    </Sheet>
  );
}
