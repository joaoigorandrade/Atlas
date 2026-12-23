"use client";

import Button from "@/components/ui/Button";
import { alpha, color, radius, type } from "@/lib/theme";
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
        flexWrap: "wrap",
        gap: "14px 22px",
        marginTop: 40,
        background: color.amberBg,
        border: `1px solid ${alpha(color.amberInk, 26)}`,
        borderRadius: radius.card,
        padding: "18px 22px",
        animation: "fadeUp .4s both",
      }}
    >
      <div style={{ flex: "1 1 280px" }}>
        <div style={{ ...type.heading, marginBottom: 2 }}>{t.simplifyingTitle}</div>
        <div style={{ ...type.note, color: color.inkMuted }}>{t.simplifyingBody}</div>
      </div>
      <Button
        variant="secondary"
        accent={color.amberInk}
        full={false}
        onClick={onRoutePrereq}
      >
        {t.reviewPrereq}
      </Button>
    </div>
  );
}
