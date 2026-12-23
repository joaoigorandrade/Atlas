"use client";

// Perform's work area: the run written out, or drawn — a diagram, a
// construction, boxes and arrows. Both go to the checker; the tabs only pick
// which one is on screen, and neither is cleared by switching.

import { useState, type RefObject } from "react";
import Composer from "@/components/session/parts/Composer";
import SketchPad from "@/components/session/perform/SketchPad";
import Button from "@/components/ui/Button";
import Segmented from "@/components/ui/Segmented";
import { performCopy } from "@/lib/curriculum";
import { type } from "@/lib/theme";

type Copy = ReturnType<typeof performCopy>;

export default function PerformWork({
  copy,
  work,
  sketch,
  busy,
  nudged,
  field,
  onWork,
  onSketch,
  onNudge,
  onSubmit,
}: {
  copy: Copy;
  work: string;
  sketch: string | undefined;
  busy: boolean;
  /** The nudge has been taken; it isn't offered twice. */
  nudged: boolean;
  field: RefObject<HTMLTextAreaElement | null>;
  onWork: (value: string) => void;
  onSketch: (png: string | undefined) => void;
  onNudge: () => void;
  onSubmit: () => void;
}) {
  const [tab, setTab] = useState<"write" | "draw">(
    sketch && !work.trim() ? "draw" : "write",
  );
  return (
    <>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
          marginBottom: 12,
        }}
      >
        <span style={type.heading}>{copy.yourWork}</span>
        <Segmented
          label={copy.yourWork}
          value={tab}
          options={[
            { value: "write", label: copy.write },
            { value: "draw", label: `${copy.draw}${sketch ? " •" : ""}` },
          ]}
          onChange={setTab}
          testId={(t) => `perform-tab-${t}`}
        />
      </div>
      <Composer
        value={work}
        onChange={onWork}
        fieldRef={field}
        rows={9}
        busy={busy}
        busyLabel={copy.judging}
        label={copy.yourWork}
        placeholder={copy.placeholder}
        hint={copy.hint}
        submit={{ label: copy.submit, onSubmit, ready: !!(work.trim() || sketch) }}
        aside={
          !nudged && (
            <Button
              variant="quiet"
              data-testid="action-nudge"
              onClick={onNudge}
              disabled={busy}
              style={{ whiteSpace: "nowrap" }}
            >
              {copy.stuck}
            </Button>
          )
        }
        pad={
          tab === "draw" ? (
            <SketchPad
              value={sketch}
              onChange={onSketch}
              disabled={busy}
              labels={{ undo: copy.undo, clear: copy.clear }}
            />
          ) : undefined
        }
      />
    </>
  );
}
