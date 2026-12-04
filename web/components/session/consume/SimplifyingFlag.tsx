"use client";

import { color, font } from "@/lib/theme";
import { useT } from "@/lib/i18n";
import { STRINGS } from "./shared";

/** Leaning on "simpler" section after section reads as a missing prerequisite:
 *  offer to go back to it. */
export function SimplifyingFlag({ onRoutePrereq }: { onRoutePrereq: () => void }) {
  const t = useT(STRINGS);
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 18,
        background: color.amberBg,
        border: "1px solid rgba(var(--amber-ink),.28)",
        borderRadius: 3,
        padding: "18px 22px",
        animation: "fadeUp .4s both",
      }}
    >
      <div style={{ flex: 1 }}>
        <div
          style={{
            fontFamily: font.serif,
            fontSize: 19,
            marginBottom: 3,
          }}
        >
          {t.simplifyingTitle}
        </div>
        <div style={{ fontSize: 13.5, color: color.inkMuted }}>{t.simplifyingBody}</div>
      </div>
      <button
        className="at-press"
        onClick={onRoutePrereq}
        style={{
          flex: "0 0 auto",
          padding: "12px 18px",
          background: color.card,
          color: color.amberInk,
          border: "1px solid rgba(var(--amber-ink),.4)",
          borderRadius: 3,
          fontSize: 14,
          fontWeight: 600,
          cursor: "pointer",
        }}
      >
        {t.reviewPrereq}
      </button>
    </div>
  );
}
