"use client";

import type { ConsumeChunk } from "@/lib/curriculum";
import { kicker } from "@/lib/theme";
import { useT } from "@/lib/i18n";
import { STRINGS } from "./shared";
import { sectionName } from "./SpeakerButton";

/**
 * The reading's contents — each revealed section jumps straight to itself,
 * instead of scroll-then-Continue being the only way back to it. One list, set
 * as a table of contents in the margin of a wide screen and as a strip of
 * segments on a narrow one (`.ses-toc`, session.css).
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
  if (!chunks.length) return null;
  return (
    <nav className="ses-toc ses-under-track" aria-label={t.contents}>
      <div className="ses-toc-title" style={kicker(11.5, "0.12em")}>
        {t.contents}
      </div>
      <ol>
        {chunks.map((c, i) => {
          const name = sectionName(c.kicker);
          return (
            <li key={c.id}>
              <button
                type="button"
                disabled={i > idx}
                aria-label={t.jumpTo(i + 1, name)}
                aria-current={i === idx ? "step" : undefined}
                onClick={() => onJump(c.id)}
              >
                <span className="ses-toc-bar" />
                <span className="ses-toc-name">{name}</span>
              </button>
            </li>
          );
        })}
      </ol>
      {minutesLeft > 0 && <span className="ses-toc-left">{t.minLeft(minutesLeft)}</span>}
    </nav>
  );
}
