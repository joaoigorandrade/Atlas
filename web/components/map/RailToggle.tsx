"use client";

// The two collapsed-rail toggles at laptop-narrow widths (#8) — one for the
// plan rail on the left, one for the node detail on the right. They were the
// same button twice in `AtlasApp`, down to the shadow; the only differences
// are the side they hang off and what they say.

import { color, elevation, font, layout, radius } from "@/lib/theme";
import { useT } from "@/lib/i18n";

const STRINGS = {
  en: {
    hidePlan: "Hide plan",
    showPlan: "Plan",
    hideNode: "Hide concept",
    showNode: "Concept",
  },
  "pt-BR": {
    hidePlan: "Ocultar plano",
    showPlan: "Plano",
    hideNode: "Ocultar conceito",
    showNode: "Conceito",
  },
} as const;

export default function RailToggle({
  side,
  open,
  onToggle,
}: {
  side: "plan" | "node";
  /** Whether the panel this toggles is currently showing. */
  open: boolean;
  onToggle: () => void;
}) {
  const t = useT(STRINGS);
  const plan = side === "plan";
  return (
    <button
      className={`at-press at-rail-toggle at-rail-toggle-${side}`}
      aria-expanded={open}
      onClick={onToggle}
      style={{
        position: "absolute",
        top: layout.topBar + 12,
        ...(plan
          ? { left: open ? layout.leftRail + 12 : 12 }
          : { right: open ? layout.nodePanel + 12 : 12 }),
        zIndex: 16,
        display: "flex",
        flexDirection: plan ? "row" : "row-reverse",
        alignItems: "center",
        gap: 9,
        padding: "8px 13px 9px",
        background: color.card,
        border: `1px solid ${color.hairlineStrong}`,
        borderRadius: radius.control,
        boxShadow: elevation.rest,
        fontFamily: font.serif,
        fontSize: 15,
        lineHeight: 1.2,
        color: color.inkSoft,
        cursor: "pointer",
      }}
    >
      {/* It points the way the panel will go. */}
      <svg
        width={7}
        height={11}
        viewBox="0 0 7 11"
        fill="none"
        stroke={color.inkFaint}
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden
        style={{ transform: plan === open ? "scaleX(-1)" : undefined }}
      >
        <path d="M1.2 1.2 L5.6 5.5 L1.2 9.8" />
      </svg>
      {plan ? (open ? t.hidePlan : t.showPlan) : open ? t.hideNode : t.showNode}
    </button>
  );
}
