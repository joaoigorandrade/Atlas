"use client";

import { InkDots } from "@/components/Pending";
import { color } from "@/lib/theme";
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
  return next !== null || isLast ? (
    <div style={{ marginTop: 30 }}>
      <Button
        data-testid={isLast ? "action-finish" : "action-continue"}
        // The one way forward, so it wears the primary style on every section,
        // not only the last: an outlined button read as an aside.
        variant="primary"
        full={false}
        onClick={isLast ? onFinish : onContinue}
      >
        {isLast ? t.finishBegin(nextLabel) : t.continueSection(next ?? "")}
      </Button>
    </div>
  ) : (
    // Caught up to the writer — the next section is still
    // being generated.
    <div
      style={{
        marginTop: 30,
        fontSize: 13,
        color: color.inkFaint,
        fontStyle: "italic",
      }}
    >
      <InkDots size={3.5} /> {t.writingNext}
    </div>
  );
}
