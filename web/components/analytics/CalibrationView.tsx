"use client";

import { pressable } from "@/components/ui/Button";
import {
  CALIB_COLOR,
  CALIB_TREND_COLOR,
  STATE_COLOR,
  calibCoach,
  calibRows,
  calibTopicLine,
  calibUnderLine,
  calibVerdictLabel,
  type CalibItem,
} from "@/lib/curriculum";
import {
  asText,
  color,
  elevation,
  figures,
  font,
  kicker,
  radius,
  type,
} from "@/lib/theme";
import { useLanguage, useT } from "@/lib/i18n";
import Sheet from "@/components/Sheet";
import Masthead from "@/components/ui/Masthead";
import Meter from "@/components/ui/Meter";

const STRINGS = {
  en: {
    backToMap: "← Map",
    analyticsCalibration: "Analytics · Calibration",
    headerTagline: "Learning to learn — do you know what you actually know?",
    calibrationCurve: "Calibration curve",
    curveSubtitle: "Predicted confidence vs. what actually happened",
    underconfident: "UNDERCONFIDENT",
    overconfident: "OVERCONFIDENT",
    predictedConfidence: "Predicted confidence →",
    actualPerformance: "Actual performance →",
    legendOverconfident: "Overconfident",
    legendCalibrated: "Calibrated",
    legendUnderconfident: "Underconfident",
    yourTendency: "Your tendency",
    feelingToLearn: "The feeling to learn",
    perNodeBreakdown: "Concept by concept",
    otherDirection: "The other direction",
    noUnderconfident:
      "Nothing underconfident right now — no readings where you deliver more than you expect.",
    captured: "Where the readings come from",
    hookCrucible: "A confidence tap before every problem",
    hookReview: "Confidence tap before flipping each review card",
    hookConsume: "Predictions made during the Consume phase",
    closeTheGap: "Open the concept",
    betterThanFeels: "Better than it feels",
    feelingMatches: "Feeling matches result",
    felt: "Felt",
    real: "Real",
    noReadings: "No readings yet — rate your confidence before a problem or a card.",
  },
  "pt-BR": {
    backToMap: "← Mapa",
    analyticsCalibration: "Análises · Calibração",
    headerTagline: "Aprender a aprender — você sabe o que realmente sabe?",
    calibrationCurve: "Curva de calibração",
    curveSubtitle: "Confiança prevista vs. o que realmente aconteceu",
    underconfident: "SUBESTIMADO",
    overconfident: "SUPERESTIMADO",
    predictedConfidence: "Confiança prevista →",
    actualPerformance: "Desempenho real →",
    legendOverconfident: "Superestimado",
    legendCalibrated: "Calibrado",
    legendUnderconfident: "Subestimado",
    yourTendency: "Sua tendência",
    feelingToLearn: "A sensação a aprender",
    perNodeBreakdown: "Conceito a conceito",
    otherDirection: "A outra direção",
    noUnderconfident:
      "Nada subestimado no momento — nenhuma leitura em que você entrega mais do que espera.",
    captured: "De onde vêm as leituras",
    hookCrucible: "Um toque de confiança antes de cada problema",
    hookReview: "Toque de confiança antes de virar cada cartão de revisão",
    hookConsume: "Previsões feitas durante a fase Consume",
    closeTheGap: "Abrir o conceito",
    betterThanFeels: "Melhor do que parece",
    feelingMatches: "A sensação bate com o resultado",
    felt: "Sentiu",
    real: "Real",
    noReadings:
      "Nenhuma leitura ainda — indique sua confiança antes de um problema ou de um cartão.",
  },
} as const;

// Calibration owns the Shaky amber as its surface accent — overconfidence is
// the thing it exists to catch, and Shaky is that state on the map.
const OVER = STATE_COLOR.shaky;

// The curve's plotting frame, matching the design's SVG geometry exactly.
const X0 = 60;
const YB = 400;
const X1 = 438;
const YT = 26;
const W = X1 - X0;
const H = YB - YT;
const px = (c: number) => X0 + (c / 100) * W;
const py = (a: number) => YB - (a / 100) * H;

/** How the plot's own words are set. */
const figure = { fontFamily: font.serif, fontSize: 13, style: figures } as const;

interface CalibrationViewProps {
  /** Every confidence-vs-performance reading, resolved with verdict + label. */
  items: CalibItem[];
  onExit: () => void;
  /** Tapping an overconfident node opens it on the map to close the real gap. */
  onCloseGap: (nodeId: string) => void;
}

