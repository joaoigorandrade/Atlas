"use client";

import { sectionName } from "./SpeakerButton";
import { BLUE, STRINGS } from "./shared";
import { SkeletonBars, StreamingText } from "@/components/Pending";
import {
  AltKey,
  ConsumeChunk,
  ConsumeModelBeat,
  altControls,
  lensNote,
} from "@/lib/curriculum";
import { useLanguage, useT } from "@/lib/i18n";
import { usePresence } from "@/lib/motion";
import { color, elevation, figures, kicker, motion, radius, type } from "@/lib/theme";
import { useEffect, useRef, useState } from "react";
import Button from "@/components/ui/Button";
import Rich from "@/components/Rich";

/** How long one beat holds the floor before the next reveals itself. Long
 *  enough to read a couple of sentences, short enough that nobody sits waiting
 *  — and skippable either way ("Next beat", "Show all"). */
const BEAT_MS = 3400;
const MODEL_EXIT_MS = motion.duration.fast;

/**
 * The model view: one lens, opened over the section it belongs to.
 *
 * The four controls used to swap the section's prose for a rewrite, which took
 * away the passage the learner was reading in the act of explaining it. This
 * opens on top instead — the section stays exactly where it was, under the
 * backdrop, and closing lands the learner back on the paragraph they left.
 *
 * Beats reveal one at a time rather than all at once, which is the point of a
 * *model* view: a mechanism read in sequence is a mechanism, read as a wall of
 * text it is prose. The cascade is on a timer, so it looks the same whether the
 * beats streamed in over ten seconds or came back cached in ten milliseconds.
 */
