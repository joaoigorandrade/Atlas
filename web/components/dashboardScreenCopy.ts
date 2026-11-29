// The dashboard screen's copy, lifted out of the view so the file stays under
// its size ceiling — the same move `retainCopy.ts`, `crucibleCopy.tsx` and
// `socraticCopy.ts` already make. `tests/i18nCoverage.test.ts` builds every
// line here in both languages.

export const STRINGS = {
  en: {
    dayStreak: (n: number) => (n === 1 ? "day streak" : "day streak"),
    profile: "Profile",
    // An empty frontier means mastered only when the map is at 100%.
    intro: (n: number, mastered: boolean) =>
      n > 0
        ? `You're on the frontier of ${n} concept${n === 1 ? "" : "s"}. Pick up where you left off.`
        : mastered
          ? "Your map is fully mastered. Keep the memories fresh with review."
          : "Every concept on your map is under way. Pick one back up from the map.",
    todaysReview: "Today’s review",
    queueClear: "Queue clear ✓",
    cardsDue: (n: number) => (n === 1 ? "card due" : "cards due"),
    // `fresh` concepts wait on a first review: "nothing" would contradict the body.
    nothingDueYet: (fresh = 0) =>
      fresh
        ? `${fresh} concept${fresh === 1 ? "" : "s"} awaiting a first review`
        : "Nothing due yet",
    startReview: "Review →",
    yourFrontier: "Your frontier",
    allCaughtUp: "All caught up",
    frontierBody: (subject: string) =>
      `The next concept you're ready to learn in ${subject}.`,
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
    mapStatus: (pct: number) =>
      pct >= 100 ? "Complete" : pct > 0 ? "In progress" : "Just started",
    masteredPct: (pct: number) => `${pct}% mastered`,
    onFrontier: (n: number) => `${n} on frontier`,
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
    intro: (n: number, mastered: boolean) =>
      n > 0
        ? `Você está na fronteira de ${n} conceito${n === 1 ? "" : "s"}. Continue de onde parou.`
        : mastered
          ? "Seu mapa está totalmente dominado. Mantenha as memórias frescas com revisão."
          : "Todo conceito do seu mapa está em andamento. Retome um deles pelo mapa.",
    todaysReview: "Revisão de hoje",
    queueClear: "Fila limpa ✓",
    cardsDue: (n: number) => (n === 1 ? "cartão pendente" : "cartões pendentes"),
    nothingDueYet: (fresh = 0) =>
      fresh
        ? fresh === 1
          ? "1 conceito aguarda a primeira revisão"
          : `${fresh} conceitos aguardam a primeira revisão`
        : "Nada pendente ainda",
    startReview: "Revisar →",
    yourFrontier: "Sua fronteira",
    allCaughtUp: "Tudo em dia",
    frontierBody: (subject: string) =>
      `O próximo conceito que você está pronto para aprender em ${subject}.`,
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
    mapStatus: (pct: number) =>
      pct >= 100 ? "Completo" : pct > 0 ? "Em andamento" : "Recém-iniciado",
    masteredPct: (pct: number) => `${pct}% dominado`,
    onFrontier: (n: number) => `${n} na fronteira`,
    exclude: "Excluir este tópico",
    excludeKicker: "Excluir tópico",
    excludeAsk: (subject: string) => `Excluir “${subject}”?`,
    excludeBody:
      "O mapa, seus estados de domínio, seus cartões e tudo que foi gerado para ele são apagados. Sua sequência permanece. Não dá para desfazer.",
    excludeConfirm: "Excluir",
    excludeCancel: "Manter",
  },
} as const;
