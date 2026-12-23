"use client";

// The welcome screen's one field for *what*: the topic, and a source to ground
// it — dropped, pasted or browsed, in either mode (the map prompt reads the
// outline for a glance map too). Enter builds; Shift+Enter breaks the line.
// While the field is empty, a few starting points sit under it.

import { useRef, useState, type CSSProperties } from "react";
import type { OutlineUpload } from "@/components/atlas/outlineUpload";
import { InkDots } from "@/components/Pending";
import { color, font, kicker, alpha, elevation, radius } from "@/lib/theme";
import { useT } from "@/lib/i18n";

const STRINGS = {
  en: {
    placeholder: "A topic, a question, a thing you keep hearing about…",
    attach: "Add a source",
    attachHint: "PDF or outline — drop or paste it here",
    dropHere: "Drop it — the map will follow this source",
    replace: "replace",
    try: "Try",
    examples: [
      "How vaccines train the immune system",
      "Bayesian thinking",
      "The fall of the Roman Republic",
      "Music theory for guitarists",
    ],
  },
  "pt-BR": {
    placeholder: "Um tema, uma pergunta, algo de que você sempre ouve falar…",
    attach: "Adicionar fonte",
    attachHint: "PDF ou ementa — solte ou cole aqui",
    dropHere: "Solte — o mapa vai seguir essa fonte",
    replace: "trocar",
    try: "Experimente",
    examples: [
      "Como as vacinas treinam o sistema imune",
      "Pensamento bayesiano",
      "A queda da República Romana",
      "Teoria musical para violonistas",
    ],
  },
} as const;

/** A quiet control in the field's footer, in the engraved capitals every other
 *  control is set in. */
const attachButton: CSSProperties = {
  background: "none",
  border: "none",
  borderRadius: radius.control,
  padding: "5px 8px",
  margin: "0 -8px",
  cursor: "pointer",
  fontFamily: font.caps,
  fontSize: 14.5,
  letterSpacing: "0.04em",
  color: color.accent,
};

const idea: CSSProperties = {
  background: "transparent",
  border: `1px solid ${color.hairlineStrong}`,
  borderRadius: radius.pill,
  padding: "5px 13px 6px",
  cursor: "pointer",
  fontFamily: font.serif,
  fontSize: 14.5,
  fontSizeAdjust: "inherit",
  lineHeight: 1.25,
  color: color.inkSoft,
};

export default function TopicComposer({
  label,
  topic,
  onTopic,
  upload,
}: {
  label: string;
  topic: string;
  onTopic: (topic: string) => void;
  upload: OutlineUpload;
}) {
  const t = useT(STRINGS);
  const [dragging, setDragging] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const { uploadNote, onOutlineFile, outline } = upload;
  const busy = uploadNote !== null && outline === null;
  const browse = () => fileRef.current?.click();

  return (
    <>
      <div
        className="at-composer"
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          const file = e.dataTransfer.files?.[0];
          if (file) onOutlineFile(file);
        }}
        style={{
          position: "relative",
          background: color.field,
          border: `1px ${dragging ? "dashed" : "solid"} ${dragging ? color.accent : color.hairlineStrong}`,
          borderRadius: radius.control + 1,
          boxShadow: elevation.well,
        }}
      >
        <textarea
          className="at-field"
          data-testid="field-topic"
          aria-label={label}
          autoFocus
          // The placeholder is three lines on a phone; two cut it mid-word.
          rows={3}
          enterKeyHint="go"
          value={topic}
          onChange={(e) => onTopic(e.target.value)}
          onPaste={(e) => {
            // A copied file pastes as a source; plain text still pastes as the topic.
            const file = e.clipboardData.files?.[0];
            if (!file) return;
            e.preventDefault();
            onOutlineFile(file);
          }}
          onKeyDown={(e) => {
            if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
            e.preventDefault();
            e.currentTarget.form?.requestSubmit();
          }}
          placeholder={t.placeholder}
          style={{
            display: "block",
            width: "100%",
            border: "none",
            background: "transparent",
            resize: "none",
            outline: "none",
            fontFamily: font.serif,
            fontSize: "clamp(18px, 5vw, 22px)",
            lineHeight: 1.4,
            color: color.ink,
            padding: "17px 20px 8px",
          }}
        />
        <div
          style={{
            display: "flex",
            alignItems: "center",
            columnGap: 18,
            flexWrap: "wrap",
            padding: "7px 20px 9px",
            borderTop: `1px solid ${color.hairline}`,
            fontSize: 14,
            color: color.inkFaint,
          }}
        >
          {uploadNote ? (
            <>
              <span
                data-testid="source-note"
                style={{
                  color: color.accent,
                  background: color.accentBg,
                  borderRadius: radius.control - 1,
                  padding: "3px 9px",
                  animation: busy ? "breathe 2s ease-in-out infinite" : undefined,
                }}
              >
                {uploadNote}
              </span>
              {busy ? (
                <InkDots size={3.5} tone={color.accent} />
              ) : (
                <button
                  type="button"
                  className="at-press"
                  onClick={browse}
                  style={attachButton}
                >
                  {t.replace}
                </button>
              )}
            </>
          ) : (
            <>
              <button
                type="button"
                className="at-press"
                data-testid="action-attach-source"
                onClick={browse}
                style={attachButton}
              >
                + {t.attach}
              </button>
              <span>{t.attachHint}</span>
            </>
          )}
          <input
            ref={fileRef}
            type="file"
            accept=".pdf,.txt,.md,text/plain,application/pdf"
            style={{ display: "none" }}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onOutlineFile(file);
              e.target.value = "";
            }}
          />
        </div>
        {dragging && (
          <div
            aria-hidden
            style={{
              position: "absolute",
              inset: 0,
              display: "grid",
              placeItems: "center",
              background: `${alpha(color.accentBg, 93)}`,
              color: color.accent,
              fontFamily: font.display,
              fontStyle: "italic",
              fontSize: 19,
              pointerEvents: "none",
            }}
          >
            {t.dropHere}
          </div>
        )}
      </div>

      {!topic.trim() && (
        <div
          className="at-stagger"
          style={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            gap: 8,
            marginTop: 16,
          }}
        >
          <span style={{ ...kicker(11, "0.16em"), marginRight: 4 }}>{t.try}</span>
          {t.examples.map((example) => (
            <button
              key={example}
              type="button"
              className="at-press at-idea"
              onClick={() => onTopic(example)}
              style={idea}
            >
              {example}
            </button>
          ))}
        </div>
      )}
    </>
  );
}
