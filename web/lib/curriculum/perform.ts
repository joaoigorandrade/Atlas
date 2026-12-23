import { color } from "@/lib/theme";
// ---- Phase · Perform (execution under real conditions) ---------------------
// One real case, carried out end to end, with the work shown. Not "explain the
// procedure" (Feynman) and not "recite its steps" (which is the rehearsal a
// procedure most easily fakes) — the learner runs it, and what is graded is
// what each step actually produced on this case.
//
// Every node runs it; the task's form follows the node's kind
// (docs/PLAN-FLOW.md §3).

import { STATE_COLOR } from "./types";
import { Language } from "@/lib/i18n";

/** How one step of a run was judged: shown well, left out, or wrong. */
export type TeachVerdict = "good" | "skipped" | "confused";

const VERDICT_LABEL: Record<TeachVerdict, string> = {
  good: "Done right",
  skipped: "Skipped",
  confused: "Wrong",
};

const VERDICT_LABEL_PT: Record<TeachVerdict, string> = {
  good: "Feito certo",
  skipped: "Pulado",
  confused: "Errado",
};

/** Language-aware step verdict label for a run's report. */
export function verdictLabel(verdict: TeachVerdict, lang: Language = "en"): string {
  return (lang === "pt-BR" ? VERDICT_LABEL_PT : VERDICT_LABEL)[verdict];
}

/** Green = shown well, grey = skipped, red = wrong. */
export const VERDICT_COLOR: Record<TeachVerdict, string> = {
  good: STATE_COLOR.mastered,
  skipped: STATE_COLOR.unknown,
  confused: STATE_COLOR.gap,
};

/** Perform's accent: a working green — the colour of something being done
 *  rather than discussed. */
export const PERFORM_COLOR = {
  accent: color.phasePerform,
  soft: "rgba(var(--phase-perform),.08)",
  border: "rgba(var(--phase-perform),.32)",
} as const;

/** One thing a correct run on *this* case has to show. Not "understands step
 *  two" — what step two produces here. */
export interface PerformStep {
  id: string;
  /** The step's label in the run report. */
  step: string;
  /** What the learner's work has to show for this step to count as run. */
  mustShow: string[];
  /** True when getting this step wrong invalidates everything after it. The
   *  gate requires it: a run can omit a check, never a load-bearing step. */
  loadBearing: boolean;
  /** The spine items this step exercises. Absent on a run written before spines. */
  spine?: string[];
}

export interface PerformContent {
  nodeId: string;
  nodeLabel: string;
  /** The concrete case, with its real values — the whole brief. */
  task: string;
  /** The nudge offered only if they stall, never a step of the answer. */
  scaffold: string;
  steps: PerformStep[];
}

export interface PerformSession {
  nodeId: string;
  /** The work, as they showed it. */
  work: string;
  /** True once they have taken the nudge. */
  nudged: boolean;
  /** The checker's read on the whole run. */
  response: string;
  pending: boolean;
  /** Verdict per step id — empty until the run is checked. */
  ran: Record<string, TeachVerdict>;
  /** Their own work that earned each finding. */
  quotes: Record<string, string>;
  reported: boolean;
  /** The steps the previous run broke at, quoted on the re-run's report
   *  (W1.4). Absent on a first run, and on every session saved before it. */
  previous?: string[];
  /** Set once a failed run is being fixed in place: the steps it broke at.
   *  One fix per case — a second failure gets a new case. Absent on every
   *  session saved before it. */
  fixing?: string[];
  /** Their drawing, as a PNG data URL, read by the checker beside the text.
   *  Absent when nothing is drawn, and on every session saved before it. */
  sketch?: string;
}

export function performStart(nodeId: string): PerformSession {
  return {
    nodeId,
    work: "",
    nudged: false,
    response: "",
    pending: false,
    ran: {},
    quotes: {},
    reported: false,
  };
}

export type PerformAction =
  | { type: "work"; value: string }
  | { type: "sketch"; value: string | undefined }
  | { type: "nudge" }
  | { type: "pending" }
  | {
      type: "report";
      response: string;
      ran: Record<string, TeachVerdict>;
      quotes: Record<string, string>;
      /** True on the streamed verdict frame: the report shows while the
       *  checker's comment is still being written. */
      pending?: boolean;
    }
  | { type: "stream"; text: string }
  | { type: "fix"; steps: string[] }
  | { type: "rerun" };

