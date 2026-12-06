"use client";

import type { AltKey, ConsumeChunk } from "@/lib/curriculum";
import type { SpeakRange } from "@/lib/rich";
import { color, font, transition, small } from "@/lib/theme";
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
 *  pinned beside them. */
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
  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: c.figure ? "1fr 300px" : "1fr",
        gap: 30,
        alignItems: "start",
      }}
    >
      <div data-chunk-id={c.id} style={{ position: "relative" }}>
        {askHint?.chunkId === c.id && (
          <button
            className="at-press"
            onClick={() => {
              const text = askHint.text;
              window.getSelection()?.removeAllRanges();
              onClearAskHint();
              onOpenPassage(c.id, text);
            }}
            style={{
              position: "absolute",
              left: askHint.x,
              top: askHint.y - 34,
              transform: "translateX(-50%)",
              zIndex: 5,
              padding: "6px 12px",
              borderRadius: 3,
              border: "none",
              background: color.accent,
              color: color.accentInk,
              fontSize: 12.5,
              fontFamily: font.caps,
              letterSpacing: "0.06em",
              cursor: "pointer",
              boxShadow: "0 6px 16px rgba(0,0,0,0.18)",
              whiteSpace: "nowrap",
            }}
          >
            {t.askFloating}
          </button>
        )}
        {/* The prose itself. It is always the section's own — a
                        lens opens over it, never in place of it — so the
                        read-aloud highlight tracks these paragraphs directly. */}
        {paragraphs.map((para, pi) => {
          // Prose paragraphs lead the spoken segments, so the
          // reading index maps straight onto them.
          const spokenNow = speaking !== null && speaking.index === pi;
          return (
            <p
              key={pi}
              // A reading opens on a rubricated initial.
              className={pi === 0 ? "at-dropcap" : undefined}
              style={{
                fontFamily: font.serif,
                fontSize: 19,
                lineHeight: 1.68,
                margin: "0 -8px 18px",
                padding: "2px 8px",
                borderRadius: 2,
                background: spokenNow ? color.accentBg : "transparent",
                transition: transition("background"),
                color: color.ink,
              }}
            >
              {/* Two scales of highlight, because they answer two
                              questions: the paragraph wash says where the voice
                              is on the page, the word mark says where it is in
                              the sentence. The word range is an offset into
                              `spokenText(para)` — the same strip `Rich` renders
                              through — so it needs no mapping here. */}
              <Rich text={para} speak={spokenNow ? speaking.word : null} />
            </p>
          );
        })}

        <WorkedExample example={c.example} />

        <div
          className="at-side-label"
          style={{
            marginTop: 22,
            display: "flex",
            gap: 12,
            alignItems: "baseline",
            background: color.accentBg,
            border: "1px solid rgba(var(--accent),.18)",
            borderRadius: 3,
            padding: "13px 16px",
          }}
        >
          <span
            style={{
              flex: "0 0 auto",
              fontFamily: font.mono,
              fontSize: small(9.5),
              letterSpacing: "0.12em",
              textTransform: "uppercase",
              color: color.accent,
            }}
          >
            {t.takeaway}
          </span>
          <span
            style={{
              fontFamily: font.serif,
              fontSize: 16.5,
              lineHeight: 1.5,
              color: color.ink,
            }}
          >
            <Rich text={c.takeaway} />
          </span>
        </div>

        {/* Where to go next on this, not a citation of the prose
                        above — the app can't verify a source, and dressing a
                        model-written reference as one buys trust it hasn't
                        earned. Named as what it is. */}
        <div
          className="at-side-label"
          style={{
            display: "flex",
            alignItems: "baseline",
            gap: 12,
            flexWrap: "wrap",
            margin: "14px 0",
          }}
        >
          {/* Absent when the model had no work it was confident
                          exists — an omitted line beats an invented title. */}
          {c.cite ? (
            <span style={{ fontSize: small(11), color: color.inkFaint }}>
              {t.furtherReading} · {c.cite}
            </span>
          ) : null}
          <div style={{ flex: 1 }} />
          {/* The keyboard path to the same panel the highlight
                          gesture opens — selecting text is a pointer move. */}
          <button
            className="at-press"
            onClick={() => onOpenPassage(c.id, "")}
            style={{
              background: "none",
              border: "none",
              padding: 0,
              fontFamily: "inherit",
              fontSize: 12,
              color: color.accent,
              cursor: "pointer",
            }}
          >
            {t.askSection}
          </button>
        </div>

        <LensBar
          chunk={c}
          used={lens}
          preferred={session.preferred}
          onOpenModel={onOpenModel}
        />

        {/* Ask about this — the learner's own question about the
                        passage they highlighted, answered against this
                        section. */}
        {session.passage?.chunkId === c.id && (
          <PassagePanel
            ask={session.passage}
            suggestion={c.ask}
            onAsk={onAskPassage}
            onClose={onClosePassage}
          />
        )}
      </div>
      {c.figure && (
        <div style={{ position: "sticky", top: 12 }}>
          <Figure
            id={c.id}
            figure={c.figure}
            caption={c.diagram ?? sectionName(c.kicker)}
          />
          <div
            style={{
              marginTop: 9,
              fontFamily: font.mono,
              fontSize: small(10.5),
              lineHeight: 1.45,
              color: color.inkFaint,
            }}
          >
            {t.diagramLabel} {c.diagram}
          </div>
        </div>
      )}
    </div>
  );
}
