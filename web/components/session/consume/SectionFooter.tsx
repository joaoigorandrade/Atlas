"use client";

import { InkDots } from "@/components/Pending";
import { color, type } from "@/lib/theme";
import { useT } from "@/lib/i18n";
import Button from "@/components/ui/Button";
import { STRINGS } from "./shared";

/**
 * Continue / finish, under the deepest section once its check is answered.
 * `next` is the following section's name when it has arrived; with neither a
 * next section nor `isLast`, the learner has caught up to the writer.
 */
export function SectionFooter({
  isLast,
  next,
  nextLabel,
  onFinish,
  onContinue,
}: {
  isLast: boolean;
  next: string | null;
  nextLabel: string | undefined;
  onFinish: () => void;
  onContinue: () => void;
}) {
  const t = useT(STRINGS);
  return (
    <div style={{ marginTop: 34, textAlign: "center" }}>
      {next !== null || isLast ? (
        // The one way forward, so it wears the primary style on every section,
        // not only the last: an outlined button read as an aside.
        <Button
          data-testid={isLast ? "action-finish" : "action-continue"}
          full={false}
          onClick={isLast ? onFinish : onContinue}
          style={{ minWidth: "min(300px, 100%)" }}
        >
          {isLast ? t.finishBegin(nextLabel) : t.continueSection(next ?? "")}
        </Button>
      ) : (
        // Caught up to the writer — the next section is still being generated.
        <span
          role="status"
          style={{ ...type.note, fontStyle: "italic", color: color.inkFaint }}
        >
          <InkDots size={4} /> {t.writingNext}
        </span>
      )}
    </div>
  );
}
