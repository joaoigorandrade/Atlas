"use client";

// The chrome every session surface has worn since Consume: the header with a
// way back, the phase's own kicker and the ladder, and the scrolling body.
//
// This is layout, not an engine. Each phase still owns its reducer, its
// generator, its grader, its palette and its screen — what it does not own is
// a fifth copy of a 58-pixel header, which is the kind of duplication that
// makes a design change miss one surface.

import type { ReactNode } from "react";
import type { PhaseId } from "@/lib/curriculum";
import Sheet from "@/components/Sheet";
import Masthead from "@/components/ui/Masthead";
import PhaseTrack from "@/components/session/parts/PhaseTrack";
import { asText, color, kicker as caps, measure, type } from "@/lib/theme";

const BACK = { en: "← Map", "pt-BR": "← Mapa" } as const;
const SESSION = { en: "Session", "pt-BR": "Sessão" } as const;

export default function PhaseShell({
  phase,
  kicker,
  accent,
  title,
  lead,
  plan,
  lang,
  onExit,
  wide = false,
  children,
}: {
  /** Drives `data-testid="phase-<id>"` — the stable handle every spec uses. */
  phase: PhaseId;
  /** The phase's own product name, from its copy table. */
  kicker: string;
  accent: string;
  title: string;
  /** What this phase asks, in one sentence — the page's headline. */
  lead: string;
  plan: readonly PhaseId[];
  lang: "en" | "pt-BR";
  onExit: () => void;
  /** Two panes side by side on a desk-sized screen, instead of one column. */
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <Sheet data-testid={`phase-${phase}`} aria-label={`${kicker} — ${title}`}>
      <Masthead
        back={BACK[lang]}
        onBack={onExit}
        backTestId="action-exit"
        kicker={`${SESSION[lang]} · ${kicker}`}
        accent={asText(accent)}
        title={title}
      >
        <PhaseTrack phase={phase} plan={plan} accent={accent} lang={lang} />
      </Masthead>

      <div className="ses-under-track ses-scroll">
        <div className="ses-page" style={{ maxWidth: wide ? 1120 : measure }}>
          {/* The bar has no room for the concept's name on a phone. */}
          <div
            className="ses-phone-only"
            style={{ ...caps(12, "0.1em"), marginBottom: 6 }}
          >
            {title}
          </div>
          <h1
            style={{
              ...type.title,
              fontWeight: 400,
              textWrap: "balance",
              margin: "0 0 clamp(22px, 3.4vw, 34px)",
              maxWidth: measure,
              color: color.ink,
            }}
          >
            {lead}
          </h1>
          {children}
        </div>
      </div>
    </Sheet>
  );
}
