"use client";

import TopicAxesLine from "@/components/map/TopicAxesLine";
import { memoLatest } from "@/components/ui/memoLatest";
import {
  STATE_COLOR,
  goalOrderCaption,
  minutesLeft,
  type GoalKind,
  type NodeState,
  type PlanEntry,
} from "@/lib/curriculum";
import {
  asText,
  color,
  elevation,
  figures,
  font,
  kicker,
  layout,
  small,
  type,
} from "@/lib/theme";
import { useLanguage, useT } from "@/lib/i18n";
import { useCountUp } from "@/lib/motion";
import HoverHint from "@/components/HoverHint";
import Meter from "@/components/ui/Meter";
import { cartoucheStyle, plateStyle } from "@/components/ui/Plate";
import StateMark from "@/components/map/StateMark";
import MapKey, { RailIcon } from "@/components/map/MapKey";

const STRINGS = {
  en: {
    nextUp: "Next up",
    mastered: (n: number, of: number) => `${n} of ${of} mastered`,
    underWay: (n: number) => `${n} in progress`,
    ready: (n: number) => `${n} ready`,
    ahead: (n: number) => `${n} locked`,
    opens: (n: number) => `Opens ${n}`,
    jumpToFrontier: "Jump to frontier",
    calibration: "Confidence check",
    over: (n: number) => `${n} over`,
    stopReplay: "Stop replay",
    momentumReplay: "Momentum replay",
    placementDiagnostic: "Placement diagnostic",
    week: (n: number) => `Week ${n} of 3`,
    watchLightUp: " — watch it light up",
    nextUpHint: (label: string, unlocks: number) =>
      `${label} — on your frontier. Starting it opens ${unlocks} ${
        unlocks === 1 ? "concept" : "concepts"
      } downstream.`,
    underWayHint: (label: string) =>
      `${label} — you already started it. Finish it first.`,
    nextUpHintLeaf: (label: string) =>
      `${label} — on your frontier. Nothing is waiting on it; it stands on its own.`,
  },
  "pt-BR": {
    nextUp: "A seguir",
    mastered: (n: number, of: number) => `${n} de ${of} dominados`,
    underWay: (n: number) => `${n} em andamento`,
    ready: (n: number) => (n === 1 ? "1 pronto" : `${n} prontos`),
    ahead: (n: number) => (n === 1 ? "1 bloqueado" : `${n} bloqueados`),
    opens: (n: number) => `Abre ${n}`,
    jumpToFrontier: "Ir para a fronteira",
    calibration: "Checagem de confiança",
    over: (n: number) => `${n} acima`,
    stopReplay: "Parar replay",
    momentumReplay: "Replay do progresso",
    placementDiagnostic: "Diagnóstico de nivelamento",
    week: (n: number) => `Semana ${n} de 3`,
    watchLightUp: " — veja o mapa se acender",
    nextUpHint: (label: string, unlocks: number) =>
      `${label} — na sua fronteira. Começar abre ${unlocks} ${
        unlocks === 1 ? "conceito" : "conceitos"
      } adiante.`,
    underWayHint: (label: string) => `${label} — você já começou. Termine este primeiro.`,
    nextUpHintLeaf: (label: string) =>
      `${label} — na sua fronteira. Nada depende dele; ele se sustenta sozinho.`,
  },
} as const;

interface LeftRailProps {
  subject: string;
  goal: GoalKind;
  /** Goal-ordered frontier: the plan's next moves. */
  nextUp: PlanEntry[];
  masteryPct: number;
  /** How many nodes read overconfident — the Calibration alert count. */
  calibOver: number;
  momentumPlaying: boolean;
  momentumWeek: number;
  onJumpFrontier: () => void;
  onCalibration: () => void;
  onToggleMomentum: () => void;
  onPickNode: (id: string) => void;
  /** Display state per node — the progress line and the legend count it. */
  display: Record<string, NodeState>;
}

export default memoLatest(LeftRail);

