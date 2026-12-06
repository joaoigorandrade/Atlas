"use client";

// The continent screen's pinboard: a torn scrap per map, per uncharted scope,
// and one to add another map — two across on a phone (`ContinentScreen`).

import type { CSSProperties, ReactNode } from "react";
import Button from "@/components/ui/Button";
import { tearOf } from "@/components/ui/tear";
import { clampLines } from "@/components/dashboard/MapCard";
import type { Continents, ContinentView } from "@/components/atlas/useContinents";
import { color, font, kicker, small } from "@/lib/theme";

const PINS = [color.gilt, color.stateFrontier, color.accent];

/** A panel card as a scrap torn from the chart and pinned — the dashboard's
 *  continent card grammar (`ContinentPlate`, `.at-scrap*`), minus its press:
 *  the buttons inside are what you press. */
function Scrap({ i, seed, children }: { i: number; seed: string; children: ReactNode }) {
  const pin = PINS[i % PINS.length];
  const lean = (i % 2 ? 1 : -1) * (0.3 + (seed.length % 7) / 10);
  const delay = 120 + i * 90;
  return (
    <div
      className="at-pinned"
      style={{ "--tilt": `${lean}deg`, height: "100%" } as CSSProperties}
    >
      <div
        className="at-scrap"
        style={
          {
            cursor: "default",
            height: "100%",
            "--tear": tearOf(seed),
            animationDelay: `${delay}ms, ${delay + 700}ms`,
          } as CSSProperties
        }
      >
        <span
          className="at-scrap-pin"
          style={{ background: pin, boxShadow: `0 0 8px ${pin}` }}
        />
        <div
          className="at-scrap-sheet"
          style={{ padding: "24px 14px 12px", display: "flex", flexDirection: "column" }}
        >
          {children}
        </div>
      </div>
    </div>
  );
}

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
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "repeat(auto-fill, minmax(140px, 1fr))",
        gap: "20px 14px",
      }}
    >
      <div style={{ ...kicker(11), gridColumn: "1 / -1" }}>{t.maps}</div>
      {c.members.map((m, i) => (
        <Scrap key={m.id} i={i} seed={m.id}>
          <button
            className="at-press"
            data-testid="action-open-map"
            data-subject={m.subject}
            onClick={() => continents.enterMap(m.subject)}
            title={m.subject}
            style={{
              textAlign: "left",
              background: "none",
              border: "none",
              padding: 0,
              cursor: "pointer",
              color: color.ink,
              fontFamily: font.serif,
              fontSize: 14.5,
              lineHeight: 1.3,
              marginBottom: 10,
              ...clampLines(3),
            }}
          >
            {m.subject}
          </button>
          <div
            style={{
              marginTop: "auto",
              display: "grid",
              gridTemplateColumns: "1fr 32px",
              alignItems: "center",
              gap: 8,
            }}
          >
            <span
              style={{
                height: 4,
                background: color.cardAlt,
                borderRadius: 3,
                overflow: "hidden",
              }}
            >
              <span
                className="at-bar-grow"
                style={{
                  display: "block",
                  width: `${m.masteryPct}%`,
                  height: "100%",
                  background: color.accent,
                  animationDelay: `${900 + i * 110}ms`,
                }}
              />
            </span>
            <span
              style={{
                fontFamily: font.mono,
                fontSize: small(11),
                color: color.inkMuted,
                textAlign: "right",
              }}
            >
              {m.masteryPct}%
            </span>
          </div>
          {m.due > 0 && (
            <div style={{ fontSize: 12, color: color.accent, marginTop: 6 }}>
              {t.due(m.due)}
            </div>
          )}
          <div
            style={{
              borderTop: `1px solid ${color.hairlineStrong}`,
              marginTop: 10,
              paddingTop: 6,
            }}
          >
            <Button
              variant="quiet"
              data-testid="action-leave-continent"
              disabled={busy}
              onClick={() => continents.leave(m.id)}
            >
              {t.leave}
            </Button>
          </div>
        </Scrap>
      ))}

      {c.uncharted.map((s, i) => (
        <Scrap key={s.label} i={c.members.length + i} seed={s.label}>
          <div style={{ ...kicker(10.5), marginBottom: 8 }}>✦ {t.uncharted}</div>
          <div style={{ fontFamily: font.serif, fontSize: 15.5, lineHeight: 1.25 }}>
            {s.label}
          </div>
          <div
            style={{
              fontSize: 12,
              color: color.inkMuted,
              margin: "4px 0 10px",
              ...clampLines(3),
            }}
          >
            {s.note}
          </div>
          <div style={{ marginTop: "auto" }}>
            <Button
              variant="secondary"
              data-testid="action-chart-scope"
              data-scope={s.label}
              onClick={() => continents.chart(c.id, s.label)}
            >
              {t.chart}
            </Button>
          </div>
        </Scrap>
      ))}

      <Scrap i={c.members.length + c.uncharted.length} seed={c.id}>
        <div style={{ ...kicker(10.5), marginBottom: 8 }}>{t.add}</div>
        {loose.length ? (
          <select
            data-testid="action-add-to-continent"
            value=""
            disabled={busy}
            onChange={(e) => e.target.value && continents.join(c.id, e.target.value)}
            style={{
              width: "100%",
              fontFamily: font.serif,
              fontSize: 14,
              padding: "6px 8px",
              background: color.card,
              color: color.ink,
              border: `1px solid ${color.hairlineStrong}`,
              borderRadius: 3,
            }}
          >
            <option value="">{t.addPick}</option>
            {loose.map((m) => (
              <option key={m.id} value={m.id}>
                {m.subject}
              </option>
            ))}
          </select>
        ) : (
          <div style={{ fontSize: 12.5, color: color.inkMuted }}>{t.addNone}</div>
        )}
      </Scrap>
    </div>
  );
}
