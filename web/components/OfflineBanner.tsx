"use client";

// A state, not an event — so it sits there until it isn't true any more, rather
// than sliding past as a toast the learner may be looking away from.
//
// Deliberately quiet: losing the network mid-session is not the learner's
// mistake, and nothing is lost when it happens. The slip says both, and hangs
// under the masthead rather than over it, so the way back stays in reach.

import type { ReactNode } from "react";
import { alpha, color, elevation, layout, motion, radius, type } from "@/lib/theme";
import { usePresence } from "@/lib/motion";

const EXIT_MS = motion.duration.base;

function Slip({
  ink,
  ground,
  animation,
  pulse,
  children,
}: {
  ink: string;
  ground: string;
  animation?: string;
  pulse?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      style={{
        position: "absolute",
        top: layout.topBar + 10,
        left: 16,
        right: 16,
        zIndex: 45,
        display: "flex",
        justifyContent: "center",
        // Only the slip is in the way, not the strip it is centred in.
        pointerEvents: "none",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          padding: "7px 16px 8px",
          borderRadius: radius.card,
          background: ground,
          border: `1px solid ${alpha(ink, 24)}`,
          boxShadow: elevation.float,
          color: ink,
          ...type.note,
          lineHeight: 1.35,
          animation,
        }}
      >
        <span
          aria-hidden
          style={{
            flex: "0 0 auto",
            width: 6,
            height: 6,
            borderRadius: "50%",
            background: ink,
            animation: pulse ? "breathe 1.8s ease-in-out infinite" : undefined,
          }}
        />
        {children}
      </div>
    </div>
  );
}

export default function OfflineBanner({
  offline,
  message,
}: {
  offline: boolean;
  message: string;
}) {
  const { mounted, state } = usePresence(offline, EXIT_MS);
  if (!mounted) return null;
  return (
    <Slip
      ink={color.amberInk}
      ground={color.amberBg}
      animation={
        state === "in"
          ? `softIn ${motion.duration.slow}ms ${motion.ease.enter} both`
          : `softIn ${EXIT_MS}ms ${motion.ease.exit} both reverse`
      }
    >
      {message}
    </Slip>
  );
}

/** A write that has exhausted its retries — the same quiet, standing slip, in
 *  the danger ink. */
export function SaveFailedPill({ message }: { message: string }) {
  return (
    <Slip ink={color.dangerInk} ground={color.dangerBg} pulse>
      {message}
    </Slip>
  );
}
