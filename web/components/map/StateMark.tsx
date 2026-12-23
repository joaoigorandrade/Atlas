"use client";

// The map's own mark for a concept, off the map: the legend, the plan rail, the
// chips and the peek all show the shape the learner will find on the chart.

import type { ConceptNode, NodeState } from "@/lib/curriculum";
import { WaxSeal } from "@/components/ui/Ornaments";
import { CityMark } from "@/components/map/Relief";

export default function StateMark({
  state,
  size = 16,
  share,
  importance = "core",
}: {
  state: NodeState;
  size?: number;
  /** How much of its ladder is behind it, 0–1. */
  share?: number;
  importance?: ConceptNode["importance"];
}) {
  if (state === "mastered") return <WaxSeal size={size} style={{ flex: "0 0 auto" }} />;
  return (
    <svg
      width={size}
      height={size}
      viewBox="-9 -9 18 18"
      aria-hidden
      style={{ display: "block", overflow: "visible", flex: "0 0 auto" }}
    >
      <CityMark importance={importance} state={state} share={share} />
    </svg>
  );
}
