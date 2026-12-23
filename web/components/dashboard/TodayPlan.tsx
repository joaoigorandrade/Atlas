"use client";

// Today, across every map (W4.6): what each map asks of today — the cards due,
// then the next open rung — ranked by what is due and how close its date is,
// and cut at the learner's daily minutes. Each row opens its map.

import { phaseLabel } from "@/lib/curriculum";
import type { DayItem } from "@/lib/dailyPlan";
import { useT } from "@/lib/i18n";
import { color, figures, font, type } from "@/lib/theme";
import { SectionHead } from "@/components/dashboard/SectionHead";
import { pressable } from "@/components/ui/Button";

const STRINGS = {
  en: {
    title: "Today, across your maps",
    cards: (n: number) => (n === 1 ? "1 card due" : `${n} cards due`),
    then: (phase: string, label: string) => `${phase} on ${label}`,
    daysTo: (n: number) => (n === 1 ? "1 day to your date" : `${n} days to your date`),
    minutes: (n: number) => `~${n} min`,
  },
  "pt-BR": {
    title: "Hoje, em todos os seus mapas",
    cards: (n: number) => (n === 1 ? "1 cartão vencido" : `${n} cartões vencidos`),
    then: (phase: string, label: string) => `${phase} em ${label}`,
    daysTo: (n: number) => (n === 1 ? "1 dia até sua data" : `${n} dias até sua data`),
    minutes: (n: number) => `~${n} min`,
  },
} as const;

export function TodayPlan({
  items,
  onOpen,
  compact = false,
}: {
  items: readonly DayItem[];
  onOpen: (subject: string) => void;
  /** The phone folio: each map's name held to one line. */
  compact?: boolean;
}) {
  const t = useT(STRINGS);
  return (
    <div data-testid="today-plan" style={{ marginBottom: compact ? 0 : 44 }}>
      <SectionHead title={t.title} />
      <div style={{ borderTop: `1px solid ${color.hairlineStrong}` }}>
        {items.map((i) => (
          <div
            key={i.subject}
            className="at-row"
            {...pressable(() => onOpen(i.subject))}
            style={{
              display: "flex",
              flexWrap: "wrap",
              alignItems: "baseline",
              columnGap: 16,
              rowGap: 2,
              padding: compact ? "10px 4px" : "13px 8px",
              borderBottom: `1px solid ${color.hairline}`,
              cursor: "pointer",
            }}
          >
            <span
              style={{
                fontFamily: font.serif,
                fontSize: 17.5,
                minWidth: 0,
                ...(compact
                  ? {
                      flex: "1 1 100%",
                      whiteSpace: "nowrap",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                    }
                  : { flex: "0 1 auto", overflowWrap: "anywhere" }),
              }}
            >
              {i.subject}
            </span>
            <span
              style={{
                ...type.note,
                color: color.inkMuted,
                flex: "1 1 12rem",
                minWidth: 0,
              }}
            >
              {[
                i.due > 0 ? t.cards(i.due) : null,
                i.next ? t.then(phaseLabel(i.next.phase), i.next.label) : null,
                i.daysLeft !== null ? t.daysTo(i.daysLeft) : null,
              ]
                .filter(Boolean)
                .join(" · ")}
            </span>
            <span style={{ ...figures, fontSize: 14.5, color: color.inkFaint }}>
              {t.minutes(i.minutes)}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
