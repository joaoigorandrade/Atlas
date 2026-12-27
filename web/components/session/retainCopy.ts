// Retain's copy, lifted out of the view so the file stays under its size
// ceiling. Same `{ en, "pt-BR" }` shape every surface uses — `RetainView` and
// the done-for-today surface both read it through `useT`.

export const STRINGS = {
  en: {
    map: "← Map",
    continent: "← Continent",
    home: "← Home",
    thisNode: "This node",
    retainReview: "Retain · Review",
    doneForToday: "Done for today",
    finishedBody:
      "Every card you answered is already set for the day you would start to forget it.",
    litUpToday: (labels: string) => `Learned today: ${labels}.`,
    dayStreak: (n: number) => (n === 1 ? "day in a row" : "days in a row"),
    nodesAlive: (n: number) => (n === 1 ? "concept held" : "concepts held"),
    freezesBanked: (n: number) =>
      `${n} freeze${n === 1 ? "" : "s"} banked: miss a day and the streak still holds.`,
    leave: {
      map: "Back to the map →",
      continent: "Back to the continent →",
      home: "Back to the dashboard →",
    },
    explainAside: "Explain it, a quick aside",
    failedReexplainLead: "Here it is again, another way",
    reteachNow: "Read the concept again now",
    scheduleReteach: "Continue →",
    todaysBudget: "Today",
    dailyTarget: (done: number, total: number) => `${done} of ${total} cards answered`,
    budgetBody: "Stop whenever you like. What you leave stays due for next time.",
    retentionHealth: "Your memory",
    forecast: { due: "Due now", soft: "Due this week", solid: "Safe for a month" },
    showAnswer: "How sure are you? Tap to see the answer.",
    queueNew: "New",
    queueLearning: "Learning",
    queueReview: "To review",
    asideKey: "E",
    cardOf: (i: number, n: number) => `Card ${i} of ${n}`,
    scheduleNote:
      "Each card comes back just before you would forget it, so the gaps grow as you remember.",
    undo: "Undo",
    undoHint: "Take back the last answer",
    suspend: "Suspend card",
    suspendHint: "Wrong or useless? Take it out of rotation",
  },
  "pt-BR": {
    map: "← Mapa",
    continent: "← Continente",
    home: "← Início",
    thisNode: "Este nó",
    retainReview: "Retain · Revisão",
    doneForToday: "Terminado por hoje",
    finishedBody:
      "Cada cartão que você respondeu já está marcado para o dia em que você começaria a esquecê-lo.",
    litUpToday: (labels: string) => `Aprendido hoje: ${labels}.`,
    dayStreak: (n: number) => (n === 1 ? "dia seguido" : "dias seguidos"),
    nodesAlive: (n: number) => (n === 1 ? "conceito retido" : "conceitos retidos"),
    freezesBanked: (n: number) =>
      `${n} congelamento${n === 1 ? "" : "s"} guardado${n === 1 ? "" : "s"}: perder um dia não quebra a sequência.`,
    leave: {
      map: "Voltar ao mapa →",
      continent: "Voltar ao continente →",
      home: "Voltar ao início →",
    },
    explainAside: "Explicar, um aparte rápido",
    failedReexplainLead: "De novo, de outro jeito",
    reteachNow: "Reler o conceito agora",
    scheduleReteach: "Continuar →",
    todaysBudget: "Hoje",
    dailyTarget: (done: number, total: number) =>
      `${done} de ${total} cartões respondidos`,
    budgetBody: "Pare quando quiser. O que ficar continua para a próxima vez.",
    retentionHealth: "Sua memória",
    forecast: {
      due: "Para hoje",
      soft: "Para esta semana",
      solid: "Firmes por um mês",
    },
    showAnswer: "Quanta certeza você tem? Toque para ver a resposta.",
    queueNew: "Novos",
    queueLearning: "Aprendendo",
    queueReview: "A revisar",
    asideKey: "E",
    cardOf: (i: number, n: number) => `Cartão ${i} de ${n}`,
    scheduleNote:
      "Cada cartão volta pouco antes de você esquecê-lo, então os intervalos crescem conforme você lembra.",
    undo: "Desfazer",
    undoHint: "Voltar atrás na última resposta",
    suspend: "Suspender cartão",
    suspendHint: "Errado ou inútil? Tire-o da rotação",
  },
} as const;
