"use client";

import { Fragment } from "react";
import type { AltKey, ConsumeChunk } from "@/lib/curriculum";
import type { SpeakRange } from "@/lib/rich";
import { color, elevation, font, kicker, radius, transition, type } from "@/lib/theme";
import { useT } from "@/lib/i18n";
import Rich from "@/components/Rich";
import { STRINGS, type ConsumeSession } from "./shared";
import { Figure } from "./Figure";
import { sectionName } from "./SpeakerButton";
import { WorkedExample } from "./WorkedExample";
import { PassagePanel } from "./PassagePanel";
import { LensBar } from "./LensBar";
import type { AskHint } from "./useAskHint";

interface SectionMaterialProps {
  chunk: ConsumeChunk;
  session: Pick<ConsumeSession, "passage" | "preferred">;
  /** The lens last opened over this section, or null. */
  lens: AltKey | null;
  /** Where read-aloud is on this section: paragraph index and word range, or
   *  null when it is not this section being read. */
  speaking: { index: number; word: SpeakRange | null } | null;
  askHint: AskHint | null;
  onClearAskHint: () => void;
  onOpenPassage: (chunkId: string, selection: string) => void;
  onAskPassage: (question: string) => void;
  onClosePassage: () => void;
  onOpenModel: (chunk: ConsumeChunk, lens: AltKey) => void;
}

/** A section's material — dual-coded, and on screen from the start: the prose,
 *  its worked example, takeaway, the lenses and the ask panel, with the figure
 *  in the margin beside them. */
export function SectionMaterial({
  chunk: c,
  session,
  lens,
  speaking,
  askHint,
  onClearAskHint,
  onOpenPassage,
  onAskPassage,
  onClosePassage,
  onOpenModel,
}: SectionMaterialProps) {
  const t = useT(STRINGS);
  // The prose stays put. A lens opens *over* it — the passage a learner is
  // mid-way through is the last thing that should disappear when they ask for
  // help with it.
  const paragraphs = c.body;
  const figure = c.figure && (
    <div className="ses-figure">
      <figure style={{ margin: 0 }}>
        <Figure
          id={c.id}
          figure={c.figure}
          caption={c.diagram ?? sectionName(c.kicker)}
        />
        {c.diagram && (
          <figcaption
            style={{
              ...type.note,
              marginTop: 11,
              fontStyle: "italic",
              textAlign: "center",
              textWrap: "balance",
              color: color.inkMuted,
            }}
          >
            {c.diagram}
          </figcaption>
        )}
      </figure>
    </div>
  );

  return (
    <div data-chunk-id={c.id} style={{ position: "relative" }}>
      {askHint?.chunkId === c.id && (
        <span
          style={{
            position: "absolute",
            left: askHint.x,
            top: askHint.y - 42,
            transform: "translateX(-50%)",
            zIndex: 5,
          }}
        >
          <button
            className="at-press"
            onClick={() => {
              const text = askHint.text;
              window.getSelection()?.removeAllRanges();
              onClearAskHint();
              onOpenPassage(c.id, text);
            }}
            style={{
              padding: "8px 14px",
              borderRadius: radius.control,
              border: "none",
              background: color.ink,
              color: color.paper,
              fontSize: 14,
              fontFamily: font.caps,
              letterSpacing: "0.04em",
              cursor: "pointer",
              boxShadow: elevation.float,
              whiteSpace: "nowrap",
            }}
          >
            {t.askFloating}
          </button>
        </span>
      )}

      {/* The prose itself. It is always the section's own — a lens opens over
          it, never in place of it — so the read-aloud highlight tracks these
          paragraphs directly: prose paragraphs lead the spoken segments, and
          the reading index maps straight onto them. */}
      {paragraphs.map((para, pi) => {
        const spokenNow = speaking !== null && speaking.index === pi;
        return (
          <Fragment key={pi}>
            <p
              // A section opens on a rubricated initial, where it has the length
              // to hold one and a letter to cut it from.
              className={
                pi === 0 && /^\p{L}[\s\S]{159}/u.test(para) ? "at-dropcap" : undefined
              }
              style={{
                fontFamily: font.serif,
                fontSize: "clamp(18px, 1.4vw, 20px)",
                lineHeight: 1.62,
                textWrap: "pretty",
                hangingPunctuation: "first last",
                margin: "0 -10px 0.72em",
                padding: "2px 10px",
                borderRadius: radius.control,
                background: spokenNow ? color.accentBg : "transparent",
                transition: transition("background"),
                color: color.ink,
              }}
            >
              {/* Two scales of highlight, because they answer two questions: the
                paragraph wash says where the voice is on the page, the word
                mark says where it is in the sentence. The word range is an
                offset into `spokenText(para)` — the same strip `Rich` renders
                through — so it needs no mapping here. */}
              <Rich text={para} speak={spokenNow ? speaking.word : null} />
            </p>
            {/* In the column, a figure is met once the prose has begun; on a wide
              screen it hangs in the margin from the section's first line. */}
            {pi === 0 && figure}
          </Fragment>
        );
      })}

      <WorkedExample example={c.example} />

      {/* The one line to carry out, set as a book sets an epigram. */}
      <div
        style={{
          margin: "34px 0 26px",
          padding: "20px 0 22px",
          borderTop: `1px solid ${color.hairlineStrong}`,
          borderBottom: `1px solid ${color.hairlineStrong}`,
          textAlign: "center",
        }}
      >
        <div style={{ ...kicker(11.5, "0.12em"), marginBottom: 7 }}>{t.takeaway}</div>
        <div
          style={{
            fontFamily: font.serif,
            fontStyle: "italic",
            fontSize: "clamp(20px, 1.7vw, 23px)",
            lineHeight: 1.4,
            textWrap: "balance",
          }}
        >
          <Rich text={c.takeaway} />
        </div>
      </div>

      <LensBar
        chunk={c}
        used={lens}
        preferred={session.preferred}
        onOpenModel={onOpenModel}
        onAsk={() => onOpenPassage(c.id, "")}
      />

      {/* Where to go next on this, not a citation of the prose above — the app
          can't verify a source, and dressing a model-written reference as one
          buys trust it hasn't earned. Absent when the model had no work it was
          confident exists: an omitted line beats an invented title. */}
      {c.cite && (
        <div style={{ ...type.note, color: color.inkFaint, marginTop: 14 }}>
          {t.furtherReading} <Rich text={c.cite} />
        </div>
      )}

      {/* Ask about this — the learner's own question about the passage they
          highlighted, answered against this section. */}
      {session.passage?.chunkId === c.id && (
        <PassagePanel
          ask={session.passage}
          suggestion={c.ask}
          onAsk={onAskPassage}
          onClose={onClosePassage}
        />
      )}
    </div>
  );
}
