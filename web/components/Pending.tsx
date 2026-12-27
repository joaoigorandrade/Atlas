"use client";

import { color, motion } from "@/lib/theme";
import { useReducedMotion } from "@/lib/motion";
import Rich from "@/components/Rich";

/**
 * The app's inline loading mark: a compass needle seeking north in its ring.
 * Sits in buttons and captions wherever work is in flight — the small cousin
 * of the compass rose on the boot screen (components/Engravings.tsx).
 */
export function InkDots({
  size = 4,
  tone = color.inkGhost,
}: {
  size?: number;
  tone?: string;
}) {
  const box = size * 3.5;
  return (
    <svg
      aria-hidden
      width={box}
      height={box}
      viewBox="0 0 20 20"
      style={{ display: "inline-block", verticalAlign: "middle" }}
    >
      <circle cx={10} cy={10} r={8.6} fill="none" stroke={tone} strokeWidth={1.1} />
      <g
        style={{
          transformOrigin: "10px 10px",
          animation: "needleSeek 1.8s ease-out infinite both",
        }}
      >
        <path d="M10 3L12 10H8Z" fill={tone} />
        <path d="M10 17L12 10H8Z" fill="none" stroke={tone} strokeWidth={0.9} />
      </g>
    </svg>
  );
}

/** What has been written so far less a formula still being written: half of
 *  one is raw LaTeX, not something to read. */
export const closedMath = (text: string) =>
  text.replace(/\\(?:\((?![\s\S]*\\\))|\[(?![\s\S]*\\\]))[\s\S]*$/, "");

/**
 * Prose arriving token by token: what has been written so far, with a blinking
 * nib after it — and the ink dots while it is still empty, since a lone caret
 * on a blank line doesn't read as "working".
 *
 * Every surface that renders a streamed answer uses this, so "still writing"
 * looks the same in the tutor's bubble, the teach-back and the passage aside.
 */
export function StreamingText({
  text,
  writing,
  size = 4,
}: {
  text: string;
  /** More is coming. False once the final frame has landed. */
  writing: boolean;
  size?: number;
}) {
  if (!writing) return <Rich text={text} />;
  if (!text) return <InkDots size={size} />;
  return (
    <>
      <Rich text={closedMath(text)} />
      <span
        aria-hidden
        style={{
          display: "inline-block",
          width: "0.42em",
          height: "1em",
          marginLeft: 2,
          verticalAlign: "-0.12em",
          background: color.accent,
          animation: "inkCaret 1.1s ease-in-out infinite",
        }}
      />
    </>
  );
}

/** Indeterminate hairline — an ink stroke drawn across the page, and again. */
export function InkRule({
  width = 210,
  tone = color.accent,
}: {
  width?: number | string;
  tone?: string;
}) {
  return (
    <div
      aria-hidden
      style={{
        position: "relative",
        width,
        height: 1.5,
        margin: "0 auto",
        borderRadius: 1,
        background: color.hairline,
        overflow: "hidden",
      }}
    >
      <div
        style={{
          position: "absolute",
          inset: 0,
          width: "32%",
          background: `linear-gradient(90deg, transparent, ${tone}, transparent)`,
          animation: "inkSweep 1.7s cubic-bezier(0.45,0,0.25,1) infinite",
        }}
      />
    </div>
  );
}

/**
 * The shape of prose that is still being written — a stack of bars washing with
 * ink, sized like the paragraph each one stands in for.
 *
 * A blank page reads as broken; a shape of what's coming reads as in progress.
 * Under reduced motion the bars stay, still and legible, without the wash: the
 * information is the layout, not the movement.
 */
export function SkeletonBars({
  widths,
  heights,
}: {
  widths: (number | string)[];
  /** Per-bar height, or one height for all of them. */
  heights: number | number[];
}) {
  const reduced = useReducedMotion();
  return (
    <>
      {widths.map((w, i) => (
        <div
          key={i}
          aria-hidden
          style={{
            position: "relative",
            overflow: "hidden",
            height: Array.isArray(heights) ? heights[i] : heights,
            width: w,
            borderRadius: 2,
            background: color.inkWash,
          }}
        >
          {/* The wash is a strip sliding on `transform` — animating the
              gradient's position instead repainted every bar every frame. */}
          {!reduced && (
            <div
              style={{
                position: "absolute",
                inset: 0,
                width: "36%",
                background:
                  "linear-gradient(90deg, transparent, rgba(var(--ink),.08), transparent)",
                animation: `inkSweep 1.8s ${motion.ease.standard} infinite`,
                // Staggered so the stack reads as one sweep down the page
                // rather than five bars blinking in unison.
                animationDelay: `${(i * 0.12).toFixed(2)}s`,
              }}
            />
          )}
        </div>
      ))}
    </>
  );
}
