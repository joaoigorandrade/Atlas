"use client";

// What `app/page.tsx` renders when it could not *ask* Supabase whether the
// learner is signed in — as opposed to being told they aren't.
//
// The distinction is the whole point of this file. Before, both cases redirected
// to /login, so a thirty-second Supabase blip looked exactly like being signed
// out: the map gone, the login form back. Nothing was actually lost, but there
// is no way for a learner to know that from a login screen.

import { ErrorState } from "@/components/ErrorState";
import { ERROR_STRINGS } from "@/lib/errorCopy";
import { useT } from "@/lib/i18n";

// Its own words, not the `upstream` code's: that one speaks of the model, and
// what did not answer here is the account service.
const STRINGS = {
  en: {
    title: "We can't reach your account right now",
    body: "You're still signed in, and your maps are safe. This usually passes in a minute.",
  },
  "pt-BR": {
    title: "Não conseguimos acessar sua conta agora",
    body: "Você continua conectado, e seus mapas estão a salvo. Costuma passar em um minuto.",
  },
} as const;

export default function AuthUnavailable() {
  const t = useT(ERROR_STRINGS);
  const own = useT(STRINGS);
  return (
    <div
      className="at-paper"
      style={{ position: "absolute", inset: 0, overflowY: "auto" }}
    >
      <ErrorState
        kicker={t.context.load}
        message={own.title}
        body={own.body}
        retryLabel={t.retry}
        onRetry={() => window.location.reload()}
      />
    </div>
  );
}
