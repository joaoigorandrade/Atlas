// ---- kind: perform ---------------------------------------------------------
// One real case with real values, and the steps a correct run of it has to
// show. The rubric rows here are not points of an explanation — they are the
// things the work itself must contain, on this case.
//
// `loadBearing` is what makes the grader Perform's own: a step whose result
// everything after it depends on must actually have been carried out right,
// while a sanity check the learner skipped makes the run thinner, not wrong.
// The run's form follows the node's kind (`PERFORM_FORM`).

import { generateSalvaging } from "./salvage";
import { knownIds, runCase, spineNote } from "./spineNote";
import { amend, proofread } from "./proof";
import { ownMethod } from "./verify";
import { cellNote } from "./cellNote";
import {
  type Boundary,
  arr,
  boundaryNote,
  fail,
  filled,
  GIVENS_NOTE,
  domainNote,
  kindNote,
  languageNote,
  obj,
  user,
} from "./common";
import {
  JUDGE_SYSTEM,
  learnerText,
  validateFeynmanJudgement,
  type FeynmanJudgement,
} from "./judge";
import {
  spineIds,
  type Cell,
  type Domain,
  type NodeKind,
  type PerformContent,
  type Spine,
} from "@/lib/curriculum";
import { Language } from "@/lib/i18n";
import { ChatMessage, generateJson } from "@/lib/server/openrouter";
import { StreamFrame } from "@/lib/server/stream";

/** How many steps one run is graded on. */
export const PERFORM_STEP_BOUNDS = { min: 3, max: 6 } as const;

export function validatePerform(nodeId: string, nodeLabel: string, spine?: Spine) {
  const known = new Set(spine ? spineIds(spine) : []);
  return (raw: unknown): PerformContent => {
    const root = obj(raw, "payload");
    const steps = arr(
      root.steps,
      "steps",
      PERFORM_STEP_BOUNDS.min,
      PERFORM_STEP_BOUNDS.max,
    ).map((v, i) => {
      const s = obj(v, `steps[${i}]`);
      const exercised = knownIds(s.spine, known);
      return {
        id: `pf-${nodeId}-${i + 1}`,
        step: filled(s.step, `steps[${i}].step`),
        mustShow: arr(s.mustShow, `steps[${i}].mustShow`, 1, 3).map((m, j) =>
          filled(m, `steps[${i}].mustShow[${j}]`),
        ),
        loadBearing: s.loadBearing !== false,
        ...(exercised.length ? { spine: exercised } : null),
      };
    });
    // A run with no load-bearing step has no gate at all — everything would be
    // skippable and the phase would pass on an empty page.
    if (!steps.some((s) => s.loadBearing))
      fail("at least one step must be loadBearing — otherwise the run has no gate");
    return {
      nodeId,
      nodeLabel,
      task: filled(root.task, "task"),
      scaffold: filled(root.scaffold, "scaffold"),
      steps,
    };
  };
}

/** What a run owes its spine: a load-bearing step that names no idea is a miss
 *  nothing can be traced back from. A check of units may name none. */
function untagged(run: PerformContent, spine?: Spine): string | null {
  if (!spine) return null;
  const at = run.steps.flatMap((s, i) => (s.loadBearing && !s.spine ? [i] : []));
  return at.length
    ? `${at.map((i) => `steps[${i}]`).join(", ")} must list in "spine" which of ${spineIds(
        spine,
      )
        .filter((id) => /^[KE]/.test(id))
        .join(", ")} it puts to work`
    : null;
}

export interface PerformParams extends Boundary {
  topic: string;
  nodeId: string;
  nodeLabel: string;
  language?: Language;
  nodeKind?: NodeKind;
  domain?: Domain;
  /** The node's cell — `cellNote`; server-stamped, never from a client. */
  cell?: Cell;
  /** How many runs this node has had — server-stamped from the attempts log. */
  rerun?: number;
  /** The lesson the learner read for this node — server-stamped, see `withNodeCell`. */
  lesson?: string;
}

export async function generatePerform(params: PerformParams): Promise<PerformContent> {
  // W2.4: a case a prerequisite's method cracks is written again, once. Only
  // a procedure has a method a prerequisite's could stand in for.
  const run =
    params.nodeKind && params.nodeKind !== "procedure"
      ? await writePerform(params)
      : await ownMethod(
          params,
          (c) => c.task,
          () => writePerform(params),
        );
  // A wrong key fails a correct learner, so the case is worked once more by a
  // reader who did not write it.
  const text = [
    run.task,
    run.scaffold,
    ...run.steps.flatMap((s) => [s.step, ...s.mustShow]),
  ].join("\n");
  return amend(run, await proofread({ ...params, text }));
}

