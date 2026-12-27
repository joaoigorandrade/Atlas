"use client";

// Saying a result out loud: the one live region of the open `Sheet`.
//
// Inside the sheet because `aria-modal` hides everything outside it, and there
// from the start because a region added together with its text is not read.

import { useEffect, useRef } from "react";
import { spokenText } from "@/lib/rich";

export function announce(text: string): void {
  // After this commit: the sheet, and its region, may be mounting in it.
  setTimeout(() => {
    const region = document.querySelector("[data-announce]");
    if (region) region.textContent = spokenText(text);
  }, 100);
}

/** Announce `text` when it changes to something new — not what was already on
 *  the page when it opened, unless `now`. */
export function useAnnounce(text: string | null, now = false): void {
  const said = useRef(now ? null : text);
  useEffect(() => {
    if (text && text !== said.current) announce(text);
    said.current = text;
  }, [text]);
}