export default function CalibrationView({
  items,
  onExit,
  onCloseGap,
}: CalibrationViewProps) {
  const t = useT(STRINGS);
  return (
    <Sheet data-testid="screen-calibration" aria-label={t.analyticsCalibration}>
      <Masthead
        back={t.backToMap}
        onBack={onExit}
        kicker={t.analyticsCalibration}
        accent={OVER}
      >
        <div style={{ ...type.note, color: color.inkFaint }}>{t.headerTagline}</div>
      </Masthead>

      {/* Body — scrolls; curve on the left, readout on the right */}
      <div style={{ flex: 1, overflowY: "auto" }}>
        <div
          style={{
            maxWidth: 1160,
            margin: "0 auto",
            padding: "34px clamp(16px, 3vw, 32px) 100px",
            display: "grid",
            // Two columns only when both fit (at 768–1000px the readout got ~160px).
            gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 460px), 1fr))",
            gap: 34,
            alignItems: "start",
          }}
        >
          <CurveCard items={items} />
          <Readout items={items} onCloseGap={onCloseGap} />
        </div>
      </div>
    </Sheet>
  );
}

/** The calibration curve: predicted confidence (x) vs. actual performance (y).
 *  Points above the diagonal are underconfident, below are overconfident. */
function CurveCard({ items }: { items: CalibItem[] }) {
  const t = useT(STRINGS);
  const grid = [25, 50, 75].flatMap((v) => [
    { x1: px(v), y1: YT, x2: px(v), y2: YB },
    { x1: X0, y1: py(v), x2: X1, y2: py(v) },
  ]);
  // "Your tendency": a line from the low-confidence cluster to the high one, so
  // a systematic tilt (overconfident as confidence rises) reads at a glance.
  const low = items.filter((d) => d.felt < 65);
  const high = items.filter((d) => d.felt >= 65);
  const avg = (a: CalibItem[], k: "felt" | "real") =>
    a.reduce((s, d) => s + d[k], 0) / a.length;
  const trend =
    low.length && high.length
      ? {
          x1: px(avg(low, "felt")),
          y1: py(avg(low, "real")),
          x2: px(avg(high, "felt")),
          y2: py(avg(high, "real")),
        }
      : null;

  return (
    <div
      style={{
        background: color.card,
        border: `1px solid ${color.hairline}`,
        borderRadius: radius.card,
        padding: "26px 26px 22px",
        boxShadow: elevation.rest,
      }}
    >
      <div style={{ ...kicker(11.5, "0.1em"), marginBottom: 4 }}>
        {t.calibrationCurve}
      </div>
      <div
        style={{
          ...type.heading,
          marginBottom: 16,
        }}
      >
        {t.curveSubtitle}
      </div>

      <svg
        viewBox="0 0 470 440"
        style={{ width: "100%", height: "auto", display: "block" }}
      >
        {/* Overconfident (below diagonal) / underconfident (above) regions */}
        <polygon
          points={`${X0},${YB} ${X1},${YB} ${X1},${YT}`}
          fill="rgba(var(--state-shaky),.07)"
        />
        <polygon
          points={`${X0},${YB} ${X0},${YT} ${X1},${YT}`}
          fill="rgba(var(--state-learning),.07)"
        />
        {grid.map((g, i) => (
          <line
            key={i}
            x1={g.x1}
            y1={g.y1}
            x2={g.x2}
            y2={g.y2}
            stroke={color.inkWash}
            strokeWidth={1}
          />
        ))}
        {/* Perfect-calibration diagonal */}
        <line
          x1={X0}
          y1={YB}
          x2={X1}
          y2={YT}
          stroke="rgba(var(--ink),.4)"
          strokeWidth={1.5}
          strokeDasharray="5 5"
        />
        <text
          x={126}
          y={70}
          fontFamily={font.serif}
          fontSize={12}
          fill={STATE_COLOR.learning}
          fontStyle="italic"
        >
          {t.underconfident}
        </text>
        <text
          x={300}
          y={386}
          fontFamily={font.serif}
          fontSize={12}
          fill={OVER}
          fontStyle="italic"
        >
          {t.overconfident}
        </text>
        {/* Your tendency */}
        {trend && (
          <>
            <line
              x1={trend.x1}
              y1={trend.y1}
              x2={trend.x2}
              y2={trend.y2}
              stroke={CALIB_TREND_COLOR}
              strokeWidth={2.5}
              strokeLinecap="round"
            />
            <circle cx={trend.x1} cy={trend.y1} r={3.5} fill={CALIB_TREND_COLOR} />
            <circle cx={trend.x2} cy={trend.y2} r={3.5} fill={CALIB_TREND_COLOR} />
          </>
        )}
        {/* One dot per node; the big misses carry their label */}
        {items.map((d) => {
          const cx = px(d.felt);
          const cy = py(d.real);
          return (
            <g key={d.id}>
              <circle
                cx={cx}
                cy={cy}
                r={6.5}
                fill={CALIB_COLOR[d.verdict]}
                stroke={color.card}
                strokeWidth={2}
              />
              {Math.abs(d.diff) >= 20 && (
                <text
                  // Past the middle a label reads back from its dot, or it
                  // runs off the plot.
                  x={d.felt > 55 ? cx - 11 : cx + 11}
                  y={cy + 4}
                  textAnchor={d.felt > 55 ? "end" : "start"}
                  fontFamily={font.serif}
                  fontSize={12}
                  fill={color.inkMuted}
                >
                  {d.label}
                </text>
              )}
            </g>
          );
        })}
        {/* Axes */}
        <path
          d={`M${X0} ${YT}V${YB}H${X1}`}
          fill="none"
          stroke="rgba(var(--ink),.28)"
          strokeWidth={1.5}
        />
        <g {...figure} fill={color.inkFaint}>
          <text x={X0} y={418} textAnchor="middle">
            0
          </text>
          <text x={X1} y={418} textAnchor="middle">
            100
          </text>
          <text x={48} y={YB} textAnchor="end">
            0
          </text>
          <text x={48} y={30} textAnchor="end">
            100
          </text>
        </g>
        <g {...figure} fill={color.inkMuted} textAnchor="middle">
          <text x={249} y={432}>
            {t.predictedConfidence}
          </text>
          <text transform="translate(24,213) rotate(-90)">{t.actualPerformance}</text>
        </g>
      </svg>

      {/* Legend */}
      <div
        style={{
          display: "flex",
          gap: 18,
          flexWrap: "wrap",
          marginTop: 6,
          paddingTop: 14,
          borderTop: `1px solid ${color.hairline}`,
          ...type.note,
          color: color.inkMuted,
        }}
      >
        <LegendDot color={OVER} label={t.legendOverconfident} />
        <LegendDot color={STATE_COLOR.mastered} label={t.legendCalibrated} />
        <LegendDot color={STATE_COLOR.learning} label={t.legendUnderconfident} />
        <span style={{ display: "flex", alignItems: "center", gap: 7 }}>
          <span
            style={{
              width: 16,
              height: 0,
              borderTop: `2.5px solid ${CALIB_TREND_COLOR}`,
            }}
          />
          {t.yourTendency}
        </span>
      </div>
    </div>
  );
}

