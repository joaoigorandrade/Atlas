"use client";

import { ExampleImage } from "./ExampleImage";
import { BLUE, STRINGS } from "./shared";
import { ConsumeExample } from "@/lib/curriculum";
import { useT } from "@/lib/i18n";
import { asText, color, kicker, type } from "@/lib/theme";
import Plate from "@/components/ui/Plate";
import Rich from "@/components/Rich";

/** A step as the model writes one — "**Find the slope.** Take two points…" —
 *  parted into its label and its work, so the label can head the step. */
export function splitStep(step: string): { label?: string; text: string } {
  const m = /^\s*\*\*([^*]+?)\*\*\s*[:.–—-]?\s*(\S[\s\S]*)$/.exec(step);
  return m ? { label: m[1].replace(/[:.]\s*$/, ""), text: m[2] } : { text: step };
}

/** The worked example that closes each section's prose — material, not an
 *  on-demand rewrite the learner has to go hunting for. */
export function WorkedExample({ example }: { example?: ConsumeExample }) {
  const t = useT(STRINGS);
  // A section still streaming in has its paragraphs before its example: a reading
  // nobody has opened yet (a fresh map, a deeper level) arrives exactly like that.
  if (!example) return null;
  return (
    <Plate
      style={{
        margin: "30px 0",
        padding: "clamp(20px, 3.2vw, 28px) clamp(18px, 3.6vw, 32px)",
      }}
    >
      <div style={kicker(11.5, "0.12em", asText(BLUE))}>{t.workedExample}</div>
      <div
        style={{
          // The reading face: a title here is full of figures, and the display
          // face sets them old-style.
          ...type.lead,
          fontSize: 21,
          lineHeight: 1.3,
          textWrap: "balance",
          margin: "7px 0 20px",
        }}
      >
        <Rich text={example.title} />
      </div>
      <ExampleImage example={example} />
      <ol className="ses-steps">
        {(example.steps ?? []).map((s, i) => {
          const { label, text } = splitStep(s);
          return (
            <li key={i}>
              <span aria-hidden className="ses-step-n">
                {i + 1}
              </span>
              {label && (
                <div
                  style={{
                    ...type.body,
                    lineHeight: 1.45,
                    fontWeight: 600,
                    color: color.ink,
                    marginBottom: 2,
                  }}
                >
                  <Rich text={label} />
                </div>
              )}
              <div
                style={{
                  ...type.body,
                  lineHeight: 1.55,
                  color: label ? color.inkSoft : color.ink,
                }}
              >
                <Rich text={text} />
              </div>
            </li>
          );
        })}
      </ol>
    </Plate>
  );
}
