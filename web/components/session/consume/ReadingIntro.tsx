"use client";

import { SkeletonBars } from "@/components/Pending";
import { color, font, kicker, small } from "@/lib/theme";
import { useT } from "@/lib/i18n";
import { STRINGS } from "./shared";

/** The reading's title block — and, on the very first open of a fresh node,
 *  the shape of the section still being written. */
export function ReadingIntro({
  topic,
  glance,
  title,
  sections,
  empty,
  drawn,
  nextLabel,
}: {
  topic: string;
  /** The one flow shows the topic as the kicker and no intro line. */
  glance: boolean;
  title: string;
  /** Sections in hand; 0 while still streaming (or before the first lands). */
  sections: number;
  /** Nothing has landed yet — show the shape of what is coming. */
  empty: boolean;
  /** Whether any section carries a figure. */
  drawn: boolean;
  nextLabel: string | undefined;
}) {
  const t = useT(STRINGS);
  return (
    <>
      <div style={{ ...kicker(11), marginBottom: 10 }}>{glance ? topic : t.kicker}</div>
      <h1
        style={{
          fontFamily: font.display,
          fontWeight: 400,
          fontSize: 34,
          lineHeight: 1.12,
          margin: "0 0 8px",
        }}
      >
        {title}
      </h1>
      <p
        hidden={glance}
        style={{
          fontSize: 14.5,
          color: color.inkMuted,
          margin: "0 0 34px",
          maxWidth: 640,
          lineHeight: 1.55,
        }}
      >
        {/* While still streaming, `chunks.length` is a running count, not
                the final section count — fall back to the no-count phrasing
                rather than announce a number about to change. */}
        {t.intro(sections, drawn)} {t.introTail(nextLabel)}
      </p>

      {/* The very first open of a fresh node: the screen is already up,
              the first section is still being written. A blank page reads as
              broken; a shape of what's coming reads as "in progress". */}
      {empty && (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 10,
            animation: "fadeUp .3s both",
          }}
        >
          <div
            style={{
              fontFamily: font.mono,
              fontSize: small(11.5),
              color: color.inkGhost,
              marginBottom: 4,
            }}
          >
            {t.writingFirst}
          </div>
          <SkeletonBars
            widths={[220, 100, "94%", "88%", "70%"]}
            heights={[22, 14, 14, 14, 14]}
          />
        </div>
      )}
    </>
  );
}
