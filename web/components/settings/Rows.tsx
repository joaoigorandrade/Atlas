"use client";

// The quiet list the profile and the settings are both made of: a named group,
// one plate, and rows cut from it by hairlines — words on the left, whatever
// answers them on the right.

import type { ReactNode } from "react";
import { pressable } from "@/components/ui/Button";
import { plateStyle } from "@/components/ui/Plate";
import SwitchMark from "@/components/ui/SwitchMark";
import { color, font, kicker, type } from "@/lib/theme";

export function Group({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <section style={{ marginBottom: 32 }}>
      {title && (
        <h2
          style={{
            ...kicker(12, "0.1em", color.inkMuted),
            fontWeight: 400,
            margin: "0 0 10px 2px",
          }}
        >
          {title}
        </h2>
      )}
      <div style={{ ...plateStyle, overflow: "hidden" }}>{children}</div>
    </section>
  );
}

const rowStyle = {
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: 24,
  width: "100%",
  minHeight: 62,
  padding: "13px 22px 14px",
  textAlign: "left",
  // A button drops the page's size correction, and its words came out smaller
  // than the row beside it.
  fontSizeAdjust: "inherit",
  color: color.ink,
  background: "transparent",
  border: "none",
  // Every row draws its own top rule; the plate's border covers the first.
  boxShadow: `0 -1px 0 ${color.hairline}`,
} as const;

function Words({
  label,
  hint,
  ink,
}: {
  label: ReactNode;
  hint?: ReactNode;
  ink?: string;
}) {
  return (
    <span style={{ display: "block", minWidth: 0, flex: "1 1 auto" }}>
      <span
        style={{
          display: "block",
          fontFamily: font.serif,
          fontSize: 17,
          lineHeight: 1.35,
          color: ink,
        }}
      >
        {label}
      </span>
      {hint && (
        <span
          style={{
            ...type.note,
            display: "block",
            color: color.inkMuted,
            marginTop: 1,
            textWrap: "pretty",
          }}
        >
          {hint}
        </span>
      )}
    </span>
  );
}

/** A setting: its words, and the control that changes it. */
export function Setting({
  label,
  hint,
  stacked,
  children,
}: {
  label: string;
  hint?: string;
  /** The control takes the row under the words (a text field). */
  stacked?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      className="at-setting"
      style={{
        ...rowStyle,
        ...(stacked && { flexDirection: "column", alignItems: "stretch", gap: 10 }),
      }}
    >
      <Words label={label} hint={hint} />
      {children}
    </div>
  );
}

/** An on/off setting: the whole row is the switch. */
export function Toggle({
  on,
  label,
  hint,
  disabled = false,
  onToggle,
}: {
  on: boolean;
  label: string;
  hint?: string;
  disabled?: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on && !disabled}
      className="at-row"
      onClick={onToggle}
      disabled={disabled}
      style={{ ...rowStyle, cursor: disabled ? "default" : "pointer" }}
    >
      <Words label={label} hint={hint} ink={disabled ? color.inkMuted : undefined} />
      <span style={{ display: "flex", opacity: disabled ? 0.45 : 1 }}>
        <SwitchMark on={on && !disabled} />
      </span>
    </button>
  );
}

/** A row that goes somewhere or does something. */
export function Go({
  label,
  hint,
  mark = "→",
  ink,
  href,
  onPress,
}: {
  label: string;
  hint?: ReactNode;
  mark?: string;
  ink?: string;
  href?: string;
  onPress?: () => void;
}) {
  const body = (
    <>
      <Words label={label} hint={hint} ink={ink} />
      <span className="at-row-arrow" aria-hidden style={{ color: ink ?? color.inkFaint }}>
        {mark}
      </span>
    </>
  );
  const style = { ...rowStyle, cursor: "pointer" } as const;
  return href ? (
    <a className="at-row" href={href} style={style}>
      {body}
    </a>
  ) : (
    <div className="at-row" {...pressable(onPress ?? (() => {}))} style={style}>
      {body}
    </div>
  );
}
