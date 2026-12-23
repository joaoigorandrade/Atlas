"use client";

import { useEffect, useState } from "react";
import { color, figures, radius } from "@/lib/theme";
import { useT } from "@/lib/i18n";

const STRINGS = {
  en: { title: "Time on screen this visit" },
  "pt-BR": { title: "Tempo de tela nesta visita" },
} as const;

/**
 * Time on screen this visit. Counts only while the tab is visible — the point
 * is how long the learner has been looking, not how long the tab was open.
 */
export default function ScreenTimer() {
  const t = useT(STRINGS);
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const id = setInterval(() => {
      if (!document.hidden) setSeconds((s) => s + 1);
    }, 1000);
    return () => clearInterval(id);
  }, []);
  const mm = String(Math.floor(seconds / 60)).padStart(2, "0");
  const ss = String(seconds % 60).padStart(2, "0");
  return (
    <div
      title={t.title}
      className="at-screen-timer"
      style={{
        position: "absolute",
        right: 16,
        bottom: 16,
        zIndex: 40,
        ...figures,
        // A slip of the page itself, so it stays legible over whatever scrolls
        // under it without being one more object on the screen.
        background: "rgba(var(--paper),.82)",
        borderRadius: radius.control,
        padding: "1px 7px 2px",
        fontSize: 13,
        color: color.inkFaint,
        pointerEvents: "none",
      }}
    >
      {mm}:{ss}
    </div>
  );
}
