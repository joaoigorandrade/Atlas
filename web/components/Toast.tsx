"use client";

import { color, elevation, font, kicker, motion, radius, type } from "@/lib/theme";
import { useEffect, useRef } from "react";
import { usePresence, type PresenceState } from "@/lib/motion";

/** How loud a toast is. `info` is the default and the old behaviour; `error`
 *  changes the colour, the ARIA politeness and the dwell — a failure the
 *  learner has to act on must not evaporate while they're reading it. */
export type ToastTone = "info" | "success" | "error";

export interface ToastData {
  /** Small label above the message — "Map updated" for re-plans, or what
   *  failed for an error. */
  kicker?: string;
  message: string;
  /** Bumped per call so a replacement toast replays its entrance. */
  seq: number;
  tone?: ToastTone;
  /** The one-tap recovery. Rendered as a button beside the message. */
  action?: { label: string; onClick: () => void };
  /** Stay until dismissed. Defaults true for `error`, false otherwise. */
  sticky?: boolean;
  dismissLabel?: string;
}

const EXIT_MS = motion.duration.base;

/** Sticky by default exactly when the learner may need to act on it. */
export const isSticky = (toast: ToastData): boolean =>
  toast.sticky ?? toast.tone === "error";

/**
 * Mount this permanently and hand it the current toast, or null. It owns its own
 * exit: `toast` going null starts the leave animation rather than deleting the
 * element mid-air.
 */
export default function Toast({
  toast,
  onDismiss,
}: {
  toast: ToastData | null;
  onDismiss?: () => void;
}) {
  const { mounted, state } = usePresence(Boolean(toast), EXIT_MS);
  // The exit renders after `toast` has already gone null, so the last real one
  // is held back for it.
  const last = useRef<ToastData | null>(toast);
  useEffect(() => {
    if (toast) last.current = toast;
  }, [toast]);

  const shown = toast ?? last.current;
  if (!mounted || !shown) return null;
  // Keyed on `seq` so a second toast replaces the first with a fresh entrance
  // rather than silently swapping its text.
  return <ToastBody key={shown.seq} toast={shown} state={state} onDismiss={onDismiss} />;
}

function ToastBody({
  toast,
  state,
  onDismiss,
}: {
  toast: ToastData;
  state: PresenceState;
  onDismiss?: () => void;
}) {
  const error = toast.tone === "error";
  const showDismiss = Boolean(onDismiss) && isSticky(toast);
  return (
    <div
      // An error interrupts; anything else waits its turn in the queue a screen
      // reader is already working through.
      role={error ? "alert" : "status"}
      aria-live={error ? "assertive" : "polite"}
      style={{
        position: "absolute",
        // Laid across the whole width and centred within it: hung from
        // `left: 50%` a toast can only ever grow to half the screen, which on
        // a phone was a column of one-word lines.
        left: 16,
        right: 16,
        bottom: "calc(24px + env(safe-area-inset-bottom))",
        display: "flex",
        justifyContent: "center",
        pointerEvents: "none",
        zIndex: 40,
      }}
    >
      <div
        style={{
          background: error ? color.dangerBg : color.ink,
          color: error ? color.dangerInk : color.accentInk,
          border: error ? `1px solid rgba(var(--danger-ink),.24)` : "none",
          maxWidth: 520,
          pointerEvents: "auto",
          padding: showDismiss || toast.action ? "13px 14px 13px 20px" : "13px 20px 14px",
          borderRadius: radius.card,
          ...type.note,
          fontSize: 15.5,
          boxShadow: elevation.float,
          animation:
            state === "in"
              ? `fadeUp ${motion.duration.slow}ms ${motion.ease.enter} both`
              : `fadeDown ${EXIT_MS}ms ${motion.ease.exit} both`,
          display: "flex",
          alignItems: "center",
          gap: 16,
        }}
      >
        <div style={{ flex: 1, minWidth: 0 }}>
          {toast.kicker && (
            <div
              style={{
                // The message's own ink, a step back from it.
                ...kicker(11, "0.1em", error ? color.dangerInk : "rgba(var(--card),.66)"),
                marginBottom: 2,
              }}
            >
              {toast.kicker}
            </div>
          )}
          {toast.message}
        </div>

        {toast.action && (
          <button
            className="at-press"
            onClick={toast.action.onClick}
            style={{
              flexShrink: 0,
              padding: "8px 14px",
              borderRadius: radius.control,
              border: error
                ? `1px solid rgba(var(--danger-ink),.3)`
                : `1px solid rgba(var(--card),.28)`,
              background: "transparent",
              color: error ? color.dangerInk : color.accentInk,
              fontFamily: font.caps,
              fontSize: 14.5,
              letterSpacing: "0.04em",
              cursor: "pointer",
            }}
          >
            {toast.action.label}
          </button>
        )}

        {showDismiss && (
          <button
            className="at-press"
            onClick={onDismiss}
            aria-label={toast.dismissLabel ?? "Dismiss"}
            style={{
              flexShrink: 0,
              width: 28,
              height: 28,
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              padding: 0,
              border: "none",
              borderRadius: radius.control,
              background: "transparent",
              color: error ? color.dangerInk : color.accentInk,
              opacity: 0.7,
              fontSize: 14,
              lineHeight: 1,
              cursor: "pointer",
            }}
          >
            ✕
          </button>
        )}
      </div>
    </div>
  );
}