function LeftRail({
  subject,
  goal,
  nextUp,
  masteryPct,
  calibOver,
  momentumPlaying,
  momentumWeek,
  onJumpFrontier,
  onCalibration,
  onToggleMomentum,
  onPickNode,
  display,
}: LeftRailProps) {
  const t = useT(STRINGS);
  const { language } = useLanguage();
  // The bar was already easing its width while the number beside it jumped.
  // One value drives both now — and it snaps on the first read, so a restored
  // run doesn't count up from zero every time the map opens.
  const shownPct = useCountUp(masteryPct);
  const states = Object.values(display);
  const count = (s: NodeState) => states.filter((d) => d === s).length;
  const working = count("learning") + count("shaky") + count("gap");
  // Why the meter is where it is, in words: only mastered ground fills it, and a
  // concept that is merely ready to start used to colour a quarter of the bar.
  const standing = [
    working > 0 && t.underWay(working),
    count("frontier") > 0 && t.ready(count("frontier")),
    count("unknown") > 0 && t.ahead(count("unknown")),
  ].filter(Boolean);
  const [lead, ...rest] = nextUp;
  const stateOf = ({ node }: PlanEntry) => display[node.id] ?? "frontier";
  const hintFor = ({ node, unlocks }: PlanEntry) =>
    stateOf({ node, unlocks }) !== "frontier"
      ? t.underWayHint(node.label)
      : unlocks > 0
        ? t.nextUpHint(node.label, unlocks)
        : t.nextUpHintLeaf(node.label);

  return (
    <div
      className="at-plan-rail at-stagger"
      style={{
        position: "absolute",
        top: layout.topBar,
        bottom: 0,
        left: 0,
        width: layout.leftRail,
        background: `url(/paper-grain.png) 0 0 / 256px, ${color.card}`,
        borderRight: `1px solid ${color.hairlineStrong}`,
        boxShadow: elevation.rest,
        padding: "24px 20px",
        zIndex: 15,
        display: "flex",
        flexDirection: "column",
        gap: 24,
        overflowY: "auto",
      }}
    >
      {/* The map's title block — the one ornamental frame on this screen. */}
      <div
        style={{
          ...cartoucheStyle,
          padding: "15px 14px 16px",
          textAlign: "center",
          background: color.paper,
        }}
      >
        <div
          style={{
            fontFamily: font.display,
            fontSize: subject.length > 34 ? 20 : 24,
            lineHeight: 1.16,
            textWrap: "balance",
          }}
        >
          {subject}
        </div>
        <TopicAxesLine />
      </div>

      <div>
        <div
          style={{
            ...figures,
            display: "flex",
            justifyContent: "space-between",
            alignItems: "baseline",
            marginBottom: 8,
          }}
        >
          <span style={{ fontSize: 15.5, color: color.ink }}>
            {t.mastered(count("mastered"), states.length)}
          </span>
          {/* Travels with the meter beside it rather than snapping ahead of it. */}
          <span style={{ fontSize: 14.5, color: color.inkMuted }}>
            {Math.round(shownPct)}%
          </span>
        </div>
        <Meter
          value={masteryPct / 100}
          ink={color.stateMastered}
          label={t.mastered(count("mastered"), states.length)}
        />
        {standing.length > 0 && (
          <div
            style={{ ...type.note, fontSize: 13.5, color: color.inkFaint, marginTop: 7 }}
          >
            {standing.join(" · ")}
          </div>
        )}
      </div>

      {lead && (
        <div>
          <div style={{ ...kicker(11), marginBottom: 8 }}>{t.nextUp}</div>
          <HoverHint block place="right" hint={hintFor(lead)}>
            <button
              className="at-press at-next-up"
              onClick={() => onPickNode(lead.node.id)}
              style={{ ...plateStyle, boxShadow: elevation.raised }}
            >
              <StateMark
                state={stateOf(lead)}
                size={18}
                importance={lead.node.importance}
              />
              <span style={{ flex: 1, minWidth: 0 }}>
                <span
                  style={{
                    display: "block",
                    fontFamily: font.display,
                    fontSize: 18,
                    lineHeight: 1.2,
                    color: color.ink,
                  }}
                >
                  {lead.node.label}
                </span>
                <span
                  style={{
                    ...figures,
                    display: "block",
                    marginTop: 2,
                    fontSize: 13.5,
                    color: color.inkMuted,
                  }}
                >
                  {[
                    minutesLeft(lead.node) > 0 && `~${minutesLeft(lead.node)} min`,
                    lead.unlocks > 0 && t.opens(lead.unlocks),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </span>
              <span aria-hidden style={{ color: color.accent, fontSize: 16 }}>
                →
              </span>
            </button>
          </HoverHint>
          {rest.length > 0 && (
            <>
              <div style={{ marginTop: 6 }}>
                {rest.map((entry) => (
                  <HoverHint
                    key={entry.node.id}
                    block
                    place="right"
                    hint={hintFor(entry)}
                  >
                    <button
                      className="at-press at-rail-row"
                      onClick={() => onPickNode(entry.node.id)}
                    >
                      <StateMark
                        state={stateOf(entry)}
                        size={14}
                        importance={entry.node.importance}
                      />
                      <span className="at-rail-name">{entry.node.label}</span>
                    </button>
                  </HoverHint>
                ))}
              </div>
              <div style={{ ...type.note, fontSize: 13, color: color.inkFaint }}>
                {goalOrderCaption(goal, language)}
              </div>
            </>
          )}
        </div>
      )}

      {/* Everything else the map can do, in one quiet voice: none of these is
          the next step, so none of them is a box. */}
      <div style={{ borderTop: `1px solid ${color.hairline}`, paddingTop: 8 }}>
        <button className="at-press at-rail-row" onClick={onJumpFrontier}>
          <RailIcon d="M8 1.5 L10 8 L8 14.5 L6 8 Z M1.5 8 H4 M12 8 H14.5" />
          <span className="at-rail-name">{t.jumpToFrontier}</span>
        </button>
        <button className="at-press at-rail-row" onClick={onCalibration}>
          <RailIcon d="M8 2 V14 M4.5 14 H11.5 M2.5 4 H13.5 M1 9 L2.8 4 L4.6 9 A1.9 1.9 0 0 1 1 9 M11.4 9 L13.2 4 L15 9 A1.9 1.9 0 0 1 11.4 9" />
          <span className="at-rail-name">{t.calibration}</span>
          {calibOver > 0 && (
            <span
              style={{
                ...figures,
                fontSize: small(12.5),
                color: asText(STATE_COLOR.shaky),
              }}
            >
              {t.over(calibOver)}
            </span>
          )}
        </button>
        <button
          className="at-press at-rail-row"
          onClick={onToggleMomentum}
          aria-pressed={momentumPlaying}
        >
          <RailIcon
            d={
              momentumPlaying
                ? "M4 4 H12 V12 H4 Z"
                : "M3 8 A5 5 0 1 0 4.8 4.2 M4.6 1.6 V4.6 H7.6"
            }
          />
          <span className="at-rail-name">
            {momentumPlaying ? t.stopReplay : t.momentumReplay}
          </span>
        </button>
        {momentumPlaying && (
          <div
            aria-live="polite"
            style={{ ...type.note, color: color.inkMuted, padding: "2px 8px 8px 34px" }}
          >
            {momentumWeek === 0 ? t.placementDiagnostic : t.week(momentumWeek)}
            {t.watchLightUp}
          </div>
        )}

        <MapKey count={count} />
      </div>
    </div>
  );
}
