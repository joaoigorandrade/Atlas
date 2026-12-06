"use client";

import type { ConsumeChunk } from "@/lib/curriculum";
import { color, font, transition, small } from "@/lib/theme";
import { useT } from "@/lib/i18n";
import { STRINGS } from "./shared";
import { sectionName } from "./SpeakerButton";

/**
 * Segment progress — each revealed segment jumps straight to its section,
 * instead of scroll-then-Continue being the only way back to it. Real buttons:
 * this is navigation, and navigation has to be reachable from the keyboard.
 */
export function SectionNav({
  chunks,
  idx,
  minutesLeft,
  onJump,
}: {
  chunks: ConsumeChunk[];
  /** The deepest revealed section. */
  idx: number;
  minutesLeft: number;
  onJump: (chunkId: string) => void;
}) {
  const t = useT(STRINGS);
  return (
    <nav
      style={{
        flex: "0 0 auto",
        display: "flex",
        alignItems: "center",
        gap: 10,
        padding: "12px 24px 0",
      }}
    >
      <div style={{ flex: 1, display: "flex", gap: 6 }}>
        {chunks.map((c, i) => {
          const reachable = i <= idx;
          return (
            <button
              className="at-press"
              key={c.id}
              type="button"
              disabled={!reachable}
              aria-label={t.jumpTo(i + 1, sectionName(c.kicker))}
              aria-current={i === idx ? "step" : undefined}
              onClick={() => onJump(c.id)}
              style={{
                flex: 1,
                // The bar is 3px; the button is tall enough to hit, with the
                // bar drawn inside it.
                height: 14,
                padding: 0,
                display: "flex",
                alignItems: "center",
                background: "none",
                border: "none",
                cursor: reachable ? "pointer" : "default",
              }}
            >
              <span
                style={{
                  display: "block",
                  width: "100%",
                  height: 3,
                  borderRadius: 2,
                  background: reachable ? color.accent : "rgba(var(--ink),.12)",
                  transition: transition("background"),
                }}
              />
            </button>
          );
        })}
      </div>
      {minutesLeft > 0 && (
        <span
          style={{
            flex: "0 0 auto",
            fontFamily: font.mono,
            fontSize: small(10.5),
            color: color.inkGhost,
          }}
        >
          {t.minLeft(minutesLeft)}
        </span>
      )}
    </nav>
  );
}
