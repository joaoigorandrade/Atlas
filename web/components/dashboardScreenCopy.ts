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
    cardsDue: (n: number) => `${n} card${n === 1 ? "" : "s"} due`,
    // `fresh` concepts wait on a first review: "nothing" would contradict the body.
    nothingDueYet: (fresh = 0) =>
      fresh
        ? `${fresh} concept${fresh === 1 ? "" : "s"} awaiting a first review`
        : "Nothing due yet",
    metTodayBody:
      "You've met today's target. New cards surface as memories start to fade.",
    metTodayWaiting: (n: number) =>
      `Today's budget is spent — ${n} card${n === 1 ? "" : "s"} still waiting. They keep until tomorrow, or raise your daily target to take them now.`,
    cardsDueBody: (min: number) =>
      `~${min} min · timed to the moment these memories are about to fade.`,
    // `fresh`: concepts learned but not yet carded — review is waiting on them.
    nothingDueBody: (fresh = 0) =>
      fresh
        ? `${fresh} newly learned concept${fresh === 1 ? "" : "s"} waiting for a first review — that is what keeps ${fresh === 1 ? "it" : "them"} from fading.`
        : "Nothing is due. Cards come due as you finish concepts and as memories start to fade.",
    startReview: "Start review →",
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
    cardsDue: (n: number) => (n === 1 ? "1 cartão pendente" : `${n} cartões pendentes`),
    nothingDueYet: (fresh = 0) =>
      fresh
        ? fresh === 1
          ? "1 conceito aguarda a primeira revisão"
          : `${fresh} conceitos aguardam a primeira revisão`
        : "Nada pendente ainda",
    metTodayBody:
      "Você cumpriu a meta de hoje. Novos cartões surgem à medida que as memórias começam a desvanecer.",
    metTodayWaiting: (n: number) =>
      `A meta de hoje foi cumprida — ${n === 1 ? "1 cartão ainda espera" : `${n} cartões ainda esperam`}. Eles ficam para amanhã, ou aumente sua meta diária para pegá-los agora.`,
    cardsDueBody: (min: number) =>
      `~${min} min · no momento exato em que essas memórias estão prestes a desvanecer.`,
    nothingDueBody: (fresh = 0) =>
      fresh === 1
        ? "1 conceito recém-aprendido espera a primeira revisão — é isso que evita que ele se apague."
        : fresh
          ? `${fresh} conceitos recém-aprendidos esperam a primeira revisão — é isso que evita que eles se apaguem.`
          : "Nada vence agora. Os cartões vencem conforme você conclui conceitos e as memórias começam a desvanecer.",
    startReview: "Iniciar revisão →",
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
