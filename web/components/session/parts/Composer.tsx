"use client";

// Where a learner answers — the one box every phase writes in. The field, the
// mic and the way to hand it in are a single well in the page: three controls
// in three rows made the answer look like a form.
//
// It grows with the answer. `pad` swaps the field for something else to answer
// on (Perform's drawing sheet) under the same foot.

import { useLayoutEffect, useRef, type ReactNode, type RefObject } from "react";
import { MicButton } from "@/components/VoiceInput";
import { InkDots } from "@/components/Pending";
import Button from "@/components/ui/Button";
import KbdHint from "@/components/ui/KbdHint";

export default function Composer({
  value,
  onChange,
  placeholder,
  label,
  rows = 3,
  busy = false,
  busyLabel,
  submit,
  hint,
  fieldRef,
  fieldTestId = "field-answer",
  aside,
  pad,
}: {
  value: string;
  onChange: (next: string) => void;
  placeholder: string;
  /** The field's name for a screen reader; the placeholder otherwise. */
  label?: string;
  /** How tall it stands empty. */
  rows?: number;
  busy?: boolean;
  /** Shown on the button while the answer is being read. */
  busyLabel?: string;
  /** The way to hand it in. Absent where something else does (a review card). */
  submit?: {
    label: string;
    onSubmit: () => void;
    /** Something to hand in. Default: the field isn't blank. */
    ready?: boolean;
    testId?: string;
  };
  hint?: string;
  fieldRef?: RefObject<HTMLTextAreaElement | null>;
  fieldTestId?: string;
  /** A quiet control beside the mic. */
  aside?: ReactNode;
  pad?: ReactNode;
}) {
  const own = useRef<HTMLTextAreaElement>(null);
  const field = fieldRef ?? own;
  const ready = !busy && (submit?.ready ?? !!value.trim());

  // `field-sizing: content` grows the box where the browser has it; this is
  // the same for one that doesn't.
  useLayoutEffect(() => {
    const el = field.current;
    if (!el || CSS.supports("field-sizing", "content")) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [value, field, pad]);

  return (
    <div
      className="ses-composer"
      data-busy={busy || undefined}
      data-tall={rows > 5 || undefined}
      data-inline={!submit || undefined}
    >
      {pad ?? (
        <textarea
          ref={field}
          className="ses-composer-field"
          data-testid={fieldTestId}
          aria-label={label ?? placeholder}
          value={value}
          disabled={busy}
          rows={rows}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "Enter" || !(e.metaKey || e.ctrlKey) || !submit) return;
            e.preventDefault();
            if (ready) submit.onSubmit();
          }}
          placeholder={busy ? (busyLabel ?? placeholder) : placeholder}
          style={{ minHeight: `calc(${rows * 1.55}em + 26px)` }}
        />
      )}
      <div className="ses-composer-foot">
        {!pad && <MicButton value={value} onChange={onChange} disabled={busy} />}
        {aside}
        {submit && <span style={{ flex: 1 }} />}
        {hint && ready && <KbdHint>{hint}</KbdHint>}
        {submit && (
          <Button
            type="button"
            data-testid={submit.testId ?? "action-submit"}
            full={false}
            disabled={!ready}
            onClick={submit.onSubmit}
            style={{ padding: "10px 15px", fontSize: 14.5, whiteSpace: "nowrap" }}
          >
            {busy ? (
              <>
                <InkDots size={3.5} /> {busyLabel}
              </>
            ) : (
              submit.label
            )}
          </Button>
        )}
      </div>
    </div>
  );
}
