// The spine ledger's copy — a table outside its component, so
// `tests/i18nCoverage.test.ts` covers it.

export const STRINGS = {
  en: {
    title: "What this concept holds",
    show: "Show",
    hide: "Hide",
    tally: (held: number, total: number) => `${held} of ${total} shown`,
    ideas: "Key ideas",
    cases: "Where you'll use it",
    edges: "Where it bends",
    traps: "Common traps",
    terms: "The words it uses",
    held: "You have shown this",
    missed: "Missed last time",
    untested: "Not asked yet",
    truth: "In fact",
    unread: "The rest opens once you have read it.",
    countIdeas: (n: number) => (n === 1 ? "1 key idea" : `${n} key ideas`),
    countEdges: (n: number) => (n === 1 ? "1 place it bends" : `${n} places it bends`),
    countTraps: (n: number) => (n === 1 ? "1 common trap" : `${n} common traps`),
  },
  "pt-BR": {
    title: "O que este conceito reúne",
    show: "Mostrar",
    hide: "Ocultar",
    tally: (held: number, total: number) => `${held} de ${total} demonstrados`,
    ideas: "Ideias-chave",
    cases: "Onde você vai usar",
    edges: "Onde a regra cede",
    traps: "Armadilhas comuns",
    terms: "As palavras que ele usa",
    held: "Você já demonstrou",
    missed: "Errou da última vez",
    untested: "Ainda não perguntado",
    truth: "Na verdade",
    unread: "O resto abre depois da leitura.",
    countIdeas: (n: number) => (n === 1 ? "1 ideia-chave" : `${n} ideias-chave`),
    countEdges: (n: number) =>
      n === 1 ? "1 ponto em que a regra cede" : `${n} pontos em que a regra cede`,
    countTraps: (n: number) => (n === 1 ? "1 armadilha comum" : `${n} armadilhas comuns`),
  },
} as const;
