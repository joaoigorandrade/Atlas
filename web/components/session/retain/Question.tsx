"use client";

// The question on a review card, filled or blank. Lifted out of RetainCard to
// keep that file under its size ceiling.

import { STATE_COLOR, type ReviewCard } from "@/lib/curriculum";
import { color, font, motion } from "@/lib/theme";
import Rich from "@/components/Rich";

/** The spaces either side of the blank. Stored halves are trimmed
 *  ("…linha é" / "a tensão…"), so the blank needs its own — except against an
 *  opening bracket or quote, or before closing punctuation. */
export function clozeGaps(before: string, after: string): [string, string] {
  return [
    before && !/[\s([«"“]$/.test(before) ? " " : "",
    after && !/^[\s.,;:!?)\]»"”]/.test(after) ? " " : "",
  ];
}

/** The question, filled or blank — the same sentence before and after the
 *  answer is shown, so a cloze answer lands *in* it rather than beside it. */
export function Question({
  card,
  filled,
  size,
  ink = color.ink,
}: {
  card: ReviewCard;
  filled: boolean;
  size: number;
  ink?: string;
}) {
  const text = { fontFamily: font.serif, fontSize: size, lineHeight: 1.4, color: ink };
  if (!card.cloze)
    return (
      <div style={text}>
        <Rich text={card.front} />
      </div>
    );
  const [lead, trail] = clozeGaps(card.cloze[0], card.cloze[1]);
  return (
    <div style={text}>
      <Rich text={card.cloze[0]} />
      {lead}
      <span
        style={{
          display: "inline-block",
          minWidth: 96,
          borderBottom: `2px solid ${filled ? STATE_COLOR.mastered : "rgba(var(--ink),.28)"}`,
          textAlign: "center",
        }}
      >
        {filled ? (
          <span
            style={{
              color: STATE_COLOR.mastered,
              display: "inline-block",
              animation: `clozeReveal .34s ${motion.ease.spring} both`,
            }}
          >
            <Rich text={card.answer} />
          </span>
        ) : (
          " "
        )}
      </span>
      {trail}
      <Rich text={card.cloze[1]} />
    </div>
  );
}
