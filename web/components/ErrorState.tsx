"use client";

// The app's shared *failure* marks, the way `components/Pending.tsx` holds its
// shared *pending* ones. A surface that ended up with nothing renders
// `ErrorState`; a surface that got some of what it asked for and then lost the
// rest pins an `InlineError` under what landed.
//
// Both are presentational: they take resolved strings, never an `AtlasError`.
// Picking the copy is the caller's job, because the caller is the one that
// knows the language and the context (`lib/errorCopy.ts`).

import type { ReactNode } from "react";
import { useT } from "@/lib/i18n";
import Button from "@/components/ui/Button";
import { CompassRose } from "@/components/ui/Ornaments";
import { color, font, kicker as kickerStyle, motion, radius, type } from "@/lib/theme";

const STRINGS = {
  en: { tryAgain: "Try again" },
  "pt-BR": { tryAgain: "Tentar de novo" },
} as const;

/**
 * The full panel — a kicker, the sentence, and the way out. Used by the
 * error boundaries, `app/error.tsx`, and any phase that opened onto nothing.
 *
 * `onRetry` is the primary action and `secondary` is the escape hatch ("Back to
 * the map"), so a learner is never left on a dead screen with one button that
 * might not work twice.
 */
export function ErrorState({
  kicker,
  message,
  body,
  retryLabel,
  onRetry,
  secondary,
  compact,
}: {
  kicker?: string;
  message: string;
  /** A second, quieter line — what survived, what happens next. */
  body?: string;
  retryLabel?: string;
  onRetry?: () => void;
  secondary?: { label: string; onClick: () => void };
  /** Sits inside a sheet — a smaller headline than the full-screen state. */
  compact?: boolean;
}): ReactNode {
  const t = useT(STRINGS);
  return (
    <div
      role="alert"
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        textAlign: "center",
        justifyContent: "center",
        maxWidth: 480,
        // `compact` is the crashed-session fallback. It still fills the sheet
        // it replaced: hung at the corner with the map showing behind it, a
        // handled error read as a render failure.
        margin: "0 auto",
        padding: "64px 28px",
        minHeight: compact ? "70vh" : "88vh",
        animation: `fadeUp ${motion.duration.slow}ms ${motion.ease.enter} both`,
      }}
    >
      {!compact && (
        <div aria-hidden style={{ marginBottom: 26, opacity: 0.85 }}>
          <CompassRose size={52} />
        </div>
      )}
      {kicker && <div style={kickerStyle(11.5, "0.14em", color.dangerInk)}>{kicker}</div>}
      <div
        style={{
          ...(compact ? type.heading : type.title),
          color: color.ink,
          margin: "8px 0 10px",
          textWrap: "balance",
        }}
      >
        {message}
      </div>
      {body && (
        <div style={{ ...type.body, color: color.inkMuted, textWrap: "pretty" }}>
          {body}
        </div>
      )}
      {(onRetry || secondary) && (
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            justifyContent: "center",
            gap: 12,
            marginTop: 26,
          }}
        >
          {onRetry && (
            <Button full={false} onClick={onRetry}>
              {retryLabel ?? t.tryAgain}
            </Button>
          )}
          {secondary && (
            <Button full={false} variant="secondary" onClick={secondary.onClick}>
              {secondary.label}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * The compact form, for a failure *inside* content that is otherwise fine: the
 * tail of a reading pass that stopped halfway, an aside whose answer never
 * arrived. It sits in the flow and offers the same one tap back.
 */
export function InlineError({
  message,
  retryLabel,
  onRetry,
}: {
  message: string;
  retryLabel?: string;
  onRetry?: () => void;
}): ReactNode {
  const t = useT(STRINGS);
  return (
    <div
      role="alert"
      style={{
        display: "flex",
        alignItems: "center",
        flexWrap: "wrap",
        gap: 10,
        padding: "11px 16px",
        borderRadius: radius.control,
        background: color.dangerBg,
        border: "1px solid rgba(var(--danger-ink),.2)",
        color: color.dangerInk,
        ...type.note,
      }}
    >
      <span style={{ flex: 1, minWidth: 180 }}>{message}</span>
      {onRetry && (
        <button
          className="at-press"
          onClick={onRetry}
          style={{
            flexShrink: 0,
            padding: "7px 13px",
            borderRadius: radius.control,
            border: "1px solid rgba(var(--danger-ink),.3)",
            background: "transparent",
            color: color.dangerInk,
            fontFamily: font.caps,
            fontSize: 14,
            letterSpacing: "0.04em",
            cursor: "pointer",
          }}
        >
          {retryLabel ?? t.tryAgain}
        </button>
      )}
    </div>
  );
}