/**
 * What one run IS, per kind (docs/PLAN-FLOW.md §3): a procedure is carried
 * out, a concept is applied to a case near its boundary, a principle predicts
 * and traces, a fact is retrieved and used. The rest of the prompt — the key,
 * the work-first check, load-bearing — is the same for all four.
 */
const PERFORM_FORM: Record<NodeKind, { run: string; steps: string; scaffold: string }> = {
  procedure: {
    run: "the learner is given ONE concrete case and carries the procedure out on it end to end, showing their work the way they would for real.",
    steps:
      'One step per subgoal of the procedure, in order. "step" names the subgoal in 3-6 words, in the vocabulary the lesson used ("Form the augmented matrix", never "Step 2"), so that the report teaches the procedure\'s shape. Its method is the one the concept names and nothing lighter: a case a prerequisite\'s method already cracks (two unknowns solved by substitution when the concept is row reduction) is the wrong case — size it until only this method works.',
    scaffold: "the first subgoal to reach",
  },
  concept: {
    run: "the learner is given ONE concrete case that sits near the concept's boundary — close enough that a half-understanding gets it wrong — and decides whether and how the concept applies, condition by condition.",
    steps:
      'One step per defining condition of the concept, checked against the case, then a last step for the verdict. "step" names the condition in 3-6 words, in the lesson\'s vocabulary. Each step\'s "mustShow" is the fact of the case that decides that condition; the verdict\'s is the conclusion and the condition that settles it.',
    scaffold: "the first condition to check",
  },
  principle: {
    run: "the learner is given ONE concrete situation in which one part of the mechanism changes, predicts what happens, then traces the cause from the change to the outcome.",
    steps:
      'A first step for the prediction, then one step per link of the causal chain, in order. "step" names the link in 3-6 words, in the lesson\'s vocabulary. Each step\'s "mustShow" is what that link produces in this situation — a direction, a value, a state.',
    scaffold: "the first link to follow",
  },
  fact: {
    run: "the learner is given ONE concrete decision or situation that needs the fact, and has to retrieve it, use it to decide, and check the result.",
    steps:
      'Three steps, in order: retrieve the fact, apply it to the case, check the decision. "step" names each in 3-6 words. The retrieve step\'s "mustShow" is the fact itself; the apply step\'s is the decision it gives on this case.',
    scaffold: "what to recall first",
  },
};

/**
 * The case and its hidden answer key, structured around what the run is for.
 *
 * - The steps are the run's SUBGOALS, named in the lesson's vocabulary: the
 *   learner only sees them in the report afterwards, so the report is where
 *   the concept's shape is learned.
 * - `mustShow` carries the correct VALUE wherever a step produces one, so the
 *   judge compares against a key (reference-guided grading). The model solves
 *   and checks the case in `work` first — dropped by the validator — because a
 *   wrong key fails a correct learner and is then shown as "the answer".
 * - The case is sized in minutes, with clean numbers: an oversized case spends
 *   the learner's time on arithmetic, which is not what this rung measures.
 * - The fixed rules come first and this concept — its form, its notes and the
 *   whole lesson — last, so the rules are a prefix every case shares.
 *
 * With a spine, WHICH case is not the model's to pick: the first run is the
 * situation met most often, and each re-run the next one with a boundary in it
 * (`runCase`). The spine's terms and ideas then say what may be asked for, which
 * is what the whole lesson's text (`lessonNote`) stands in for without one.
 *
 * No `interestNote`: a run has no analogy to flavour, and the prompt never
 * used the interests for anything else (they are also out of the key; job.ts).
 */
