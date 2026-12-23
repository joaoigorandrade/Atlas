"use client";

// Retain's right rail — how much of today is done, and how the whole deck is
// holding. Set straight on the page: the card is the only object here.

import { FORECAST_COLOR, retainBudget, type RetainContent } from "@/lib/curriculum";
import Meter from "@/components/ui/Meter";
import { color, figures, kicker, type } from "@/lib/theme";
import { useT } from "@/lib/i18n";
import { STRINGS } from "@/components/session/retainCopy";

export default function Sidebar({
  content,
  budget,
}: {
  content: RetainContent;
  budget: ReturnType<typeof retainBudget>;
}) {
  const t = useT(STRINGS);
  return (
    <aside style={{ display: "flex", flexDirection: "column", gap: 34 }}>
      <section>
        <div style={kicker(11.5, "0.1em")}>{t.todaysBudget}</div>
        <div style={{ ...type.body, ...figures, margin: "4px 0 11px" }}>
          {t.dailyTarget(budget.doneCount, budget.total)}
        </div>
        <Meter value={budget.pct / 100} label={t.todaysBudget} />
        <p style={{ ...type.note, color: color.inkFaint, margin: "11px 0 0" }}>
          {t.budgetBody}
        </p>
      </section>

      {!!content.forecast?.length && (
        <section>
          <div style={{ ...kicker(11.5, "0.1em"), marginBottom: 4 }}>
            {t.retentionHealth}
          </div>
          <dl style={{ margin: 0 }}>
            {content.forecast.map((f, i) => (
              <div
                key={f.label}
                style={{
                  display: "flex",
                  alignItems: "baseline",
                  gap: 10,
                  padding: "10px 0",
                  borderTop: i ? `1px solid ${color.hairline}` : "none",
                }}
              >
                <span
                  aria-hidden
                  style={{
                    width: 7,
                    height: 7,
                    transform: "rotate(45deg) translateY(-1px)",
                    background: FORECAST_COLOR[f.tone],
                    flex: "0 0 auto",
                  }}
                />
                <dt style={{ ...type.body, lineHeight: 1.35, flex: 1 }}>
                  {t.forecast[f.tone]}
                </dt>
                <dd style={{ ...type.body, ...figures, lineHeight: 1.35, margin: 0 }}>
                  {f.count}
                </dd>
              </div>
            ))}
          </dl>
          <p style={{ ...type.note, color: color.inkFaint, margin: "6px 0 0" }}>
            {t.scheduleNote}
          </p>
        </section>
      )}
    </aside>
  );
}
