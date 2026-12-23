"use client";

import { useState } from "react";
import { STREAK_COLOR, type AdherenceState } from "@/lib/curriculum";
import { asText, color, figures, motion } from "@/lib/theme";
import { useCelebrate, usePresence } from "@/lib/motion";
import { useT } from "@/lib/i18n";
import StreakPopover, {
  POPOVER_EXIT_MS,
  STRINGS,
  Snowflake,
} from "@/components/map/StreakPopover";

const IGNITE_MS = motion.duration.deliberate;

interface StreakFlameProps {
  adherence: AdherenceState;
  /** Arm / disarm the right-moment reminder (persisted in AtlasApp). */
  onToggleReminder: () => void;
}

/**
 * The streak flame — lives in the top bar everywhere (map + review), because a
 * visible streak is the pull back. Click it for the popover: the forgiving-freeze
 * reassurance, the day strip, best + banked freezes, and the rhythm-tuned reminder.
 */
export default function StreakFlame({ adherence, onToggleReminder }: StreakFlameProps) {
  const t = useT(STRINGS);
  const [open, setOpen] = useState(false);
  const popover = usePresence(open, POPOVER_EXIT_MS);
  const lit = adherence.metToday;
  // Hitting today's target is the one thing the flame is for. It should look
  // like something caught, not like a dot that grew 2px.
  const justLit = useCelebrate(lit, (next, prev) => next && !prev, {
    ms: IGNITE_MS,
  });

  return (
    <div style={{ position: "relative", flexShrink: 0 }}>
      <button
        className="at-press at-streak"
        onClick={() => setOpen((v) => !v)}
        style={{
          display: "flex",
          alignItems: "center",
          gap: 7,
          background: "none",
          border: "none",
          cursor: "pointer",
          fontSize: 14.5,
          color: color.inkMuted,
          padding: 0,
          whiteSpace: "nowrap",
        }}
      >
        <span
          style={{
            position: "relative",
            display: "block",
            animation: justLit
              ? `ignite ${IGNITE_MS}ms ${motion.ease.spring} both`
              : undefined,
          }}
        >
          <Flame lit={lit} cold={adherence.streak === 0} />
          {justLit && (
            <span
              aria-hidden
              style={{
                position: "absolute",
                inset: -3,
                borderRadius: "50%",
                border: `2px solid ${STREAK_COLOR.flame}`,
                animation: `bloom ${IGNITE_MS}ms ${motion.ease.enter} both`,
              }}
            />
          )}
        </span>
        <span style={figures}>
          <span
            style={{
              fontWeight: adherence.streak ? 600 : 400,
              color: adherence.streak ? color.ink : color.inkMuted,
            }}
          >
            {adherence.streak}
          </span>{" "}
          <span className="at-top-word">{t.dayStreak(adherence.streak)}</span>
        </span>
        {adherence.freezes > 0 && (
          <span
            title={t.freezesBanked(adherence.freezes)}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 4,
              ...figures,
              fontSize: 13,
              color: asText(STREAK_COLOR.freeze),
            }}
          >
            <Snowflake />
            {adherence.freezes}
          </span>
        )}
      </button>

      {popover.mounted && (
        <>
          {/* Click-away backdrop */}
          {open && (
            <div
              onClick={() => setOpen(false)}
              style={{ position: "fixed", inset: 0, zIndex: 40 }}
            />
          )}
          <StreakPopover
            presence={popover.state}
            adherence={adherence}
            onToggleReminder={onToggleReminder}
          />
        </>
      )}
    </div>
  );
}

/** The flame: an outline while the streak is at nothing, filled once there is
 *  one, and at full strength on a day that already counts. It never glows. */
function Flame({ lit, cold }: { lit: boolean; cold: boolean }) {
  return (
    <svg
      width={13}
      height={16}
      viewBox="0 0 13 16"
      aria-hidden
      style={{ display: "block" }}
    >
      <path
        d="M6.6 1 C7.2 4 11.6 5.8 11.6 10 A5.1 5.1 0 0 1 1.4 10 C1.4 7.9 2.6 6.6 3.5 5.4 C3.8 6.6 4.3 7.2 5 7.6 C4.8 5 5.2 2.8 6.6 1 Z"
        fill={cold ? "none" : STREAK_COLOR.flame}
        fillOpacity={lit ? 1 : 0.55}
        stroke={cold ? color.inkGhost : asText(STREAK_COLOR.flame)}
        strokeWidth={1.1}
        strokeLinejoin="round"
      />
    </svg>
  );
}
