"use client";

// A topic whose essentials need more than one map (#30) comes back as 3-5
// offers. Picking one builds it and seeds a continent where the rest wait as
// uncharted land; "Só ir" builds the whole topic as its essential four.

import type { ScopeOffer } from "@/lib/api";
import { color, font } from "@/lib/theme";
import { useT } from "@/lib/i18n";

const STRINGS = {
  en: {
    scopeIntro: (topic: string) => `"${topic}" is big — pick a part to start with:`,
    justGo: "Just go →",
    justGoNote: "One map of its four essentials, straight away.",
  },
  "pt-BR": {
    scopeIntro: (topic: string) =>
      `"${topic}" é grande — escolha uma parte para começar:`,
    justGo: "Só ir →",
    justGoNote: "Um mapa com os quatro essenciais, agora mesmo.",
  },
} as const;

const offer = {
  textAlign: "left",
  padding: "12px 15px",
  minHeight: 48,
  borderRadius: 3,
  cursor: "pointer",
} as const;

function Offer({
  label,
  note,
  ink,
  ...button
}: { label: string; note: string; ink: string } & React.ComponentProps<"button">) {
  return (
    <button type="button" className="at-press" {...button}>
      <div style={{ fontFamily: font.serif, fontSize: 16.5, color: ink }}>{label}</div>
      {/* A note that only repeats the label ("Stars / Stars") says nothing. */}
      {note.trim().toLowerCase() !== label.replace(/\s*→$/, "").trim().toLowerCase() && (
        <div style={{ fontSize: 13, color: color.inkSoft, marginTop: 3 }}>{note}</div>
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
    <div
      style={{
        background: color.amberBg,
        border: "1px solid rgba(var(--amber-ink),.25)",
        borderRadius: 3,
        padding: "18px 20px",
        marginBottom: 32,
        animation: "fadeUp 0.3s both",
      }}
    >
      <div style={{ fontSize: 14.5, color: color.amberInk, marginBottom: 14 }}>
        {t.scopeIntro(topic)}
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {scopes.map((scope) => (
          <Offer
            key={scope.label}
            label={`${scope.label} →`}
            note={scope.note}
            ink={color.ink}
            onClick={() => onPick(scope.label)}
            style={{
              ...offer,
              background: color.card,
              border: `1px solid ${color.hairlineStrong}`,
            }}
          />
        ))}
        <Offer
          data-testid="action-just-go"
          label={t.justGo}
          note={t.justGoNote}
          ink={color.amberInk}
          onClick={onJustGo}
          style={{ ...offer, background: "none", border: `1px dashed ${color.amberInk}` }}
        />
      </div>
    </div>
  );
}
