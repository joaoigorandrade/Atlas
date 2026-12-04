"use client";

import Link from "next/link";
import type { CSSProperties } from "react";
import { COST_WINDOWS, type CostReport, type CostWindow } from "@/lib/costReport";
import { color, font, kicker } from "@/lib/theme";
import { useLanguage, useT } from "@/lib/i18n";

const STRINGS = {
  en: {
    kicker: "Operations",
    title: "Generation cost",
    lead: "What the model costs per kind of content, and what the shared cache and the warm queue save.",
    window: (d: number) => (d === 1 ? "24 hours" : `${d} days`),
    spend: "Spend",
    saved: "Saved by the cache",
    hitRate: "Cache hit rate",
    calls: "Model calls",
    kind: "Kind",
    requests: "Requests",
    hits: "Hits",
    warm: "of them warm",
    failed: "Failed",
    tokens: "Tokens",
    cost: "Cost",
    perCall: "Per call",
    total: "Total",
    daily: "By day (UTC)",
    unpriced: (n: number) =>
      `${n} model calls came back without a price, so the spend shown is a floor.`,
    noSource:
      "No data source: SUPABASE_SECRET_KEY is not set, or the generation_usage migration has not been applied.",
    empty: "Nothing recorded in this window yet.",
    back: "← Atlas",
  },
  "pt-BR": {
    kicker: "Operações",
    title: "Custo de geração",
    lead: "Quanto o modelo custa por tipo de conteúdo, e quanto o cache compartilhado e o pré-aquecimento economizam.",
    window: (d: number) => (d === 1 ? "24 horas" : `${d} dias`),
    spend: "Gasto",
    saved: "Economizado pelo cache",
    hitRate: "Taxa de acerto do cache",
    calls: "Chamadas ao modelo",
    kind: "Tipo",
    requests: "Pedidos",
    hits: "Acertos",
    warm: "deles pré-aquecidos",
    failed: "Falhas",
    tokens: "Tokens",
    cost: "Custo",
    perCall: "Por chamada",
    total: "Total",
    daily: "Por dia (UTC)",
    unpriced: (n: number) =>
      `${n} chamadas ao modelo voltaram sem preço, então o gasto mostrado é um piso.`,
    noSource:
      "Sem fonte de dados: SUPABASE_SECRET_KEY não está definida, ou a migração generation_usage não foi aplicada.",
    empty: "Nada registrado neste período ainda.",
    back: "← Atlas",
  },
};

