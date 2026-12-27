"use client";

// The browser's Back button, inside an app that is one URL.
//
// Every screen is state, so Back used to leave Atlas from wherever the learner
// was — mid-reading included. One extra history entry sits on top while a
// screen has somewhere to go back to; Back pops it, the screen's own exit runs,
// and the entry goes back on if there is still somewhere to return to.

import { useEffect, useRef, useState } from "react";
import { useLive } from "@/components/atlas/useLive";

export function useBackButton(away: boolean, leave: () => void) {
  const leaveRef = useLive(leave);
  /** Our entry is on top of the history. */
  const armed = useRef(false);
  /** The next pop is ours, taking the entry off again: not the learner's Back. */
  const ours = useRef(false);
  const [pops, setPops] = useState(0);

  useEffect(() => {
    // A reload keeps the entry it was on.
    armed.current = !!window.history.state?.atlasBack;
    const onPop = () => {
      const mine = ours.current;
      armed.current = ours.current = false;
      if (!mine) leaveRef.current();
      setPops((n) => n + 1);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [leaveRef]);

  useEffect(() => {
    if (away && !armed.current) {
      // Next's router reloads the page on an entry without its own state.
      window.history.pushState({ ...window.history.state, atlasBack: true }, "");
      armed.current = true;
    } else if (!away && armed.current && !ours.current) {
      ours.current = true;
      window.history.back();
    }
  }, [away, pops]);
}