function LegendDot({ color: dot, label }: { color: string; label: string }) {
  return (
    <span style={{ display: "flex", alignItems: "center", gap: 7 }}>
      <span style={{ width: 10, height: 10, borderRadius: "50%", background: dot }} />
      {label}
    </span>
  );
}

/** The right column: the coach line, the per-node breakdown, and the capture/
 *  underconfidence notes. */
function Readout({
  items,
  onCloseGap,
}: {
  items: CalibItem[];
  onCloseGap: (nodeId: string) => void;
}) {
  const t = useT(STRINGS);
  const { language } = useLanguage();
  const rows = calibRows(items);
  const under = calibUnderLine(items, language);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      {/* The feeling to learn — the plain-language coach line */}
      <div
        style={{
          background: color.card,
          border: `1px solid rgba(var(--state-shaky),.28)`,
          borderRadius: radius.card,
          padding: "20px 22px",
        }}
      >
        <div style={{ ...kicker(11.5, "0.1em"), color: OVER, marginBottom: 10 }}>
          {t.feelingToLearn}
        </div>
        <div
          style={{
            ...type.lead,
            color: color.ink,
            marginBottom: 14,
          }}
        >
          {items.length ? calibCoach(items, language) : t.noReadings}
        </div>
        <div style={{ ...type.note, color: color.inkMuted }}>
          {items.length > 0 && calibTopicLine(items, language)}
        </div>
      </div>

      {/* Per-node breakdown */}
      <div>
        <div style={{ ...kicker(11.5, "0.1em"), marginBottom: 12 }}>
          {t.perNodeBreakdown}
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 9 }}>
          {rows.map((r) => (
            <CalibRow key={r.id} item={r} onCloseGap={onCloseGap} />
          ))}
        </div>
      </div>

      {/* The other direction + where it's captured */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))",
          gap: 16,
        }}
      >
        <div
          style={{
            background: color.cardAlt,
            border: `1px solid rgba(var(--state-learning),.22)`,
            borderRadius: radius.card,
            padding: "17px 19px",
          }}
        >
          <div
            style={{
              ...kicker(11, "0.1em"),
              color: STATE_COLOR.learning,
              marginBottom: 8,
            }}
          >
            {t.otherDirection}
          </div>
          <div style={{ ...type.note, color: color.inkSoft }}>
            {under || t.noUnderconfident}
          </div>
        </div>
        <div
          style={{
            background: color.cardAlt,
            border: `1px solid ${color.hairline}`,
            borderRadius: radius.card,
            padding: "17px 19px",
          }}
        >
          <div style={{ ...kicker(11, "0.1em"), marginBottom: 10 }}>{t.captured}</div>
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 7,
              ...type.note,
              color: color.inkMuted,
            }}
          >
            <CaptureHook color={color.phaseCrucible} text={t.hookCrucible} />
            <CaptureHook color={color.accent} text={t.hookReview} />
            <CaptureHook color={STATE_COLOR.frontier} text={t.hookConsume} />
          </div>
        </div>
      </div>
    </div>
  );
}

