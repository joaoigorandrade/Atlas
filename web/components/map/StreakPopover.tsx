"use client";

// What the streak flame opens: the forgiving-freeze reassurance, the day strip,
// best + banked freezes, and the rhythm-tuned reminder.

import {
  STREAK_COLOR,
  reminderCopy,
  streakStatus,
  type AdherenceState,
} from "@/lib/curriculum";
import { asText, color, elevation, figures, kicker, motion, radius } from "@/lib/theme";
import type { PresenceState } from "@/lib/motion";
import { useLanguage, useT } from "@/lib/i18n";
import SwitchMark from "@/components/ui/SwitchMark";

export const POPOVER_EXIT_MS = motion.duration.fast;

export const STRINGS = {
  en: {
    none: "Clear today's queue to start a streak.",
    noTime: "A nudge at the hour you usually show up, once we have seen a few.",
    dayStreak: (n: number) => (n === 1 ? "day streak" : "day streak"),
    freezesBanked: (n: number) =>
      `${n} freeze${n === 1 ? "" : "s"} banked — each absorbs a missed day`,
    dayFreeze: "Missed — a freeze absorbed it, streak held",
    todayDone: "Today — done",
    todayOpen: "Today — still open",
    missed: "Missed",
    targetMet: "Target met",
    today: "today",
    best: "Best",
    freezes: "Freezes",
    reminder: "Reminder",
  },
  "pt-BR": {
    none: "Limpe a fila de hoje para começar uma sequência.",
    noTime: "Um lembrete na hora em que você costuma aparecer, assim que a conhecermos.",
    dayStreak: (n: number) => (n === 1 ? "dia de sequência" : "dias de sequência"),
    freezesBanked: (n: number) =>
      `${n} proteç${n === 1 ? "ão" : "ões"} guardada${n === 1 ? "" : "s"} — cada uma absorve um dia perdido`,
    dayFreeze: "Faltou — uma proteção absorveu, sequência mantida",
    todayDone: "Hoje — concluído",
    todayOpen: "Hoje — ainda em aberto",
    missed: "Faltou",
    targetMet: "Meta cumprida",
    today: "hoje",
    best: "Melhor",
    freezes: "Proteções",
    reminder: "Lembrete",
  },
} as const;

/** The day-strip dot color by status — the freeze reads visibly different so the
 *  forgiving mechanic is legible at a glance. */
const DOT_COLOR: Record<string, string> = {
  hit: STREAK_COLOR.flame,
  freeze: STREAK_COLOR.freeze,
  miss: STREAK_COLOR.miss,
  today: "transparent",
};

