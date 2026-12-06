"use client";

import { useEffect, useRef, useState } from "react";
import { reviewAside, type ReviewCard } from "@/lib/curriculum";
import { color, font, small } from "@/lib/theme";
import { useLanguage } from "@/lib/i18n";
import { fetchCardExplain, type CardExplanation } from "@/lib/cardExplain";
import Rich from "@/components/Rich";
import { InkDots } from "@/components/Pending";

const COPY = {
  en: { writing: "Explaining this card…", howToThink: "How to think it" },
  "pt-BR": { writing: "Explicando este cartão…", howToThink: "Como pensar" },
};

/** The body of "Explain · quick aside": a short explanation of THIS card —
 *  the idea it turns on, then the reasoning from question to answer — fetched
 *  the first time the aside opens, then saved on the card (`onExplained`) so
 *  it is never written twice. Should that fail, the card's own re-explanation
 *  (or the generic prompt) stands in, so the aside is never empty. */
export default function CardAside({
  card,
  topic,
  nodeLabel,
  onExplained,
  accent,
}: {
  card: ReviewCard;
  topic: string;
  nodeLabel: string;
  onExplained?: (cardId: string, explain: CardExplanation) => void;
  accent: string;
}) {
  const { language } = useLanguage();
  const [state, setState] = useState<
    { card: string; ok: CardExplanation } | { card: string; failed: true } | null
  >(null);

  const saved = card.explain;
  // Kept in a ref: a new callback identity every render must not refetch.
  const save = useRef(onExplained);
  save.current = onExplained;

  useEffect(() => {
    if (saved) return;
    let live = true;
    fetchCardExplain(card, { topic, nodeLabel, language })
      .then((ok) => {
        save.current?.(card.id, ok);
        if (live) setState({ card: card.id, ok });
      })
      .catch(() => live && setState({ card: card.id, failed: true }));
    return () => {
      live = false;
    };
  }, [card, saved, topic, nodeLabel, language]);

  const mine = saved ? { ok: saved } : state?.card === card.id ? state : null;
  return (
    <div
      style={{
        marginTop: 10,
        borderLeft: `3px solid ${accent}`,
        padding: "6px 0 6px 15px",
        fontSize: 14.5,
        lineHeight: 1.55,
        color: color.inkSoft,
        fontFamily: font.serif,
        animation: "fadeUp .25s both",
      }}
    >
      <Body mine={mine} card={card} accent={accent} />
    </div>
  );
}

function Body({
  mine,
  card,
  accent,
}: {
  mine: { ok: CardExplanation } | { failed: true } | null;
  card: ReviewCard;
  accent: string;
}) {
  const { language } = useLanguage();
  const t = COPY[language] ?? COPY.en;
  if (!mine)
    return (
      <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
        <InkDots size={4} tone={accent} />
        <span style={{ fontStyle: "italic" }}>{t.writing}</span>
      </span>
    );
  if ("failed" in mine) return <Rich text={card.reExplain ?? reviewAside(language)} />;
  return (
    <div data-testid="card-explain">
      <div style={{ color: color.ink, marginBottom: 8 }}>
        <Rich text={mine.ok.gist} />
      </div>
      <div
        style={{
          fontFamily: font.caps,
          fontSize: small(11),
          letterSpacing: ".08em",
          color: accent,
          marginBottom: 4,
        }}
      >
        {t.howToThink}
      </div>
      <ol style={{ margin: 0, paddingLeft: 20 }}>
        {mine.ok.steps.map((step, i) => (
          <li key={i} style={{ marginBottom: 4 }}>
            <Rich text={step} />
          </li>
        ))}
      </ol>
    </div>
  );
}
