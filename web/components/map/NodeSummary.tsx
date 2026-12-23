"use client";

// The field card's one sentence on its concept, or the shape of it while it is
// still being written (`text` null).

import Rich from "@/components/Rich";
import { SkeletonBars } from "@/components/Pending";
import { color, font } from "@/lib/theme";

export default function NodeSummary({ text, ink }: { text: string | null; ink: string }) {
  return (
    <div
      style={{
        fontFamily: font.serif,
        fontSize: 16,
        lineHeight: 1.5,
        color: color.inkSoft,
        borderLeft: `2px solid ${ink}`,
        padding: "2px 0 2px 15px",
        marginBottom: 24,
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
