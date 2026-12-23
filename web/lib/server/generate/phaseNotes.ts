// ---- how a kind, and a domain, wants a phase written ------------------------
// Two of the levers on a per-node prompt, split from `common.ts` (which
// re-exports them): the tables change row by row, for reasons of their own.
// The third is `cellNote`.

import type { Domain, NodeKind, PhaseId } from "@/lib/curriculum";

/**
 * How this kind of concept wants this phase written.
 *
 * The second lever. Which phases a node runs is half of it; a phase that every
 * plan contains still has to be written differently for a definition than for
 * a procedure — a `fact` does not want a worked example, and a `procedure`'s
 * worked example IS the material.
 *
 * `concept` returns "" everywhere on purpose: it is what every node was before
 * kinds existed, so an existing map's prompts are byte-identical and its cached
 * rows stay valid. That is also why `nodeKind` is omitted from the cache key
 * when it is `concept` (see `job.ts`) — no VERSION bump, no abandoned table.
 *
 * Perform has no rows on purpose: a kind does not adjust a run, it decides what
 * a run IS, so all of it is in `PERFORM_FORM` (`perform.ts`).
 * ponytail: Retain is missing because its `nodes` carry no kind — wire it when
 * they do.
 */
export function kindNote(kind: NodeKind | undefined, phase: PhaseId): string {
  const note = kind && kind !== "concept" ? (KIND_NOTES[kind][phase] ?? "") : "";
  return note ? `\n${note}\n` : "";
}

/** Per-kind prompt guidance, by phase. Partial by design: a phase no kind
 *  wants to steer has no row, and every kind falls through to "". */
const KIND_NOTES: Record<
  Exclude<NodeKind, "concept">,
  Partial<Record<PhaseId, string>>
> = {
  fact: {
    explain:
      "THIS CONCEPT IS A FACT. The problem card says why it is worth having at hand; the analogy is a memory hook rather than a mechanism, and its breaks says what the hook gets wrong; the order is the fact, why it is worth having, then where it turns up.",
    consume:
      // Not "no worked example": `validateConsumeSection` requires one on every
      // section, so a model that obeyed had every section dropped, the stream
      // emptied, the single-shot fallback failed twice, and the learner got a
      // 502 on four billed calls. The figure half is safe — that one really is
      // optional. Keep the example small rather than asking for it to be gone.
      "THIS CONCEPT IS A FACT — an association to remember, not a mechanism to follow. One section gives the fact with a hook that makes it stick (where the name or the value comes from, when there is a true story there); the other shows where it turns up. NO figure: there is no structure to draw. Keep each worked example to the shortest thing that shows the fact in use, and each body to its 2-paragraph minimum.",
  },
  procedure: {
    explain:
      "THIS CONCEPT IS A PROCEDURE. The order is the procedure's own steps, each named by the purpose it serves, and the check-back asks the listener which step comes next on a case they have not seen.",
    consume:
      "THIS CONCEPT IS A PROCEDURE — an ordered sequence the learner must be able to carry out. The WORKED EXAMPLE is the material, not an illustration hung off it: show the steps being run, in order, on a real case, and say what each step is for. A figure is worth it only if it carries the order.",
  },
  principle: {
    explain:
      "THIS CONCEPT IS A PRINCIPLE. The order is the causal chain, one link per idea, and the check-back asks the listener to predict what changes when one link changes.",
    consume:
      "THIS CONCEPT IS A PRINCIPLE — a causal relation or multi-stage mechanism. Give the mechanism and its derivation, not just the statement. Carry the causal chain in a figure as soon as it has two or more stages: each node a stage, each edge what that stage hands the next.",
  },
};

/**
 * How this DOMAIN wants this phase written — the third lever.
 *
 * `kindNote` says a procedure's worked example is the material. This says what
 * counts as evidence at all, which `kind` cannot express: a `procedure` in
 * `formal` is a derivation checked by rules, the same `procedure` in `craft` is
 * work done away from the screen and reported back afterwards. Same kind, same
 * phase, two different passes.
 *
 * `general` returns "" everywhere on purpose, the way `concept` does for kinds:
 * it is what every node was before this axis existed, so an existing map's
 * prompts stay byte-identical and its cached rows stay addressable (which is
 * why `domainOf` omits it from the cache key in `job.ts`).
 *
 * Partial by design. A (domain, phase) pair the domain has nothing special to
 * say about has no row and falls through to "".
 */
export function domainNote(domain: Domain | undefined, phase: PhaseId): string {
  const note = domain && domain !== "general" ? (DOMAIN_NOTES[domain][phase] ?? "") : "";
  return note ? `\n${note}\n` : "";
}

const DOMAIN_NOTES: Record<
  Exclude<Domain, "general">,
  Partial<Record<PhaseId, string>>
