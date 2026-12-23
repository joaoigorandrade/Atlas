"use client";

// The last resort: a throw in the root layout itself, which means neither
// `LanguageProvider` nor the fonts nor `globals.css` are guaranteed to have
// mounted. Next replaces the entire document with this, so it renders its own
// <html>/<body> and reaches for nothing — no theme import, no shared component,
// no hooks beyond the one that reports it.
//
// The language is read off `<html lang>` (which `LanguageProvider` sets, and
// which `app/layout.tsx` ships as pt-BR by default) rather than through
// context, because the provider is exactly what may have failed.

import { useEffect } from "react";

const STRINGS = {
  en: {
    kicker: "Atlas",
    title: "Atlas couldn't start.",
    body: "Nothing you've learned is lost — it lives in your account, not in this page.",
    reload: "Reload",
  },
  "pt-BR": {
    kicker: "Atlas",
    title: "O Atlas não conseguiu iniciar.",
    body: "Nada do que você aprendeu foi perdido — está na sua conta, não nesta página.",
    reload: "Recarregar",
  },
} as const;

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const lang =
    typeof document !== "undefined" &&
    document.documentElement.lang.toLowerCase().startsWith("en")
      ? "en"
      : "pt-BR";
  const t = STRINGS[lang];

  useEffect(() => {
    console.error(
      JSON.stringify({
        evt: "global_error_boundary",
        error: String(error?.message ?? error).slice(0, 600),
        digest: error?.digest,
      }),
    );
  }, [error]);

  return (
    <html lang={lang}>
      <body>
        {/* A stylesheet of its own, because a dark scheme cannot be set inline. */}
        <style>{CSS}</style>
        <main>
          <div className="k">{t.kicker}</div>
          <h1>{t.title}</h1>
          <p>{t.body}</p>
          <button onClick={reset}>{t.reload}</button>
        </main>
      </body>
    </html>
  );
}

const CSS = `
body { margin: 0; min-height: 100vh; display: flex; align-items: center;
  justify-content: center; padding: 40px 28px; box-sizing: border-box;
  background: #efe6d2; color: #2b2118; text-align: center;
  font-family: Georgia, "Times New Roman", serif; }
main { max-width: 420px; }
.k { font-size: 12px; letter-spacing: .18em; text-transform: uppercase;
  color: #983224; margin-bottom: 14px; }
h1 { font-size: 27px; font-weight: 400; line-height: 1.25; margin: 0 0 12px; }
p { font-size: 16px; line-height: 1.55; color: #6a5a47; margin: 0 0 26px; }
button { padding: 12px 22px; border: 0; border-radius: 5px; cursor: pointer;
  background: #3a6a55; color: #f6efdf; font: inherit; font-size: 16px; }
button:focus-visible { outline: 2px solid #3a6a55; outline-offset: 3px; }
@media (prefers-color-scheme: dark) {
  body { background: #12100c; color: #efe6d2; }
  .k { color: #d98a78; }
  p { color: #a89a83; }
}
`;