function CaptureHook({ color: dot, text }: { color: string; text: string }) {
  return (
    <div style={{ display: "flex", gap: 8 }}>
      <span style={{ color: dot }}>•</span>
      {text}
    </div>
  );
}

/** One node's row: its felt vs. real bars, verdict badge, and — when
 *  overconfident — a tap target to its place on the map. */
function CalibRow({
  item,
  onCloseGap,
}: {
  item: CalibItem;
  onCloseGap: (nodeId: string) => void;
}) {
  const t = useT(STRINGS);
  const { language } = useLanguage();
  const over = item.verdict === "over";
  const cta = over
    ? t.closeTheGap
    : item.verdict === "under"
      ? t.betterThanFeels
      : t.feelingMatches;
  return (
    <div
      {...(over ? pressable(() => onCloseGap(item.id)) : null)}
      style={{
        display: "grid",
        gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
        gap: "10px 18px",
        alignItems: "center",
        padding: "13px 16px",
        background: color.card,
        border: `1px solid ${color.hairline}`,
        borderRadius: radius.card,
        cursor: over ? "pointer" : "default",
      }}
    >
      <div>
        <div style={{ fontSize: 16.5, lineHeight: 1.3, marginBottom: 3 }}>
          {item.label}
        </div>
        <span
          style={{
            ...kicker(11, "0.08em", asText(CALIB_COLOR[item.verdict])),
            whiteSpace: "nowrap",
          }}
        >
          {calibVerdictLabel(item.verdict, language)}
        </span>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <Bar label={t.felt} pct={item.felt} fill="rgba(var(--ink),.34)" />
        <Bar label={t.real} pct={item.real} fill={CALIB_COLOR[item.verdict]} />
      </div>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 6,
          ...type.note,
          color: color.inkFaint,
          whiteSpace: "nowrap",
        }}
      >
        {over && (
          <>
            <span style={{ color: color.accent, fontFamily: font.caps }}>{cta}</span>
            <span aria-hidden style={{ color: color.accent }}>
              →
            </span>
          </>
        )}
        {!over && <span>{cta}</span>}
      </div>
    </div>
  );
}

function Bar({ label, pct, fill }: { label: string; pct: number; fill: string }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 9 }}>
      <span
        style={{
          ...type.note,
          fontSize: 14,
          color: color.inkMuted,
          width: 40,
        }}
      >
        {label}
      </span>
      <Meter value={pct / 100} height={5} ink={fill} label={label} style={{ flex: 1 }} />
      <span
        style={{
          ...figures,
          fontSize: 14,
          color: color.inkMuted,
          width: 34,
          textAlign: "right",
        }}
      >
        {pct}%
      </span>
    </div>
  );
}