export function performReducer(
  session: PerformSession,
  action: PerformAction,
): PerformSession {
  switch (action.type) {
    case "work":
      return { ...session, work: action.value };
    case "sketch":
      return { ...session, sketch: action.value };
    case "nudge":
      return { ...session, nudged: true };
    case "pending":
      return { ...session, pending: true, response: "" };
    case "report":
      return {
        ...session,
        pending: !!action.pending,
        reported: true,
        response: action.response,
        ran: action.ran,
        quotes: action.quotes,
      };
    case "stream":
      return { ...session, response: action.text };
    // Fixing keeps the case and the work, and clears the report: the learner
    // corrects the broken steps and submits again. The quotes stay so the view
    // can put the cursor on the line the report already pointed at.
    case "fix":
      return {
        ...session,
        pending: false,
        reported: false,
        response: "",
        ran: {},
        fixing: action.steps,
      };
    // A re-run keeps the case and clears the work: running it again is the
    // point, and the case is the same case.
    case "rerun":
      return performStart(session.nodeId);
    default:
      return session;
  }
}

/** Steps whose result is wrong — not merely absent. */
export function performBroken(
  session: PerformSession,
  content: PerformContent,
): PerformStep[] {
  return content.steps.filter((s) => session.ran[s.id] === "confused");
}

/** How many steps a run may leave out and still pass. */
export const PERFORM_SKIP_ALLOWANCE = 2;

/** Steps the run never carried out — absent, not wrong. */
export function performSkipped(
  session: PerformSession,
  content: PerformContent,
): PerformStep[] {
  return content.steps.filter(
    (s) => !session.ran[s.id] || session.ran[s.id] === "skipped",
  );
}

/**
 * Perform's gate. Any step carried out with a wrong result fails the run, and
 * so does any load-bearing step not carried out right: everything after it
 * rests on it. A right run may leave out up to two of the other steps (a
 * units or plausibility check) and still pass (ponytail: flat allowance; scale
 * it with step count if 6-step runs prove too loose).
 */
export function performPassed(session: PerformSession, content: PerformContent): boolean {
  if (!content.steps.length) return session.reported;
  if (performBroken(session, content).length) return false;
  if (content.steps.some((s) => s.loadBearing && session.ran[s.id] !== "good"))
    return false;
  if (!content.steps.some((s) => session.ran[s.id] === "good")) return false;
  return performSkipped(session, content).length <= PERFORM_SKIP_ALLOWANCE;
}

const PERFORM_COPY = {
  en: {
    kicker: "Perform",
    lead: "Carry it out on this case, the way you would for real.",
    theCase: "The case",
    yourWork: "Your work",
    placeholder: "Work it through — show each step and what it gives you…",
    passed: "Executed under real conditions — the procedure is yours.",
    brokeAt: "The run breaks at a step. A wrong result is a failed run of it.",
    thin: "The run is missing a step it needs.",
    steps: "The steps",
    rerun: "Run it again →",
    fix: "Fix it on this case →",
    fixing: (steps: string) =>
      `Only these steps need work — fix or add them, then submit again: ${steps}.`,
    lastBroke: (steps: string) => `A new case. Last run broke at: ${steps}.`,
    submit: "Submit the run →",
    stuck: "Where do I start?",
    report: "The run",
    advance: "Continue →",
    hint: "⌘↵ to submit",
    judging: "Checking your work…",
    loadBearing: "load-bearing",
    answer: "What it gives on this case",
    write: "Write",
    draw: "Draw",
    undo: "Undo",
    clear: "Clear",
  },
  "pt-BR": {
    kicker: "Perform",
    lead: "Execute neste caso, do jeito que você faria de verdade.",
    theCase: "O caso",
    yourWork: "Sua execução",
    placeholder: "Resolva — mostre cada passo e o que ele produz…",
    passed: "Executado em condições reais — o procedimento é seu.",
    brokeAt: "A execução quebra num passo. Resultado errado é passo falhado.",
    thin: "Falta um passo de que a execução precisa.",
    steps: "Os passos",
    rerun: "Executar de novo →",
    fix: "Corrigir neste caso →",
    fixing: (steps: string) =>
      `Só estes passos precisam de ajuste — corrija ou complete e envie de novo: ${steps}.`,
    lastBroke: (steps: string) => `Um caso novo. A última execução quebrou em: ${steps}.`,
    submit: "Enviar a execução →",
    stuck: "Por onde começo?",
    report: "A execução",
    advance: "Continuar →",
    hint: "⌘↵ para enviar",
    judging: "Conferindo sua execução…",
    loadBearing: "essencial",
    answer: "O que ele dá neste caso",
    write: "Escrever",
    draw: "Desenhar",
    undo: "Desfazer",
    clear: "Limpar",
  },
} as const;

export function performCopy(lang: Language = "en") {
  return PERFORM_COPY[lang];
}
