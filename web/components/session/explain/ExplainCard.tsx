"use client";

// One card of the model explanation. The one just turned over stands up off the
// page; the ones already read lie flat above it, still legible, so by the last
// the learner is looking at a whole explanation and not at five clicks.

import { useEffect, useRef, type ReactNode } from "react";
import {
  EXPLAIN_COLOR,
  explainCopy,
  type EXPLAIN_CARDS,
  type ExplainContent,
} from "@/lib/curriculum";
import Rich from "@/components/Rich";
import { plateStyle } from "@/components/ui/Plate";
import { asText, color, elevation, figures, kicker, type } from "@/lib/theme";
import { useLanguage } from "@/lib/i18n";

export type CardId = (typeof EXPLAIN_CARDS)[number];

export default function ExplainCard({
  card,
  n,
  content,
  current,
  arriving,
}: {
  card: CardId;
  n: number;
  content: ExplainContent;
  /** The newest one: raised, and set larger. */
  current: boolean;
  /** Just revealed by the learner, rather than on screen when the page opened. */
  arriving: boolean;
}) {
  const copy = explainCopy(useLanguage().language);
  const ref = useRef<HTMLLIElement>(null);
  useEffect(() => {
    if (arriving) ref.current?.scrollIntoView({ block: "center", behavior: "smooth" });
    // Once, as it lands.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <li ref={ref} className="ses-rung" data-on={current || undefined}>
      <span aria-hidden className="ses-rung-n" style={figures}>
        {n}
      </span>
      <div
        data-testid={`explain-card-${card}`}
        style={{
          ...(current
            ? {
                ...plateStyle,
                boxShadow: elevation.raised,
                padding: "clamp(18px, 3vw, 26px) clamp(18px, 3.4vw, 30px)",
              }
            : null),
          animation: arriving ? "fadeUp .32s both" : undefined,
        }}
      >
        <div style={kicker(12, "0.09em", asText(EXPLAIN_COLOR.accent))}>
          {copy.cards[card]}
        </div>
        <div
          style={{
            ...(current ? type.lead : type.body),
            marginTop: 6,
            color: current ? color.ink : color.inkSoft,
            textWrap: "pretty",
          }}
        >
          <Body card={card} content={content} />
        </div>
      </div>
    </li>
  );
}

function Body({ card, content }: { card: CardId; content: ExplainContent }): ReactNode {
  const copy = explainCopy(useLanguage().language);
  const aside = (head: string, text: string) => (
    <div style={{ ...type.body, color: color.inkMuted, marginTop: 12 }}>
      <em style={{ color: color.inkSoft }}>{head}.</em> <Rich text={text} />
    </div>
  );
  switch (card) {
    case "problem":
      return <Rich text={content.problem} />;
    case "analogy":
      return (
        <>
          <Rich text={content.analogy.text} />
          {aside(copy.breaks, content.analogy.breaks)}
        </>
      );
    case "order":
      return (
        <ol style={{ margin: 0, padding: 0, listStyle: "none" }}>
          {content.order.map((idea, i) => (
            <li
              key={i}
              style={{ display: "flex", gap: 12, marginTop: i ? 7 : 2, lineHeight: 1.45 }}
            >
              <span style={{ ...figures, color: color.inkFaint }}>{i + 1}</span>
              <Rich text={idea} />
            </li>
          ))}
        </ol>
      );
    case "misconception":
      return (
        <>
          <Rich text={content.misconception.belief} />
          {aside(copy.tempting, content.misconception.tempting)}
        </>
      );
    case "checkBack":
      return (
        <>
          <Rich text={content.checkBack.question} />
          {aside(copy.rightAnswer, content.checkBack.rightAnswer)}
        </>
      );
  }
}