async function writePerform(params: PerformParams): Promise<PerformContent> {
  const { topic, nodeLabel, language = "en" } = params;
  // An unclassified node ran as a procedure before kinds reached this prompt.
  const { spine, rerun = 0 } = params;
  const form = PERFORM_FORM[params.nodeKind ?? "procedure"];
  return generateSalvaging(
    user(
      `Write a PERFORM pass for one concept — given at the end under THIS CONCEPT, with what this run is for that kind of concept. The learner works ONE concrete case, showing their work the way they would for real. Beside the case they see the step NAMES, never what each must show.

THE CASE ("task"):
- Self-contained and specific: a real situation with everything needed to work it, in a sentence or two — values with their units wherever it is worked with values. It ends on what the learner has to come up with. "A shop has rising costs; analyse them" is a topic; "A shop pays 900 a month in rent and 4 for each mug it sells at 10. How many mugs cover the month?" is a case.
- It never names the steps, their order or the method.
- Sized to be worked in about 5-10 minutes by someone who has the concept: a run, not a project. Choose values that keep the arithmetic clean, so that the hard part is the concept, not the sums.
${GIVENS_NOTE}

WORK IT FIRST ("work", written before the steps; the learner never sees it): solve the case yourself, end to end, then check the result a second way (substitute it back, or reach it by another method). If the two disagree, fix the case and solve it again. Everything in "mustShow" is copied from this checked work.

THE STEPS are the answer key the run is graded against, and each one is a line of the learner's report.
- "step": they read it before they start, so it names what to reach and never gives away what comes out ("Compare the two rates", not "See that the second rate is higher").
- "mustShow": 1-3 specific, checkable things the work must contain at this step, each with its correct value or finding on THIS case ("x = 3", "the net force, 14 N", "the letter is later than the council it cites") — so the run is checked against a key, not re-derived. Never "understands", "explains" or "sets up correctly". Prefer what every correct route produces — what the case asks for, each subgoal's result — over artifacts of one route (which row you pivot on, the order you combine terms): the judge counts another valid route as "good", so the key must not depend on yours.
- "loadBearing": false only when everything after the step would still be correct without it — a units check, a plausibility check, a stated assumption. Every step that feeds the next is load-bearing, and at least one must be. A run fails when a load-bearing step is missing, so a step that only sets up notation — naming the unknowns, choosing a direction or a sign convention — is never load-bearing: another valid route skips it.${
        spine
          ? `
- "spine": the ids, from the <spine> at the end, of what the step puts to work — usually one K, or the E it turns on.`
          : ""
      }

"scaffold" is offered ONLY if they stall: one sentence naming where to start, never its result.

Return JSON:
{
  "task": "…",
  "work": "…",          // the solution, then the second-way check
  "scaffold": "…",
  "steps": [
    { "step": "…", "mustShow": ["…"], "loadBearing": true${spine ? ', "spine": ["K1"]' : ""} },
    ...
  ]   // ${PERFORM_STEP_BOUNDS.min}-${PERFORM_STEP_BOUNDS.max} steps
}

THIS CONCEPT: "${nodeLabel}", within "${topic}". For it, ${form.run}
THE STEPS for it: ${form.steps}
Its "scaffold" names ${form.scaffold}.${
        rerun
          ? `\nThe learner has already run this on a case like this ${rerun} time(s) and seen the report. Same concept, different values and a different surface — nothing from an earlier case may carry over as an answer.`
          : ""
      }
${boundaryNote(params, false)}${kindNote(params.nodeKind, "perform")}${domainNote(params.domain, "perform")}${cellNote(params.cell, "perform")}
Where a note about this concept differs from the rules above, the note wins — and where two notes differ, the domain note wins.${
        spine
          ? runNote(
              spine,
              rerun,
              // Judged at its boundary, or hard enough to need one (`cellNote`).
              params.nodeKind === "concept" || params.cell?.[1] === "3",
            )
          : ""
      }${lessonNote(params.lesson)}${languageNote(language)}`,
    ),
    validatePerform(params.nodeId, nodeLabel, spine),
    (run) => untagged(run, spine),
    { label: "perform" },
  );
}

/** The run's own case, and the toolkit it is held to. */
function runNote(spine: Spine, rerun: number, atBoundary: boolean): string {
  const { situation, edge } = runCase(spine, rerun, atBoundary);
  return `
${spineNote(spine, "perform")}
${
  situation
    ? `THE SITUATION for this run, already chosen: "${situation.situation}" Make it one specific case of that, with its own values or particulars.${
        edge
          ? ` Build it so that ${edge.id} decides it ("${edge.condition}" → "${edge.whatChanges}"). The task states the fact that triggers this without pointing at it, and the step where it matters is load-bearing.`
          : ""
      }
`
    : ""
}THE TOOLKIT: the case is workable, and every mustShow is reachable, with the key ideas and terms above and what was already taught before this concept. Use their notation and method names exactly. Never require a formula, a technique, an option or a name that is in neither: that grades outside knowledge, not the concept.`;
}

