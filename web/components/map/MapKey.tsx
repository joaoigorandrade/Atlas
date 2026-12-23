"use client";

// The map's legend, folded into the plan rail: the marks this map actually has,
// each with its count and — on hover — what the state means.

import { stateConfidence, stateLabel, type NodeState } from "@/lib/curriculum";
import { color, figures } from "@/lib/theme";
import { useLanguage, useT } from "@/lib/i18n";
import HoverHint from "@/components/HoverHint";
import StateMark from "@/components/map/StateMark";
import { SettlementLegend } from "@/components/map/Relief";

const STRINGS = {
  en: { states: "Map key" },
  "pt-BR": { states: "Legenda do mapa" },
} as const;

const LEGEND_ORDER: NodeState[] = [
  "frontier",
  "learning",
  "shaky",
  "mastered",
  "gap",
  "unknown",
];

export default function MapKey({ count }: { count: (state: NodeState) => number }) {
  const t = useT(STRINGS);
  const { language } = useLanguage();
  return (
    <details className="at-map-key">
      <summary className="at-press at-rail-row">
        <RailIcon d="M2 3.5 L6 2 L10 3.5 L14 2 V12.5 L10 14 L6 12.5 L2 14 Z M6 2 V12.5 M10 3.5 V14" />
        <span className="at-rail-name">{t.states}</span>
        <span aria-hidden className="at-rail-turn">
          ›
        </span>
      </summary>
      <div style={{ padding: "6px 8px 4px" }}>
        {LEGEND_ORDER.filter((state) => count(state) > 0).map((state) => (
          // The legend named the six states without ever saying what any of
          // them means. Hovering one explains the state itself — which is
          // this legend's job, and the reason that copy no longer leads the
          // node rail: there it stood in for the concept.
          <HoverHint
            key={state}
            block
            place="right"
            hint={stateConfidence(state, language)}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 11,
                padding: "5px 0",
                fontSize: 14.5,
                color: color.inkSoft,
                cursor: "default",
              }}
            >
              <StateMark state={state} size={16} share={0.34} />
              <span style={{ flex: 1 }}>{stateLabel(state, language)}</span>
              <span style={{ ...figures, fontSize: 13, color: color.inkFaint }}>
                {count(state)}
              </span>
            </div>
          </HoverHint>
        ))}
        <SettlementLegend lang={language} />
      </div>
    </details>
  );
}

/** A small engraved sign for a row — decoration beside its name. */
export function RailIcon({ d }: { d: string }) {
  return (
    <svg
      width={16}
      height={16}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.1}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      style={{ flex: "0 0 auto", color: color.inkFaint }}
    >
      <path d={d} />
    </svg>
  );
}
