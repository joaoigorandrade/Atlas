// NodeDetail's copy.
//
// Its own file on the `crucibleCopy` / `retainCopy` precedent: a table outside
// its component is one `tests/i18nCoverage.test.ts` covers, which is what
// catches a line that came out identical in both languages.

import type { NodeState, PhaseId } from "@/lib/curriculum";

export const STRINGS = {
  en: {
    // The phase half comes from the node's own plan (`primaryPhase`) — a fixed
    // "Continue · Feynman" named a phase the button no longer opens.
    cta: {
      frontier: (phase: string) => `Begin · ${phase}`,
      learning: (phase: string) => `Continue · ${phase}`,
      shaky: (phase: string) => `Re-attempt · ${phase}`,
      mastered: () => "Review now",
      gap: () => "Fix this gap",
      unknown: () => "Locked",
    } as Record<NodeState, (phase: string) => string>,
    phaseSpiral: "Steps",
    minutes: (n: number) => `~${n} min`,
    minutesLeft: (n: number) => `about ${n} min left`,
    /** What each phase is for, in the learner's terms. */
    purpose: {
      consume: "Read it, a section at a time",
      explain: "See it put into plain words",
      perform: "Use it on a real case",
      retain: "Keep it with short reviews",
    } as Record<PhaseId, string>,
    redo: "Redo",
    readingProgress: (read: number, total: number) => `${read} of ${total} read`,
    resumeReading: "Resume reading",
    closeGap: (label: string) => `Close gap · ${label}`,
    walkOn: (label: string) => `Next stop · ${label} →`,
    learnThis: (label: string) => `Learn first · ${label} →`,
    doFirst: (phase: string) => `Do ${phase} first`,
    skipTo: (phase: string) => `Skip to ${phase} →`,
    skipKnown: "I already know this — prove it",
    proveNow: (phase: string) => `You knew all of it — prove it in ${phase} →`,
    walkLadder: (phase: string) =>
      phase ? `Walk the ladder · ${phase}` : "Walk the ladder",
    openGaps: "Open gaps · spawned from failures",
    repair: "Targeted repair",
    repairStep: "Socratic pass",
    repairNote: "one pass · closes this gap",
    spawnedFrom: "Spawned from",
    learnFirst: "Learn these first",
    prerequisites: "Prerequisites",
    unlocks: "Unlocks",
    ledHere: "What led here",
    ledTo: "What it led to",
    finishFirst: "Finish first",
    thenComes: "Then comes",
    levels: "Levels",
    levelLocked: "Reached by going deeper",
    goDeeper: (level: string) => `Go deeper · Level ${level}`,
  },
  "pt-BR": {
    cta: {
      frontier: (phase: string) => `Começar · ${phase}`,
      learning: (phase: string) => `Continuar · ${phase}`,
      shaky: (phase: string) => `Tentar de novo · ${phase}`,
      mastered: () => "Revisar agora",
      gap: () => "Corrigir esta lacuna",
      unknown: () => "Bloqueado",
    } as Record<NodeState, (phase: string) => string>,
    phaseSpiral: "Etapas",
    minutes: (n: number) => `~${n} min`,
    minutesLeft: (n: number) => `faltam uns ${n} min`,
    purpose: {
      consume: "Leia, uma seção por vez",
      explain: "Veja dito em palavras simples",
      perform: "Use num caso real",
      retain: "Guarde com revisões curtas",
    } as Record<PhaseId, string>,
    redo: "Refazer",
    readingProgress: (read: number, total: number) => `${read} de ${total} lidas`,
    resumeReading: "Retomar a leitura",
    closeGap: (label: string) => `Fechar lacuna · ${label}`,
    walkOn: (label: string) => `Próxima parada · ${label} →`,
    learnThis: (label: string) => `Antes, aprenda · ${label} →`,
    doFirst: (phase: string) => `Fazer ${phase} primeiro`,
    skipTo: (phase: string) => `Pular para ${phase} →`,
    skipKnown: "Eu já sei isso — provar",
    proveNow: (phase: string) => `Você já sabia tudo — prove no ${phase} →`,
    walkLadder: (phase: string) =>
      phase ? `Seguir a escada · ${phase}` : "Seguir a escada",
    openGaps: "Lacunas abertas · geradas por falhas",
    repair: "Reparo direcionado",
    repairStep: "Passagem socrática",
    repairNote: "uma passagem · fecha esta lacuna",
    spawnedFrom: "Originado de",
    learnFirst: "Aprenda isso primeiro",
    prerequisites: "Pré-requisitos",
    unlocks: "Desbloqueia",
    ledHere: "O que levou até aqui",
    ledTo: "No que isso deu",
    finishFirst: "Termine isso antes",
    thenComes: "Depois vem",
    levels: "Níveis",
    levelLocked: "Alcançado indo mais fundo",
    goDeeper: (level: string) => `Ir mais fundo · Nível ${level}`,
  },
} as const;
