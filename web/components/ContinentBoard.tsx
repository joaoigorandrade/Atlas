"use client";

// The continent screen's legend: a row per map, a row per scope not charted
// yet, and the way to bring another map in (`ContinentScreen`).

import type { ReactNode } from "react";
import Button from "@/components/ui/Button";
import Meter from "@/components/ui/Meter";
import Select from "@/components/settings/Select";
import { clampLines } from "@/components/dashboard/MapCard";
import type { Continents, ContinentView } from "@/components/atlas/useContinents";
import { color, figures, kicker, type } from "@/lib/theme";

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <div style={{ ...kicker(11.5, "0.1em", color.inkMuted), marginBottom: 6 }}>
        {title}
      </div>
      <div style={{ borderTop: `1px solid ${color.hairlineStrong}` }}>{children}</div>
    </section>
  );
}

const row = {
  padding: "13px 0 11px",
  borderBottom: `1px solid ${color.hairline}`,
} as const;

export default function ContinentBoard({
  c,
  continents,
  t,
}: {
  c: ContinentView;
  continents: Continents;
  t: {
    maps: string;
    due: (n: number) => string;
    leave: string;
    uncharted: string;
    chart: string;
    add: string;
    addPick: string;
    addNone: string;
  };
}) {
  const { loose, busy } = continents;
  return (
    <>
      <Group title={t.maps}>
        {c.members.map((m) => (
          <div key={m.id} style={row}>
            <button
              className="at-press"
              data-testid="action-open-map"
              data-subject={m.subject}
              onClick={() => continents.enterMap(m.subject)}
              title={m.subject}
              style={{
                width: "100%",
                textAlign: "left",
                fontSizeAdjust: "inherit",
                background: "none",
                border: "none",
                padding: 0,
                cursor: "pointer",
                color: color.ink,
                fontSize: 17,
                lineHeight: 1.3,
                ...clampLines(3),
              }}
            >
              {m.subject}
            </button>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 12,
                margin: "8px 0 2px",
              }}
            >
              <Meter
                value={m.masteryPct / 100}
                height={4}
                label={m.subject}
                style={{ flex: 1 }}
              />
              <span
                aria-hidden
                style={{ ...figures, fontSize: 14, color: color.inkMuted }}
              >
                {m.masteryPct}%
              </span>
            </div>
            <div
              style={{
                display: "flex",
                alignItems: "baseline",
                justifyContent: "space-between",
              }}
            >
              <span style={{ ...type.note, color: color.accent }}>
                {m.due > 0 && t.due(m.due)}
              </span>
              <Button
                variant="quiet"
                data-testid="action-leave-continent"
                disabled={busy}
                onClick={() => continents.leave(m.id)}
                style={{ fontSize: 14.5, padding: "3px 0" }}
              >
                {t.leave}
              </Button>
            </div>
          </div>
        ))}
      </Group>

      {c.uncharted.length > 0 && (
        <Group title={t.uncharted}>
          {c.uncharted.map((s) => (
            <div
              key={s.label}
              style={{ ...row, display: "flex", alignItems: "center", gap: 14 }}
            >
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 17, lineHeight: 1.3, color: color.inkSoft }}>
                  {s.label}
                </div>
                <div style={{ ...type.note, color: color.inkMuted, ...clampLines(3) }}>
                  {s.note}
                </div>
              </div>
              <Button
                variant="secondary"
                full={false}
                data-testid="action-chart-scope"
                data-scope={s.label}
                onClick={() => continents.chart(c.id, s.label)}
                style={{ padding: "8px 14px", fontSize: 14, whiteSpace: "nowrap" }}
              >
                {t.chart}
              </Button>
            </div>
          ))}
        </Group>
      )}

      <section>
        <div style={{ ...kicker(11.5, "0.1em", color.inkMuted), marginBottom: 8 }}>
          {t.add}
        </div>
        {loose.length ? (
          <Select
            data-testid="action-add-to-continent"
            aria-label={t.add}
            value=""
            disabled={busy}
            onChange={(e) => e.target.value && continents.join(c.id, e.target.value)}
            style={{ width: "100%" }}
          >
            <option value="">{t.addPick}</option>
            {loose.map((m) => (
              <option key={m.id} value={m.id}>
                {m.subject}
              </option>
            ))}
          </Select>
        ) : (
          <div style={{ ...type.note, color: color.inkMuted }}>{t.addNone}</div>
        )}
      </section>
    </>
  );
}