export default function StreakPopover({
  presence,
  adherence,
  onToggleReminder,
}: {
  presence: PresenceState;
  adherence: AdherenceState;
  onToggleReminder: () => void;
}) {
  const t = useT(STRINGS);
  const { language } = useLanguage();
  return (
    <div
      style={{
        position: "absolute",
        top: "calc(100% + 16px)",
        right: 0,
        width: 288,
        background: color.card,
        border: `1px solid ${color.hairlineStrong}`,
        borderRadius: radius.card,
        boxShadow: elevation.float,
        padding: 18,
        zIndex: 41,
        animation:
          presence === "in"
            ? `fadeUp ${motion.duration.fast}ms ${motion.ease.enter} both`
            : `fadeDown ${POPOVER_EXIT_MS}ms ${motion.ease.exit} both`,
      }}
    >
      <div style={{ display: "flex", alignItems: "baseline", gap: 9, marginBottom: 10 }}>
        <span
          style={{
            ...figures,
            fontSize: 30,
            color: adherence.streak ? asText(STREAK_COLOR.flame) : color.inkMuted,
            lineHeight: 1,
          }}
        >
          {adherence.streak}
        </span>
        <span style={{ ...kicker(11.5, "0.08em"), color: color.inkMuted }}>
          {t.dayStreak(adherence.streak)}
        </span>
      </div>

      <div
        style={{
          fontSize: 15,
          lineHeight: 1.45,
          color: color.inkSoft,
          marginBottom: 14,
        }}
      >
        {adherence.streak || adherence.metToday
          ? streakStatus(adherence, language)
          : t.none}
      </div>

      {/* The day strip — the freeze-absorbed day is the forgiving mechanic, visible. */}
      <div style={{ display: "flex", gap: 6, marginBottom: 6 }}>
        {adherence.history.map((day, i) => (
          <div
            key={i}
            title={
              day.status === "freeze"
                ? t.dayFreeze
                : day.status === "today"
                  ? adherence.metToday
                    ? t.todayDone
                    : t.todayOpen
                  : day.status === "miss"
                    ? t.missed
                    : t.targetMet
            }
            style={{
              flex: 1,
              height: 26,
              borderRadius: radius.control - 1,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              background:
                day.status === "today"
                  ? "transparent"
                  : day.status === "hit"
                    ? "rgba(var(--state-frontier),.16)"
                    : day.status === "freeze"
                      ? "rgba(var(--freeze),.16)"
                      : "rgba(var(--ink),.05)",
              border:
                day.status === "today"
                  ? `1.5px dashed ${adherence.metToday ? STREAK_COLOR.flame : color.inkGhost}`
                  : "none",
            }}
          >
            {day.status === "freeze" ? (
              <Snowflake />
            ) : (
              <span
                style={{
                  width: 7,
                  height: 7,
                  borderRadius: "50%",
                  background:
                    day.status === "today" && !adherence.metToday
                      ? "transparent"
                      : DOT_COLOR[day.status],
                  border:
                    day.status === "today" && !adherence.metToday
                      ? `1.5px solid ${color.inkGhost}`
                      : "none",
                }}
              />
            )}
          </div>
        ))}
      </div>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          fontSize: 12.5,
          color: color.inkFaint,
          marginBottom: 15,
        }}
      >
        <span>{adherence.history[0]?.label ?? ""}</span>
        <span>{t.today}</span>
      </div>

      {/* Best + banked freezes */}
      <div style={{ display: "flex", gap: 10, marginBottom: 15 }}>
        <Stat label={t.best} value={`${adherence.best} d`} tone={color.ink} />
        <Stat
          label={t.freezes}
          value={`${adherence.freezes}`}
          tone={STREAK_COLOR.freeze}
          icon
        />
      </div>

      {/* Right-moment reminder — tuned to the learner's actual rhythm */}
      <div
        style={{
          borderTop: `1px solid ${color.hairline}`,
          paddingTop: 13,
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 10,
          }}
        >
          <span style={{ ...kicker(11, "0.1em") }}>{t.reminder}</span>
          <button
            className="at-press"
            onClick={onToggleReminder}
            role="switch"
            aria-checked={adherence.reminderOn}
            style={{
              display: "flex",
              border: "none",
              background: "none",
              padding: 0,
              cursor: "pointer",
            }}
          >
            <SwitchMark on={adherence.reminderOn} width={38} />
          </button>
        </div>
        <div
          style={{
            fontSize: 13.5,
            lineHeight: 1.45,
            color: color.inkFaint,
            marginTop: 8,
          }}
        >
          {adherence.usualTime ? reminderCopy(adherence, language) : t.noTime}
        </div>
      </div>
    </div>
  );
}

function Stat({
  label,
  value,
  tone,
  icon,
}: {
  label: string;
  value: string;
  tone: string;
  icon?: boolean;
}) {
  return (
    <div
      style={{
        flex: 1,
        background: color.cardAlt,
        border: `1px solid ${color.hairline}`,
        borderRadius: radius.control,
        padding: "9px 12px 10px",
      }}
    >
      <div style={{ ...kicker(10.5, "0.08em"), marginBottom: 3 }}>{label}</div>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 5,
          ...figures,
          fontSize: 19,
          color: tone,
        }}
      >
        {icon && <Snowflake />}
        {value}
      </div>
    </div>
  );
}

/** A small snowflake glyph for the freeze — no icon dependency, matches the token palette. */
export function Snowflake() {
  return (
    <svg
      width="11"
      height="11"
      viewBox="0 0 24 24"
      fill="none"
      stroke={STREAK_COLOR.freeze}
      strokeWidth="1.8"
      strokeLinecap="round"
      aria-hidden
    >
      <line x1="12" y1="2" x2="12" y2="22" />
      <line x1="3" y1="7" x2="21" y2="17" />
      <line x1="21" y1="7" x2="3" y2="17" />
    </svg>
  );
}
