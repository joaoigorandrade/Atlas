"use client";

import type { ReadStatus } from "@/lib/speech";
import { color, font, kicker, motion, small } from "@/lib/theme";
import { useT } from "@/lib/i18n";
import { BLUE, STRINGS } from "./shared";
import { SpeakerButton } from "./SpeakerButton";

/** A section's head row: its kicker, the read-aloud control, and the skip
 *  toggle. `voice` is null where read-aloud isn't offered or the section is
 *  folded away. */
export function SectionHeader({
  kicker: label,
  collapsed,
  voice,
  onToggleReading,
  onToggleCollapse,
}: {
  kicker: string;
  collapsed: boolean;
  voice: { status: ReadStatus; progress: number; failed: boolean } | null;
  onToggleReading: () => void;
  onToggleCollapse: () => void;
}) {
  const t = useT(STRINGS);
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 11,
        marginBottom: 14,
      }}
    >
      <span
        style={{
          fontFamily: font.mono,
          fontSize: small(11),
          letterSpacing: "0.12em",
          textTransform: "uppercase",
          color: BLUE,
        }}
      >
        {label}
      </span>
      {voice && (
        <SpeakerButton
          status={voice.status}
          progress={voice.progress}
          onClick={onToggleReading}
        />
      )}
      {voice?.failed && (
        // Read-aloud used to fail silently — the control just went
        // back to idle and the learner was left clicking a button
        // that appeared to do nothing.
        <span
          style={{
            ...kicker(9.5, "0.1em"),
            color: color.dangerInk,
            animation: `softIn ${motion.duration.fast}ms both`,
          }}
        >
          {t.readingFailedNote}
        </span>
      )}
      <div style={{ flex: 1 }} />
      <button
        className="at-press"
        onClick={onToggleCollapse}
        style={{
          background: "none",
          border: "none",
          padding: 0,
          fontFamily: "inherit",
          fontSize: 12,
          color: color.inkFaint,
          cursor: "pointer",
        }}
      >
        {collapsed ? t.showFullSection : t.skipSection}
      </button>
    </div>
  );
}
