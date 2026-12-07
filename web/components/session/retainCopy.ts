// Retain's copy, lifted out of the view so the file stays under its size
// ceiling. Same `{ en, "pt-BR" }` shape every surface uses — `RetainView` and
// the done-for-today surface both read it through `useT`.

export const STRINGS = {
  en: {
    map: "← Map",
    continent: "← Continent",
    thisNode: "This node",
    retainReview: "Retain · Review",
    doneForToday: "Done for today",
    queueClear: "Queue clear. You ended on a green node.",
    finishedBody:
      "Short, winnable, and it lit something up — the feeling that pulls you back tomorrow. FSRS has already scheduled every card for its next optimal moment.",
    litUpToday: (labels: string) => `Lit up today · ${labels}`,
    dayStreak: (n: number) => (n === 1 ? "day streak" : "day streak"),
    todayIn: "today, in",
    nodesAlive: "nodes alive",
    freezesBanked: (n: number) =>
      `${n} freeze${n === 1 ? "" : "s"} banked — miss a day and the streak still holds.`,
    backToMap: "Back to the map →",
    explainAside: "Explain · quick aside",
    failedReexplainLead:
      "A failed card doesn’t just reschedule — a 30-second re-explanation, right here:",
    reteachNow: "Re-teach now →",
    scheduleReteach: "Schedule re-teach · continue",
    todaysBudget: "Today’s budget",
    dailyTarget: (min: number) => `Today’s review · ${min} min`,
    budgetBody:
      "Your daily goal, in minutes. The deck is every card due — stop whenever you like; what you leave stays due for next time.",
    retentionHealth: "Retention health · FSRS forecast",
    flipHint:
      "answer it in your head first — then say how sure you are to show the answer",
    showAnswer: "Show answer · how sure are you?",
    queueNew: "New",
    queueLearning: "Learning",
    queueReview: "To review",
    asideKey: "E",
    cardOf: (i: number, n: number) => `Card ${i} of ${n}`,
    fsrsNote:
      "FSRS predicts recall per card and surfaces each at its optimal spacing — not fixed SM-2 steps.",
    undo: "Undo",
    undoHint: "Take back the last answer",
    suspend: "Suspend card",
    suspendHint: "Wrong or useless? Take it out of rotation",
  },
  "pt-BR": {
    map: "← Mapa",
    continent: "← Continente",
    thisNode: "Este nó",
    retainReview: "Retain · Revisão",
    doneForToday: "Terminado por hoje",
    queueClear: "Fila zerada. Você terminou num nó verde.",
    finishedBody:
      "Curto, vencível, e acendeu alguma coisa — a sensação que te traz de volta amanhã. O FSRS já agendou cada card para seu próximo momento ideal.",
    litUpToday: (labels: string) => `Acendeu hoje · ${labels}`,
    dayStreak: (n: number) => (n === 1 ? "dia seguido" : "dias seguidos"),
    todayIn: "hoje, dominados",
    nodesAlive: "nós vivos",
    freezesBanked: (n: number) =>
      `${n} congelamento${n === 1 ? "" : "s"} guardado${n === 1 ? "" : "s"} — perder um dia não quebra a sequência.`,
    backToMap: "Voltar ao mapa →",
    explainAside: "Explicar · aparte rápido",
    failedReexplainLead:
      "Um card que falha não só reagenda — uma reexplicação de 30 segundos, bem aqui:",
    reteachNow: "Reensinar agora →",
    scheduleReteach: "Agendar reensino · continuar",
    todaysBudget: "Orçamento de hoje",
    dailyTarget: (min: number) => `Revisão de hoje · ${min} min`,
    budgetBody:
      "Sua meta diária, em minutos. A fila traz todos os cartões vencidos — pare quando quiser; o que ficar continua vencido para a próxima vez.",
    retentionHealth: "Saúde da retenção · previsão FSRS",
    flipHint:
      "responda de cabeça primeiro — depois diga o quanto tem certeza para ver a resposta",
    showAnswer: "Mostrar resposta · qual a sua certeza?",
    queueNew: "Novos",
    queueLearning: "Aprendendo",
    queueReview: "A revisar",
    asideKey: "E",
    cardOf: (i: number, n: number) => `Card ${i} de ${n}`,
    fsrsNote:
      "O FSRS prevê a lembrança de cada card e o mostra no seu espaçamento ideal — não em passos fixos do SM-2.",
    undo: "Desfazer",
    undoHint: "Voltar atrás na última resposta",
    suspend: "Suspender cartão",
    suspendHint: "Errado ou inútil? Tire-o da rotação",
  },
} as const;