export function ModelView({
  open,
  lens,
  chunk,
  beats,
  streaming,
  onClose,
}: {
  /** False plays the leave animation; the dialog unmounts when it finishes. */
  open: boolean;
  lens: AltKey;
  chunk: ConsumeChunk;
  beats: ConsumeModelBeat[];
  streaming: boolean;
  onClose: () => void;
}) {
  const t = useT(STRINGS);
  const { language } = useLanguage();
  const label = new Map(altControls(language)).get(lens) ?? lens;
  const bodyRef = useRef<HTMLDivElement>(null);
  const { mounted, state } = usePresence(open, MODEL_EXIT_MS);

  // Beats on screen so far. Never runs ahead of what has actually arrived, so
  // the cascade and the stream share one counter.
  const [revealed, setRevealed] = useState(1);
  const shown = Math.min(revealed, beats.length);
  const done = shown >= beats.length && !streaming;

  useEffect(() => {
    if (revealed >= beats.length) return;
    const id = window.setTimeout(() => setRevealed((n) => n + 1), BEAT_MS);
    return () => window.clearTimeout(id);
  }, [revealed, beats.length]);

  // A revealed beat below the fold is a beat nobody sees — follow the cascade
  // down. `smooth` on the container, not the page: the reading behind must not
  // move.
  useEffect(() => {
    const el = bodyRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [shown]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  if (!mounted) return null;
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${label} — ${chunk.kicker}`}
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 60,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 24,
        background: "rgba(var(--shade),.52)",
        animation:
          state === "in"
            ? `softIn ${motion.duration.base}ms ${motion.ease.enter} both`
            : `softOut ${MODEL_EXIT_MS}ms ${motion.ease.exit} both`,
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: "min(680px, 100%)",
          maxHeight: "min(78vh, 720px)",
          display: "flex",
          flexDirection: "column",
          background: color.card,
          border: `1px solid ${color.hairlineStrong}`,
          borderRadius: radius.sheet,
          boxShadow: elevation.float,
          overflow: "hidden",
          animation:
            state === "in"
              ? `modelIn ${motion.duration.slow}ms ${motion.ease.enter} both`
              : `modelOut ${MODEL_EXIT_MS}ms ${motion.ease.exit} both`,
        }}
      >
        {/* Header — which lens, over which section */}
        <div
          style={{
            flex: "0 0 auto",
            display: "flex",
            alignItems: "flex-start",
            gap: 16,
            padding: "24px 28px 18px",
            borderBottom: `1px solid ${color.hairline}`,
          }}
        >
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={kicker(11.5, "0.12em")}>{sectionName(chunk.kicker)}</div>
            <div style={{ ...type.title, marginTop: 5 }}>{label}</div>
            <div style={{ ...type.body, lineHeight: 1.45, color: color.inkMuted }}>
              {lensNote(lens, language)}
            </div>
          </div>
          <button
            className="at-press"
            type="button"
            autoFocus
            onClick={onClose}
            aria-label={t.modelClose}
            title={t.modelClose}
            style={{
              flex: "0 0 auto",
              width: 32,
              height: 32,
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              padding: 0,
              borderRadius: "50%",
              border: "none",
              background: "rgba(var(--ink),.06)",
              color: color.inkMuted,
              fontSize: 18,
              lineHeight: 1,
              cursor: "pointer",
            }}
          >
            ×
          </button>
        </div>

        {/* The beats, on their rail */}
        <div ref={bodyRef} style={{ flex: 1, overflowY: "auto", padding: "24px 28px" }}>
          {beats.length === 0 && !streaming ? (
            // Nothing landed and nothing is coming: the generation failed and
            // was already toasted. Say so here rather than leaving a skeleton
            // pulsing at a learner forever.
            <div style={{ ...type.body, color: color.inkMuted }}>{t.modelEmpty}</div>
          ) : beats.length === 0 ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <div
                role="status"
                style={{
                  ...type.note,
                  fontStyle: "italic",
                  color: color.inkFaint,
                  marginBottom: 4,
                }}
              >
                {t.modelOpening}
              </div>
              <SkeletonBars widths={[150, "92%", "84%"]} heights={[12, 15, 15]} />
            </div>
          ) : (
            beats.slice(0, shown).map((beat, i) => (
              <div
                key={i}
                style={{
                  display: "flex",
                  gap: 16,
                  paddingBottom: i === shown - 1 ? 0 : 22,
                  animation: "fadeUp .45s both",
                }}
              >
                {/* Rail: a filled dot per beat, the thread between them drawn
                    only as far as the walkthrough has actually got. */}
                <div
                  style={{
                    flex: "0 0 auto",
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    width: 10,
                  }}
                >
                  <span
                    style={{
                      width: 7,
                      height: 7,
                      transform: "rotate(45deg)",
                      margin: "8px 0 6px",
                      background: BLUE,
                    }}
                  />
                  {i < shown - 1 && (
                    <span
                      style={{
                        flex: 1,
                        width: 1,
                        background: color.hairlineStrong,
                      }}
                    />
                  )}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ ...type.body, lineHeight: 1.35, fontWeight: 600 }}>
                    <Rich text={beat.label} />
                  </div>
                  <div style={{ ...type.body, fontSize: 18, textWrap: "pretty" }}>
                    {/* The newest beat is still being written — its words land
                        as they are decoded, with the nib at the end. */}
                    {streaming && i === beats.length - 1 ? (
                      <StreamingText text={beat.text} writing />
                    ) : (
                      <Rich text={beat.text} />
                    )}
                  </div>
                </div>
              </div>
            ))
          )}

          {/* Caught up to the writer. */}
          {beats.length > 0 && streaming && shown >= beats.length && (
            <div
              style={{
                marginTop: 18,
                paddingLeft: 26,
                ...type.note,
                fontStyle: "italic",
                color: color.inkFaint,
              }}
            >
              {t.modelWriting}
            </div>
          )}
        </div>

        {/* Footer — the count, the skip, and the way back to the reading */}
        <div
          style={{
            flex: "0 0 auto",
            display: "flex",
            alignItems: "center",
            gap: 12,
            minHeight: 62,
            padding: "11px 20px 11px 28px",
            borderTop: `1px solid ${color.hairline}`,
          }}
        >
          {beats.length > 0 && (
            <span style={{ ...type.note, ...figures, color: color.inkFaint }}>
              {t.modelBeat(shown, beats.length)}
            </span>
          )}
          <div style={{ flex: 1 }} />
          {shown < beats.length && (
            <>
              <Button variant="quiet" onClick={() => setRevealed(beats.length)}>
                {t.modelRevealAll}
              </Button>
              <Button
                variant="secondary"
                full={false}
                accent={color.ink}
                onClick={() => setRevealed((n) => n + 1)}
                style={{ padding: "9px 15px", fontSize: 14.5 }}
              >
                {t.modelNext}
              </Button>
            </>
          )}
          {done && (
            <Button
              full={false}
              onClick={onClose}
              style={{ padding: "10px 17px", fontSize: 14.5 }}
            >
              {t.modelBack}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
