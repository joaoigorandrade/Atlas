"use client";

// The case being worked: on screen for the whole run, beside the work on a
// wide screen. This is not a memory test. On a first run the step names (never
// their results) are listed; the report replaces them.

import { performCopy, type PerformContent, type PerformSession } from "@/lib/curriculum";
import { ExampleImage } from "@/components/session/consume/ExampleImage";
import Rich from "@/components/Rich";
import Plate from "@/components/ui/Plate";
import { asText, color, figures, kicker, type } from "@/lib/theme";

export default function CasePanel({
  copy,
  accent,
  content,
  session,
}: {
  copy: ReturnType<typeof performCopy>;
  accent: string;
  content: PerformContent;
  session: PerformSession;
}) {
  const fixing = !session.reported && session.fixing?.length;
  return (
    <Plate
      data-testid="perform-task"
      style={{ padding: "clamp(18px, 3vw, 26px) clamp(18px, 3vw, 28px)" }}
    >
      <div style={kicker(12, "0.1em", asText(accent))}>{copy.theCase}</div>
      <div style={{ ...type.lead, textWrap: "pretty", margin: "7px 0 16px" }}>
        <Rich text={content.task} />
      </div>
      <ExampleImage
        example={{ title: content.task }}
        lead="Draw the figure for this problem with its given values only — never any step or result of the solution:"
      />
      {session.previous?.length ? (
        <Note>{copy.lastBroke(session.previous.join(" · "))}</Note>
      ) : null}
      {fixing ? (
        <Note testId="perform-fixing">{copy.fixing(session.fixing!.join(" · "))}</Note>
      ) : null}
      {!session.reported && (
        <div
          data-testid="perform-steps"
          style={{ paddingTop: 15, borderTop: `1px solid ${color.hairline}` }}
        >
          <div style={kicker(11.5, "0.1em")}>{copy.steps}</div>
          <ol style={{ margin: "8px 0 0", padding: 0, listStyle: "none" }}>
            {content.steps.map((s, i) => (
              <li
                key={s.id}
                style={{
                  ...type.body,
                  lineHeight: 1.4,
                  display: "flex",
                  gap: 12,
                  marginTop: i ? 6 : 0,
                  color: color.inkSoft,
                }}
              >
                <span style={{ ...figures, color: color.inkFaint }}>{i + 1}</span>
                <Rich text={s.step} />
              </li>
            ))}
          </ol>
        </div>
      )}
    </Plate>
  );
}

function Note({ testId, children }: { testId?: string; children: string }) {
  return (
    <div
      data-testid={testId}
      style={{ ...type.body, lineHeight: 1.45, color: color.amberInk, marginBottom: 15 }}
    >
      {children}
    </div>
  );
}
