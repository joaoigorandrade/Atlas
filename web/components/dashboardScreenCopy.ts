// The dashboard screen's copy, lifted out of the view so the file stays under
// its size ceiling — the same move `retainCopy.ts`, `crucibleCopy.tsx` and
// `socraticCopy.ts` already make. `tests/i18nCoverage.test.ts` builds every
// line here in both languages.

export const STRINGS = {
  en: {
    dayStreak: (n: number) => (n === 1 ? "day streak" : "day streak"),
    profile: "Profile",
    todaysReview: "Today’s review",
    queueClear: "All reviewed for today",
    cardsDue: (n: number) => (n === 1 ? "card due" : "cards due"),
    // `fresh` concepts wait on a first review: "nothing" would contradict the body.
    nothingDueYet: (fresh = 0) =>
      fresh
        ? `${fresh} concept${fresh === 1 ? "" : "s"} awaiting a first review`
        : "Nothing due yet",
    startReview: "Review →",
    yourFrontier: "Next on your map",
    resume: "Continue where you stopped",
    resumeBody: (subject: string) => `You already started this one in ${subject}.`,
    completeBody: (subject: string) =>
      `Every concept in ${subject} is mastered. The mock exam on the map tests them together.`,
    allCaughtUp: "All caught up",
    frontierBody: (subject: string) => `You're ready for this one in ${subject}.`,
    frontierDoneBody: (subject: string) =>
      `Every concept in ${subject} is learned or under way.`,
    openMap: "Open the map →",
    // The phone folios' tab bar.
    folioToday: "Today",
    folioMaps: "Maps",
    folioContinents: "Continents",
    yourMaps: "Your maps",
    newMap: "+ New map",
    mapsFailed: "Couldn’t load your maps — they’re safe, this is just the list.",
    mapsRetry: "Try again",
    mapComplete: "Complete",
    masteredPct: (pct: number) => `${pct}% mastered`,
    exclude: "Exclude this topic",
    excludeKicker: "Exclude topic",
    excludeAsk: (subject: string) => `Exclude “${subject}”?`,
    excludeBody:
      "The map, its mastery states, its cards and everything generated for it are deleted. Your streak stays. This can't be undone.",
    excludeConfirm: "Exclude",
    excludeCancel: "Keep it",
  },
  "pt-BR": {
    dayStreak: (n: number) => (n === 1 ? "dia de sequência" : "dias de sequência"),
    profile: "Perfil",
    todaysReview: "Revisão de hoje",
    queueClear: "Tudo revisado por hoje",
    cardsDue: (n: number) => (n === 1 ? "cartão pendente" : "cartões pendentes"),
    nothingDueYet: (fresh = 0) =>
      fresh
        ? fresh === 1
          ? "1 conceito aguarda a primeira revisão"
          : `${fresh} conceitos aguardam a primeira revisão`
        : "Nada pendente ainda",
    startReview: "Revisar →",
    yourFrontier: "A seguir no seu mapa",
    resume: "Continue de onde parou",
    resumeBody: (subject: string) => `Você já começou este conceito em ${subject}.`,
    completeBody: (subject: string) =>
      `Todo conceito em ${subject} está dominado. O simulado, no mapa, testa todos juntos.`,
    allCaughtUp: "Tudo em dia",
    frontierBody: (subject: string) =>
      `Você já está pronto para este conceito em ${subject}.`,
    frontierDoneBody: (subject: string) =>
      `Todo conceito em ${subject} já foi aprendido ou está em andamento.`,
    openMap: "Abrir o mapa →",
    folioToday: "Hoje",
    folioMaps: "Mapas",
    folioContinents: "Continentes",
    yourMaps: "Seus mapas",
    newMap: "+ Novo mapa",
    mapsFailed:
      "Não deu para carregar seus mapas — eles estão seguros, isto é só a lista.",
    mapsRetry: "Tentar de novo",
    mapComplete: "Completo",
    masteredPct: (pct: number) => `${pct}% dominado`,
    exclude: "Excluir este tópico",
    excludeKicker: "Excluir tópico",
    excludeAsk: (subject: string) => `Excluir “${subject}”?`,
    excludeBody:
      "O mapa, seus estados de domínio, seus cartões e tudo que foi gerado para ele são apagados. Sua sequência permanece. Não dá para desfazer.",
    excludeConfirm: "Excluir",
    excludeCancel: "Manter",
  },
} as const;