export default function CostReportView({
  days,
  report,
}: {
  days: CostWindow;
  report: CostReport | null;
}) {
  const t = useT(STRINGS);
  const { language } = useLanguage();
  const locale = language === "pt-BR" ? "pt-BR" : "en-US";
  const usd = (v: number) =>
    v.toLocaleString(locale, {
      style: "currency",
      currency: "USD",
      maximumFractionDigits: v !== 0 && Math.abs(v) < 1 ? 4 : 2,
    });
  const int = (v: number) => v.toLocaleString(locale);
  const pct = (v: number | null) =>
    v === null
      ? "—"
      : v.toLocaleString(locale, { style: "percent", maximumFractionDigits: 0 });

  const cell: CSSProperties = {
    padding: "9px 12px",
    borderBottom: `1px solid ${color.hairline}`,
    textAlign: "right",
    fontFamily: font.sans,
    fontSize: 13,
    fontVariantNumeric: "tabular-nums",
    whiteSpace: "nowrap",
  };
  const head: CSSProperties = { ...cell, ...kicker(10), textAlign: "right" };
  const maxDaily = Math.max(0, ...(report?.daily ?? []).map((d) => d.cost));

  return (
    <main
      className="at-paper"
      style={{ minHeight: "100vh", background: color.paper, color: color.ink }}
    >
      <div style={{ maxWidth: 1040, margin: "0 auto", padding: "40px 16px 80px" }}>
        <Link href="/" style={{ fontSize: 13, color: color.inkMuted }}>
          {t.back}
        </Link>
        <div style={{ ...kicker(11), color: color.accent, margin: "24px 0 8px" }}>
          {t.kicker}
        </div>
        <h1
          style={{
            fontFamily: font.display,
            fontWeight: 400,
            fontSize: 34,
            margin: "0 0 8px",
          }}
        >
          {t.title}
        </h1>
        <p style={{ color: color.inkMuted, margin: "0 0 22px", maxWidth: 640 }}>
          {t.lead}
        </p>

        <nav style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 28 }}>
          {COST_WINDOWS.map((d) => (
            <Link
              key={d}
              href={`?days=${d}`}
              aria-current={d === days ? "page" : undefined}
              style={{
                padding: "5px 12px",
                borderRadius: 3,
                fontSize: 13,
                border: `1px solid ${d === days ? color.accent : color.hairlineStrong}`,
                color: d === days ? color.accent : color.inkMuted,
                textDecoration: "none",
              }}
            >
              {t.window(d)}
            </Link>
          ))}
        </nav>

        {!report ? (
          <p style={{ color: color.inkMuted }}>{t.noSource}</p>
        ) : report.kinds.length === 0 ? (
          <p style={{ color: color.inkMuted }}>{t.empty}</p>
        ) : (
          <>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
                gap: 12,
                marginBottom: 32,
              }}
            >
              {[
                [t.spend, usd(report.total.cost)],
                [t.saved, usd(report.total.saved)],
                [t.hitRate, pct(report.total.hitRate)],
                [t.calls, int(report.total.modelCalls)],
              ].map(([label, value]) => (
                <div
                  key={label}
                  style={{
                    padding: "14px 16px",
                    background: color.card,
                    border: `1px solid ${color.hairline}`,
                    borderRadius: 3,
                  }}
                >
                  <div style={{ ...kicker(10), marginBottom: 6 }}>{label}</div>
                  <div
                    style={{
                      fontFamily: font.display,
                      fontSize: 28,
                      fontVariantNumeric: "tabular-nums",
                    }}
                  >
                    {value}
                  </div>
                </div>
              ))}
            </div>

            {report.total.unpriced > 0 && (
              <p style={{ fontSize: 13, color: color.inkMuted, margin: "0 0 16px" }}>
                {t.unpriced(report.total.unpriced)}
              </p>
            )}

            <div style={{ overflowX: "auto", marginBottom: 36 }}>
              <table style={{ borderCollapse: "collapse", width: "100%" }}>
                <thead>
                  <tr>
                    <th style={{ ...head, textAlign: "left" }}>{t.kind}</th>
                    <th style={head}>{t.requests}</th>
                    <th style={head}>{t.hits}</th>
                    <th style={head}>{t.hitRate}</th>
                    <th style={head}>{t.calls}</th>
                    <th style={head}>{t.failed}</th>
                    <th style={head}>{t.tokens}</th>
                    <th style={head}>{t.cost}</th>
                    <th style={head}>{t.perCall}</th>
                    <th style={head}>{t.saved}</th>
                  </tr>
                </thead>
                <tbody>
                  {[...report.kinds, { kind: t.total, ...report.total }].map((k, i) => {
                    const isTotal = i === report.kinds.length;
                    const row: CSSProperties = isTotal
                      ? { ...cell, fontWeight: 600, borderBottom: "none" }
                      : cell;
                    return (
                      <tr key={k.kind}>
                        <td style={{ ...row, textAlign: "left", fontFamily: font.mono }}>
                          {k.kind}
                        </td>
                        <td style={row}>{int(k.requests)}</td>
                        <td style={row} title={`${int(k.warmHits)} ${t.warm}`}>
                          {int(k.hits)}
                        </td>
                        <td style={row}>{pct(k.hitRate)}</td>
                        <td style={row}>{int(k.modelCalls)}</td>
                        <td
                          style={{
                            ...row,
                            color: k.failures ? color.dangerInk : row.color,
                          }}
                        >
                          {int(k.failures)}
                        </td>
                        <td style={row}>{int(k.tokens)}</td>
                        <td style={row}>{usd(k.cost)}</td>
                        <td style={row}>
                          {k.costPerCall === null ? "—" : usd(k.costPerCall)}
                        </td>
                        <td style={row}>{usd(k.saved)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {report.daily.length > 0 && (
              <>
                <div style={{ ...kicker(10), marginBottom: 12 }}>{t.daily}</div>
                <div style={{ display: "grid", gap: 6 }}>
                  {report.daily.map((d) => (
                    <div
                      key={d.day}
                      style={{
                        display: "grid",
                        gridTemplateColumns: "96px 1fr 90px",
                        gap: 12,
                        alignItems: "center",
                        fontSize: 12.5,
                        fontVariantNumeric: "tabular-nums",
                      }}
                    >
                      <span style={{ fontFamily: font.mono, color: color.inkMuted }}>
                        {d.day}
                      </span>
                      <span
                        style={{
                          height: 8,
                          borderRadius: 2,
                          background: color.accent,
                          width: maxDaily > 0 ? `${(d.cost / maxDaily) * 100}%` : 0,
                          minWidth: d.cost > 0 ? 2 : 0,
                        }}
                      />
                      <span style={{ textAlign: "right" }}>{usd(d.cost)}</span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </>
        )}
      </div>
    </main>
  );
}
