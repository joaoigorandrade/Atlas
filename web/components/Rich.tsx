import { type CSSProperties, type ReactNode } from "react";
import { tokenSlice, tokenizeRich, type RichToken, type SpeakRange } from "@/lib/rich";
import { mathml } from "@/lib/mathml";
import { color, font, radius } from "@/lib/theme";

// The model writes markdown-flavoured prose — `code`, **bold**, *italic*, and
// fenced blocks. Rendering it as raw text leaks the punctuation into the UI.
// ponytail: inline spans + fenced blocks only; no lists/links/headings — add a
// real markdown dependency when the model starts emitting those.
//
// The walk itself lives in `lib/rich.ts`, because read-aloud speaks the same
// stripped text and highlights the word being spoken *in this output*.

const codeStyle = {
  fontFamily: font.code,
  fontSize: "0.84em",
  background: color.chipBg,
  border: `1px solid ${color.hairline}`,
  borderRadius: 3,
  padding: "0.1em 0.32em",
  whiteSpace: "pre-wrap" as const,
  wordBreak: "break-word" as const,
};

// The read-along mark. `boxShadow` rather than `padding` gives the pill its
// breathing room without moving a single glyph — the highlight has to travel
// word by word through settled text, and a padded span would reflow the
// paragraph on every hop.
//
// Deliberately not animated: at three to five words a second, a fade-in per
// word is a strobe. The paragraph wash under it carries the motion instead.
const spokenStyle = {
  background: color.accentWash,
  borderRadius: 3,
  boxShadow: `0 0 0 2px ${color.accentWash}`,
};

/** One token's text, with the spoken slice of it marked. */
function content(token: RichToken, speak: SpeakRange | null): ReactNode {
  const cut = tokenSlice(token, speak);
  if (!cut) return token.text;
  return (
    <>
      {token.text.slice(0, cut.from)}
      <span style={spokenStyle}>{token.text.slice(cut.from, cut.to)}</span>
      {token.text.slice(cut.to)}
    </>
  );
}

/** LaTeX longer than this may not fit a line. */
const LONG_INLINE = 45;

/** A formula, typeset; its Unicode reading if temml refuses it. Read-aloud
 *  marks the whole formula while any of it is being said. */
function Formula({ token, spoken }: { token: RichToken; spoken: boolean }) {
  const html = mathml(token.tex ?? token.text, token.display);
  const style: CSSProperties = {
    ...(token.display
      ? // Scrolls on its own: a long formula must not widen a phone's page.
        {
          display: "block",
          textAlign: "center",
          margin: "0.85em 0",
          overflowX: "auto",
          overflowY: "hidden",
        }
      : // A long one in a sentence scrolls too: a card cut it off. Short ones
        // stay plain inline, on the text's own baseline.
        (token.tex?.length ?? 0) > LONG_INLINE
        ? {
            display: "inline-block",
            maxWidth: "100%",
            overflowX: "auto",
            overflowY: "hidden",
            verticalAlign: "middle",
          }
        : null),
    ...(spoken ? spokenStyle : null),
  };
  if (!html) return <span style={{ ...style, fontStyle: "italic" }}>{token.text}</span>;
  // temml's own output from a parsed formula, with trust off (lib/mathml.ts).
  return <span style={style} dangerouslySetInnerHTML={{ __html: html }} />;
}

/**
 * Renders one string of model-written markdown inline (no wrapper element).
 *
 * `speak` is a character range in `spokenText(text)` — the word the voice is
 * saying right now — or null when nothing is being read.
 */
export default function Rich({
  text,
  speak,
}: {
  text: string | undefined | null;
  speak?: SpeakRange | null;
}) {
  if (!text) return null;
  const range = speak ?? null;
  const out: ReactNode[] = tokenizeRich(text).map((token, i) => {
    const key = `t${i}`;
    switch (token.kind) {
      case "text":
        // A bare string when nothing is marked, so the common case adds no
        // element to the tree at all.
        return range ? <span key={key}>{content(token, range)}</span> : token.text;
      case "code":
        return (
          <code key={key} style={codeStyle}>
            {content(token, range)}
          </code>
        );
      case "bold":
        return (
          <strong key={key} style={{ fontWeight: 600 }}>
            {content(token, range)}
          </strong>
        );
      case "em":
        return <em key={key}>{content(token, range)}</em>;
      case "math":
        return <Formula key={key} token={token} spoken={!!tokenSlice(token, range)} />;
      case "fence":
        return (
          // ponytail: <code>, not <pre> — these land inside spans and buttons,
          // where a block element would be invalid nesting.
          <code
            key={key}
            style={{
              ...codeStyle,
              display: "block",
              padding: "12px 14px",
              borderRadius: radius.control,
              margin: "14px 0",
              overflowX: "auto",
              lineHeight: 1.5,
            }}
          >
            {token.text}
          </code>
        );
    }
  });
  // ponytail: one wrapper element, not a fragment — a flex/grid parent turns
  // loose children into separate items, and a `code` item shrinks to
  // min-content (one character per line). minWidth:0 keeps it from overflowing
  // when it *is* the flex item.
  return <span style={{ minWidth: 0 }}>{out}</span>;
}
