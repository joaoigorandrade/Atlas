"use client";

// The atlas's cover opened: marbled endpapers, and pasted on them the binder's
// bookplate — the one framed leaf the welcome and the sign-in are both set on.

import type { HTMLAttributes, ReactNode } from "react";
import { CompassRose } from "@/components/ui/Ornaments";
import { color, kicker as kickerStyle, motion, type } from "@/lib/theme";

export default function Bookplate({
  width,
  kicker,
  title,
  corner,
  children,
  ...page
}: {
  /** How wide the leaf may grow. */
  width: number;
  kicker: ReactNode;
  title: ReactNode;
  /** Set in the page's corner, off the leaf: the way back. */
  corner?: ReactNode;
  children: ReactNode;
} & Omit<HTMLAttributes<HTMLDivElement>, "title" | "style" | "className">) {
  return (
    <div
      {...page}
      className="at-endpaper"
      style={{
        position: "absolute",
        inset: 0,
        overflowY: "auto",
        // Centred while it fits and scrolled from its top when it does not.
        display: "grid",
        alignItems: "center",
        justifyItems: "center",
        gridTemplateColumns: "minmax(0, 1fr)",
        padding: "clamp(60px, 8vh, 88px) 16px clamp(28px, 8vh, 88px)",
      }}
    >
      {corner}
      <div
        style={{
          position: "relative",
          width: "100%",
          maxWidth: width,
          padding: "clamp(38px, 6vh, 52px) clamp(28px, 8vw, 60px) clamp(34px, 5vh, 44px)",
          background: `url(/paper-grain.png) 0 0 / 256px, ${color.card}`,
          borderRadius: 3,
          boxShadow:
            "0 1px 0 rgba(255,250,235,.12) inset, 0 2px 3px rgba(0,0,0,.35), 0 18px 40px -8px rgba(0,0,0,.5), 0 48px 96px -24px rgba(0,0,0,.6)",
          animation: `fadeUp ${motion.duration.deliberate}ms ${motion.ease.enter} both`,
        }}
      >
        {/* The plate's engraved border: a rule, and a hairline inside it. */}
        <div
          aria-hidden
          style={{
            position: "absolute",
            inset: 11,
            border: `1px solid ${color.hairlineStrong}`,
            outline: `1px solid ${color.hairline}`,
            outlineOffset: -5,
            borderRadius: 1,
            pointerEvents: "none",
          }}
        />
        <div
          className="at-stagger at-welcome-head"
          style={{ position: "relative", textAlign: "center", marginBottom: 30 }}
        >
          <CompassRose size={42} />
          <div style={{ ...kickerStyle(11.5, "0.22em"), margin: "14px 0 12px" }}>
            {kicker}
          </div>
          <h1
            style={{ ...type.display, fontWeight: 400, margin: 0, textWrap: "balance" }}
          >
            {title}
          </h1>
        </div>
        <div style={{ position: "relative" }}>{children}</div>
      </div>
    </div>
  );
}
