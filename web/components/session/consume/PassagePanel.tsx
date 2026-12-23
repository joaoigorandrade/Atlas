"use client";

import { PassageAsk, STRINGS } from "./shared";
import { InlineError } from "@/components/ErrorState";
import { InkDots, StreamingText } from "@/components/Pending";
import { useT } from "@/lib/i18n";
import { color, kicker, type } from "@/lib/theme";
import { useEffect, useRef, useState } from "react";
import Composer from "@/components/session/parts/Composer";
import Plate from "@/components/ui/Plate";
import Rich from "@/components/Rich";

export function PassagePanel({
  ask,
  suggestion,
  onAsk,
  onClose,
}: {
  ask: PassageAsk;
  /** The model's pre-written question for this section — the "not sure what to
   *  ask?" seed, which is all `chunk.ask` was ever able to be. */
  suggestion: string;
  onAsk: (question: string) => void;
  onClose: () => void;
}) {
  const t = useT(STRINGS);
  const [draft, setDraft] = useState("");
  const boxRef = useRef<HTMLTextAreaElement | null>(null);
  const composing = ask.status === "composing";

  useEffect(() => {
    if (composing) boxRef.current?.focus();
  }, [composing]);

  const submit = () => {
    if (!composing) return;
    onAsk(draft.trim());
  };

  return (
    <Plate
      raised={composing}
      style={{ marginTop: 22, padding: "18px 20px 20px", animation: "fadeUp .3s both" }}
    >
      <div style={{ display: "flex", alignItems: "baseline", gap: 12, marginBottom: 10 }}>
        <span style={kicker(11.5, "0.1em")}>
          {ask.selection ? t.askAbout : t.askWholeSection}
        </span>
        <div style={{ flex: 1 }} />
        <button className="at-press ses-link" onClick={onClose}>
          {t.askClose}
        </button>
      </div>

      {ask.selection && (
        <blockquote
          style={{
            ...type.body,
            fontSize: 16.5,
            lineHeight: 1.5,
            color: color.inkSoft,
            fontStyle: "italic",
            margin: "0 0 14px",
            paddingLeft: 14,
            borderLeft: `2px solid ${color.hairlineStrong}`,
            // A long highlight must not push the answer off the screen.
            maxHeight: 104,
            overflowY: "auto",
          }}
        >
          “{ask.selection}”
        </blockquote>
      )}

      {composing ? (
        <>
          <Composer
            value={draft}
            onChange={setDraft}
            fieldRef={boxRef}
            fieldTestId="field-ask"
            rows={2}
            placeholder={t.askPlaceholder}
            // Nothing typed is still a question: "explain this".
            submit={{
              label: draft.trim() ? t.askSubmit : t.askExplain,
              onSubmit: submit,
              ready: true,
              testId: "action-ask",
            }}
          />
          {suggestion && !draft.trim() && (
            <button
              className="at-press ses-link"
              onClick={() => setDraft(suggestion)}
              style={{ marginTop: 12 }}
            >
              {t.askSuggested} <em>{suggestion}</em>
            </button>
          )}
        </>
      ) : (
        <>
          {ask.question && (
            <div style={{ ...type.body, color: color.inkMuted, marginBottom: 10 }}>
              <Rich text={ask.question} />
            </div>
          )}
          {ask.parts.map((p, i) => (
            <p
              key={i}
              style={{
                ...type.body,
                textWrap: "pretty",
                margin: i === ask.parts.length - 1 ? 0 : "0 0 12px",
              }}
            >
              {/* The answer arrives word by word; the nib sits at the end of
                  the paragraph being written, never on the ones behind it. */}
              {ask.status === "asking" && i === ask.parts.length - 1 ? (
                <StreamingText text={p} writing />
              ) : (
                <Rich text={p} />
              )}
            </p>
          ))}
          {ask.status === "asking" && ask.parts.length === 0 && (
            <div
              role="status"
              style={{ ...type.note, fontStyle: "italic", color: color.inkFaint }}
            >
              <InkDots size={4} /> {t.askThinking}
            </div>
          )}
          {ask.status === "error" && (
            // The retry re-asks the same question — the learner shouldn't have
            // to re-type it because the network dropped.
            <InlineError
              message={t.askFailed}
              retryLabel={t.askRetry}
              onRetry={onAsk ? () => onAsk(ask.question) : undefined}
            />
          )}
        </>
      )}
    </Plate>
  );
}
