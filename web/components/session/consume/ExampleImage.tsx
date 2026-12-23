"use client";

import { QuillMark } from "@/components/Engravings";
import { useState } from "react";
import { ConsumeExample } from "@/lib/curriculum";
import { useT } from "@/lib/i18n";
import { color, radius, type } from "@/lib/theme";

const STRINGS = {
  en: { show: "Draw the figure", drawing: "Drawing the figure…" },
  "pt-BR": { show: "Desenhar a figura", drawing: "Desenhando a figura…" },
};

/**
 * The picture for any worked example. The whole example goes into the prompt
 * (title, every step, and the pass's `visual` hint when it wrote one), so the
 * figure shows the example's own values. Every draw is billed, so nothing is
 * fetched until the learner taps — an example nobody opens costs nothing. The
 * server keeps each learner's draws, so a second tap (or a reload) is free.
 * Any failure renders nothing: the steps below stand on their own.
 */
export function ExampleImage({
  example,
  lead = "Draw the figure for this worked example:",
}: {
  example: Pick<ConsumeExample, "title" | "visual"> & { steps?: string[] };
  /** Perform passes its own: the case's figure, never its solution. */
  lead?: string;
}) {
  const t = useT(STRINGS);
  const prompt = [
    `${lead} ${example.title}`,
    ...(example.steps ?? []).map((s, i) => `${i + 1}. ${s}`),
    example.visual && `Figure: ${example.visual}`,
  ]
    .filter(Boolean)
    .join("\n");
  const [state, setState] = useState<"idle" | "loading" | "failed" | string>("idle");
  if (process.env.NEXT_PUBLIC_EXAMPLE_IMAGES === "0" || state === "failed") return null;

  const load = async () => {
    setState("loading");
    const res = await fetch("/api/example-image", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt }),
    }).catch(() => null);
    const data = (await res?.json().catch(() => null)) as { url?: string } | null;
    setState(res?.ok && data?.url ? data.url : "failed");
  };

  const frame = {
    marginBottom: 20,
    width: "100%",
    aspectRatio: "4 / 3",
    borderRadius: radius.control,
    border: `1px solid ${color.hairline}`,
    // The drawings come on white, whatever the scheme.
    background: "#fff",
  } as const;

  if (state === "idle")
    return (
      <button
        type="button"
        className="at-press ses-link"
        onClick={load}
        style={{ margin: "-8px 0 18px", color: color.accent }}
      >
        {t.show}
      </button>
    );
  if (state === "loading")
    return (
      <div
        role="status"
        style={{
          ...frame,
          display: "grid",
          placeContent: "center",
          gap: 10,
          ...type.note,
          fontStyle: "italic",
          background: color.field,
          color: color.inkMuted,
          textAlign: "center",
        }}
      >
        <QuillMark width={110} />
        {t.drawing}
      </div>
    );
  return (
    // eslint-disable-next-line @next/next/no-img-element -- a signed, per-learner URL; no optimizer
    <img
      src={state}
      alt={example.title}
      style={{ ...frame, objectFit: "contain", display: "block" }}
    />
  );
}
