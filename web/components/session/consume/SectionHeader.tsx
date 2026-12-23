"use client";

import type { ReadStatus } from "@/lib/speech";
import { asText, color, figures, motion, type } from "@/lib/theme";
import { useT } from "@/lib/i18n";
import { BLUE, STRINGS } from "./shared";
import { SpeakerButton, sectionName } from "./SpeakerButton";

/** A section's head: its number and name, and its tools — read aloud, skip —
 *  sitting back at the margin. `voice` is null where read-aloud isn't offered
 *  or the section is folded away. */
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
  const name = sectionName(label);
  const number = /^\s*(\d+)/.exec(label)?.[1];
  return (
    <div
      style={{
        display: "flex",
        alignItems: "baseline",
        gap: 16,
        marginBottom: 16,
      }}
    >
      <h2
        style={{
          ...type.title,
          fontWeight: 400,
          flex: 1,
          minWidth: 0,
          margin: 0,
          textWrap: "balance",
        }}
      >
        {number && (
          <>
            <span style={{ ...figures, fontSize: "0.8em", color: asText(BLUE) }}>
              {number}
            </span>
            <span style={{ color: color.inkGhost }}> · </span>
          </>
        )}
        {name}
      </h2>
      <span
        className="ses-tools"
        style={{ display: "inline-flex", alignItems: "center", gap: 10 }}
      >
        {voice?.failed && (
          // Read-aloud used to fail silently — the control just went
          // back to idle and the learner was left clicking a button
          // that appeared to do nothing.
          <span
            role="status"
            style={{
              ...type.note,
              fontStyle: "italic",
              color: color.dangerInk,
              animation: `softIn ${motion.duration.fast}ms both`,
            }}
          >
            {t.readingFailedNote}
          </span>
        )}
        {voice && (
          <SpeakerButton
            status={voice.status}
            progress={voice.progress}
            onClick={onToggleReading}
          />
        )}
        <button
          className="at-press ses-link"
          onClick={onToggleCollapse}
          aria-expanded={!collapsed}
          style={{ whiteSpace: "nowrap" }}
        >
          {collapsed ? t.showFullSection : t.skipSection}
        </button>
      </span>
    </div>
  );
}
