"use client";

import type { ReactNode } from "react";
import Button from "@/components/ui/Button";
import { color, type } from "@/lib/theme";

/** A dashboard section's name, and the one thing to do there at its right. */
export function SectionHead({
  title,
  action,
}: {
  title: ReactNode;
  action?: { label: ReactNode; testId?: string; onClick: () => void };
}) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "baseline",
        justifyContent: "space-between",
        gap: 16,
        marginBottom: 14,
      }}
    >
      <h2 style={{ ...type.heading, fontWeight: 400, margin: 0 }}>{title}</h2>
      {action && (
        <Button
          variant="quiet"
          data-testid={action.testId}
          onClick={action.onClick}
          style={{ color: color.accent, whiteSpace: "nowrap" }}
        >
          {action.label}
        </Button>
      )}
    </div>
  );
}
