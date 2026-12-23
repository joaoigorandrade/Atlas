"use client";

// A topic whose essentials need more than one map (#30) comes back as 3-5
// offers. Picking one builds it and seeds a continent where the rest wait as
// uncharted land; "Só ir" builds the whole topic as its essential four.

import type { ScopeOffer } from "@/lib/api";
import { color, font, type } from "@/lib/theme";
import { plateStyle } from "@/components/ui/Plate";
import { useT } from "@/lib/i18n";

const STRINGS = {
  en: {
    scopeIntro: (topic: string) => `“${topic}” is big. Pick a part to start with.`,
    justGo: "Just go →",
    justGoNote: "One map of its four essentials, straight away.",
  },
  "pt-BR": {
    scopeIntro: (topic: string) => `“${topic}” é grande. Escolha uma parte para começar.`,
    justGo: "Só ir →",
    justGoNote: "Um mapa com os quatro essenciais, agora mesmo.",
  },
} as const;

function Offer({
  label,
  note,
  last,
  ...button
}: { label: string; note: string; last?: boolean } & React.ComponentProps<"button">) {
  return (
    <button
      type="button"
      className="at-row"
      {...button}
      style={{
        display: "block",
        width: "100%",
        textAlign: "left",
        fontSizeAdjust: "inherit",
        padding: "12px 18px 13px",
        minHeight: 50,
        cursor: "pointer",
        border: "none",
        borderTop: last ? `1px solid ${color.hairlineStrong}` : "none",
        borderBottom: last ? "none" : `1px solid ${color.hairline}`,
        background: last ? color.cardAlt : "transparent",
        color: last ? color.accent : color.ink,
      }}
    >
      <div style={{ fontFamily: font.serif, fontSize: 17.5, lineHeight: 1.3 }}>
        {label}
      </div>
      {/* A note that only repeats the label ("Stars / Stars") says nothing. */}
      {note.trim().toLowerCase() !== label.replace(/\s*→$/, "").trim().toLowerCase() && (
        <div style={{ ...type.note, color: color.inkMuted, marginTop: 2 }}>{note}</div>
      )}
    </button>
  );
}

export default function ScopeOffers({
  topic,
  scopes,
  onPick,
  onJustGo,
}: {
  topic: string;
  scopes: ScopeOffer[];
  onPick: (label: string) => void;
  onJustGo: () => void;
}) {
  const t = useT(STRINGS);
  return (
    <div style={{ marginTop: 28, animation: "fadeUp 0.3s both" }}>
      <div style={{ ...type.heading, marginBottom: 12, textWrap: "balance" }}>
        {t.scopeIntro(topic)}
      </div>
      {/* One plate, cut into rows: a list to pick from, not a stack of cards. */}
      <div style={{ ...plateStyle, overflow: "hidden" }}>
        {scopes.map((scope) => (
          <Offer
            key={scope.label}
            label={`${scope.label} →`}
            note={scope.note}
            onClick={() => onPick(scope.label)}
          />
        ))}
        <Offer
          last
          data-testid="action-just-go"
          label={t.justGo}
          note={t.justGoNote}
          onClick={onJustGo}
        />
      </div>
    </div>
  );
}