> = {
  formal: {
    explain:
      "THIS IS A FORMAL DOMAIN. The analogy carries the STRUCTURE, and its breaks is the condition the statement needs that the analogy does not have. The check-back has one answer that can be worked out, with its values given.",
    consume:
      "THIS IS A FORMAL DOMAIN — a claim here is settled by DERIVING it from stated rules. Work the example all the way through with real values so the learner sees every line. Never leave a step on trust: where a result is used without its derivation, say in a clause why it holds.",
    perform:
      "THIS IS A FORMAL DOMAIN. The run produces a definite VALUE or expression, so the case must have exactly one correct answer and the final step must state it plainly — it is checked arithmetically, not read as prose. Name the intermediate quantity each step produces.",
  },
  executable: {
    explain:
      "THIS IS AN EXECUTABLE DOMAIN. The check-back shows a short piece of the thing and asks what happens when it runs. The reply that clears up the belief points at something the listener can run and watch.",
    consume:
      "THIS IS AN EXECUTABLE DOMAIN — a claim here is settled by RUNNING it. Show the thing running, and show it failing: the failure mode teaches more than the happy path. Never describe behaviour the learner could simply be shown.",
    perform:
      "THIS IS AN EXECUTABLE DOMAIN. The work must be something that RUNS, and the steps are what a correct run produces — an output, a passing check, a handled failure — never a description of the approach.",
  },
  empirical: {
    explain:
      "THIS IS AN EMPIRICAL DOMAIN. Say what was observed before what explains it. The reply that clears up the belief names an observation the belief gets wrong, not an authority who rejects it.",
    perform:
      "THIS IS AN EMPIRICAL DOMAIN. The case gives readings with their units, as someone at the bench, the bedside or the desk would have them. Each mustShow is a value read from them or what that value rules out, and one step says what the result does NOT show.",
    consume:
      "THIS IS AN EMPIRICAL DOMAIN — a claim here is settled by MEASUREMENT, and every measurement carries uncertainty. Give the quantity, how it is measured, and what would make the measurement wrong. A mechanism with no observable consequence is not finished.",
  },
  interpretive: {
    explain:
      "THIS IS AN INTERPRETIVE DOMAIN. The typical misconception reads the past through the present, or takes one side's account for the event itself; the analogy's breaks says what those people did not share with us. A contested claim is given to whoever holds it, never stated as settled.",
    perform:
      "THIS IS AN INTERPRETIVE DOMAIN. The case states a dated situation, or describes a document (who wrote it, when, to whom, what it says), with everything the reading needs. Never invent a quotation. The steps are a reader's moves: place it, say what it claims and for whom, say what it can and cannot establish. Each mustShow is settled by what the case itself says, never by one side of a live dispute.",
    consume:
      "THIS IS AN INTERPRETIVE DOMAIN — a claim here is settled by a SOURCE read in context, and honest readers disagree. Anchor the passage to a date spine and to named actors, and say what was MATERIALLY at stake, not only what was argued. Name sources as sources. Where a position is contested, attribute it to who holds it and give that position its strongest form; never adjudicate a question of faith, and never present one tradition's reading as the neutral one.",
  },
  performative: {
    explain:
      "THIS IS A PERFORMATIVE DOMAIN. The order is what to say or do, in the order it is needed, each with the actual words. The misconception is what a beginner says or does by habit; the check-back asks what they would say in a new situation.",
    perform:
      "THIS IS A PERFORMATIVE DOMAIN. The case is a situation to act in — who is there, what the learner wants, how formal it is — and the work is what they would actually say or do, written out. Each mustShow is a form that does the job there, quoted, with the variants that count just as well. Never a rule to explain.",
    consume:
      "THIS IS A PERFORMATIVE DOMAIN — competence here is PRODUCTION, in real time, and explanation is not a substitute for it. Lead with comprehensible material the learner meets in use, slightly beyond what they can already produce. If a rule is worth stating at all, state it in two lines AT THE END, never as the opening. An essay about the skill is the wrong pass entirely.",
  },
  craft: {
    explain:
      "THIS IS A CRAFT DOMAIN. Explain by what the hands do and what the eye or the ear checks. The misconception is the shortcut that looks fine until later; the reply that clears it up says what goes wrong, and when it shows.",
    consume:
      "THIS IS A CRAFT DOMAIN — the work happens AWAY FROM THE SCREEN, on real material, and it is irreversible. Write a BRIEF, not an essay: what this stage produces, the tolerances that matter, the two or three ways it actually goes wrong, and what to have ready before starting. Assume the learner is standing up with tools in reach.",
    perform:
      "THIS IS A CRAFT DOMAIN, so this is a DEBRIEF of work the learner has already done away from the screen — not a task to carry out on the page. The case is the stage they just built; the steps are what their REPORT has to contain for the work to be diagnosable: what fit, what gapped, the measurement of the worst joint, what they would redo. Grade the reported work, and say what the reported symptom implies about the cause.",
  },
};
