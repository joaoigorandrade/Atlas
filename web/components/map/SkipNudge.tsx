"use client";

// The gentle skip flag: tapping a phase ahead of the recommended one asks
// first — do the owed one, or jump anyway. Lifted out of NodeDetail to keep
// that file under its size ceiling.

import Button from "@/components/ui/Button";
import { alpha, color, radius, type } from "@/lib/theme";

export function SkipNudge({
  nudge,
  doFirst,
  skipTo,
  onDoFirst,
  onSkip,
}: {
  /** What the skipped-over phase is for — `phaseSkipNudge`. */
  nudge: string;
  doFirst: string;
  skipTo: string;
  onDoFirst: () => void;
  onSkip: () => void;
}) {
  return (
    <div
      style={{
        background: color.amberBg,
        border: `1px solid ${alpha(color.amberInk, 25)}`,
        borderRadius: radius.card,
        padding: "13px 15px 12px",
        marginTop: -8,
        marginBottom: 18,
        animation: "fadeUp 0.25s both",
      }}
    >
      <div style={{ ...type.note, fontSize: 15.5, color: color.ink, marginBottom: 10 }}>
        {nudge}
      </div>
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          gap: "4px 14px",
        }}
      >
        <Button
          variant="secondary"
          full={false}
          data-testid="action-skip-cancel"
          onClick={onDoFirst}
          style={{ padding: "8px 14px", fontSize: 14 }}
        >
          {doFirst}
        </Button>
        <Button
          variant="quiet"
          data-testid="action-skip-confirm"
          onClick={onSkip}
          style={{ fontSize: 15 }}
        >
          {skipTo}
        </Button>
      </div>
    </div>
  );
}