/** The run tests what the lesson taught. Without this the case was written
 *  from the label alone, and graded commands and options the lesson never showed. */
function lessonNote(lesson: string | undefined): string {
  if (!lesson) return "";
  return `

WHAT THE LEARNER READ on this concept — the whole lesson, verbatim:
"""
${lesson}
"""
The run tests THIS lesson. The case must be workable with the commands, operations, rules and notation the lesson (or a concept already taught) actually showed, and every mustShow must be something it taught them to do or read. Never require a command, option, flag, formula or technique it never showed — a run that turns on one grades outside knowledge, not the concept. Change the values and the situation, not the toolkit. Where the lesson and anything above disagree on what may be asked for, the lesson wins: an idea or a boundary listed above that it never taught is not tested, and a chosen situation or boundary that needs one gives way to the nearest one it did teach.`;
}

// ---- the grader ------------------------------------------------------------

interface JudgePerformParams {
  topic: string;
  nodeLabel: string;
  /** The case they were given. */
  task: string;
  rubric: Array<{ subPoint: string; mustConvey: string[] }>;
  work: string;
  /** Their drawing, a PNG data URL — sent as an image beside the text. */
  sketch?: string;
  language?: Language;
}

function performJudgeMessages(params: JudgePerformParams): ChatMessage[] {
  const { topic, nodeLabel, task, rubric, work, sketch, language = "en" } = params;
  const rows = rubric
    .map((r, i) => `${i}. ${r.subPoint} — the work must show: ${r.mustConvey.join("; ")}`)
    .join("\n");
  return [
    JUDGE_SYSTEM,
    {
      role: "user",
      image: sketch,
      content: `The learner just worked one concrete case on "${nodeLabel}" (topic: ${topic}) end to end, showing their work.

The case: """${task}"""

The answer key — what a correct run shows at each step, with the correct values where a step produces one:
${rows}

Their work:
${learnerText("work", work)}
${
  sketch
    ? `
Their work also includes a drawing (the attached image). Read it as part of the run: values, labels, diagrams and arrows in it count as shown work, exactly like the text. Quote only from the written work; when a step's evidence is only in the drawing, leave its \`quote\` empty.
`
    : ""
}
Rule every step, by index. Compare the work against the key, and check the arithmetic and the units yourself: where the key gives a value, the learner's must equal it (an equivalent form — 0.5 for 1/2, a different but valid order of operations — still matches).
- "good": the work carries this step out and its result is right. A different valid method that reaches the right result is "good", and so is a step done without being named, when a later correct result could not exist without it — you are checking the run, not a preferred route.
- "skipped": the step is missing from the run, and nothing in it shows it was done.
- "confused": the step was carried out and its result is WRONG. A correct method with a wrong number is "confused", and a right final answer reached through a wrong intermediate value is still a wrong intermediate value.
In each row, write \`quote\` BEFORE \`verdict\`: for a step you are about to rule "confused", the exact fragment of their work, under 20 words, that the ruling rests on; for "skipped" and "good", leave it empty.

Return \`jargon\` as an empty array.

In \`response\`, 2-4 sentences, as someone checking the work. First where the run holds, in a clause, then where it first breaks — name the step by its name, never by its index (the learner sees no step 0), quote what they wrote there, and say what is wrong with it. End on the next move: the rule to apply and where to restart from, never the corrected value, because the learner may come back to this same case. On a clean run, name the decision that made it clean. "The sign flips when you move 6 across; redo it from that line" is a next move; "review the concept" is not.

Return JSON: {"verdicts": [{"i": 0, "quote": "...", "verdict": "good" | "skipped" | "confused"}, ...one per step], "response": "...", "jargon": []}${languageNote(language)}`,
    },
  ];
}

export async function judgePerform(
  params: JudgePerformParams,
): Promise<FeynmanJudgement> {
  return generateJson(
    performJudgeMessages(params),
    validateFeynmanJudgement(params.rubric.length),
    { label: "judge-perform", role: "judge" },
  );
}

/** One frame, the full judgement. Verdict-first streaming ruled each step
 *  before checking any arithmetic: a correct run by another valid route (source
 *  transformation where the key used nodal equations) showed "wrong" on two
 *  steps, with a "fix it" button, until the full judge overruled it. A gate
 *  graded on numbers waits for the reasoned verdict. */
export async function* judgePerformStream(
  params: JudgePerformParams,
): AsyncGenerator<StreamFrame> {
  yield { p: "judgement", v: await judgePerform(params) };
}
