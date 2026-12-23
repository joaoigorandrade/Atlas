"use client";

// The field card's one sentence on its concept, or the shape of it while it is
// still being written (`text` null).

import Rich from "@/components/Rich";
import { SkeletonBars } from "@/components/Pending";
import { color, type } from "@/lib/theme";

export default function NodeSummary({ text }: { text: string | null }) {
  return (
    <div
      style={{
        ...type.body,
        lineHeight: 1.5,
        color: color.inkSoft,
        marginBottom: 22,
        ...(text === null ? { display: "flex", flexDirection: "column", gap: 8 } : null),
      }}
    >
      {text === null ? (
        <SkeletonBars widths={["100%", "78%"]} heights={11} />
      ) : (
        <Rich text={text} />
      )}
    </div>
  );
}
