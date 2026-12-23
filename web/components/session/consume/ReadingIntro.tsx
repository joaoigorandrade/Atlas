"use client";

import { InkDots, SkeletonBars } from "@/components/Pending";
import { color, figures, kicker, type } from "@/lib/theme";
import { useT } from "@/lib/i18n";
import { STRINGS } from "./shared";

/** The reading's title page — and, on the very first open of a fresh node,
 *  the shape of the section still being written. */
export function ReadingIntro({
  topic,
  title,
  sections,
  minutes,
  empty,
}: {
  topic: string;
  title: string;
  /** Sections in hand; 0 while still streaming (or before the first lands). */
  sections: number;
  /** What the whole pass takes to read. */
  minutes: number;
  /** Nothing has landed yet — show the shape of what is coming. */
  empty: boolean;
}) {
  const t = useT(STRINGS);
  return (
    <>
      <header style={{ textAlign: "center", marginBottom: "clamp(34px, 5vw, 54px)" }}>
        <div style={kicker(12, "0.14em")}>{topic}</div>
        <h1
          style={{
            ...type.display,
            fontWeight: 400,
            textWrap: "balance",
            margin: "12px 0 0",
          }}
        >
          {title}
        </h1>
        {/* While streaming the count is a running one: say nothing rather than
            announce a number about to change. */}
        <p
          style={{
            ...type.body,
            ...figures,
            fontStyle: "italic",
            color: color.inkFaint,
            margin: "10px 0 0",
            minHeight: "1.6em",
          }}
        >
          {sections > 0 ? t.extent(sections, minutes) : null}
        </p>
        <TitleRule />
      </header>

      {/* The very first open of a fresh node: the screen is already up,
              the first section is still being written. A blank page reads as
              broken; a shape of what's coming reads as "in progress". */}
      {empty && (
        <div
          role="status"
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 13,
            animation: "fadeUp .3s both",
          }}
        >
          <div
            style={{
              ...type.note,
              fontStyle: "italic",
              color: color.inkFaint,
              marginBottom: 8,
            }}
          >
            <InkDots size={4} /> {t.writingFirst}
          </div>
          <SkeletonBars
            widths={[240, "100%", "96%", "99%", "62%"]}
            heights={[26, 15, 15, 15, 15]}
          />
        </div>
      )}
    </>
  );
}

/** A short rule with a lozenge on it, under a title. */
export function TitleRule() {
  return (
    <svg
      width={132}
      height={9}
      viewBox="-66 -4.5 132 9"
      aria-hidden
      style={{ display: "block", margin: "18px auto 0" }}
    >
      <path d="M-66 0H-10M10 0H66" stroke={color.inkGhost} strokeWidth={0.7} />
      <path d="M0 -3.6L3.6 0L0 3.6L-3.6 0Z" fill={color.gilt} />
    </svg>
  );
}
