// The map prompt: everything that builds the words the model is asked, kept
// apart from the validation and layout that interpret its answer.
//
// The split is not filing — it is the two halves of `map.ts` having genuinely
// different reasons to change. A new domain row or a reworded size rule is a
// prompt edit; a new field on a node is a validator edit. Holding both in one
// file is what pushed it past its ceiling once the domain axis landed.

import { learnerText, sizeRule } from "./common";
import type { GoalKind } from "@/lib/curriculum";
import type { Language } from "@/lib/i18n";

/** The one flow's map: 1-4 concepts, the answer first. */
const MAP_HINT =
  "The learner wants to KNOW this topic and use it — a short map, not a course. Build the smallest map that does that: ONE concept when the topic is one idea, never more than FOUR, each one the learner can understand and try on a real case. ANSWER FIRST: the first concept IS the direct answer to what the learner asked (for 'why is the sea salty?', the origin of sea salt — not the water cycle), with NO prerequisites; any further concept deepens or applies it and lists an earlier one as its prerequisite. When the topic is a tool, method or technique, the map ends with the learner USING it for what it is for — its main application on a real case — not with more ways to manipulate it. Never put background the learner did not ask about in front of the answer.";

export interface MapParams {
  topic: string;
  goal: GoalKind;
  /** Extracted syllabus/outline text that grounds the map (#30), if uploaded. */
  outline?: string;
  /** This topic IS a scope the learner just picked off a too-broad offer, so
   *  the escape hatch is spent — offering it again is the app re-asking a
   *  question it has already been answered. See `mapContext`. */
  scoped?: boolean;
  /** The other maps of this map's continent (`withTopicAxes`) — each owns its
   *  own concepts, so this map must not carry them. */
  neighbours?: string[];
  /** The outline is the section list of the one part the topic names
   *  (`withSyllabus`) — the map's boundary, not a guide to it. */
  part?: boolean;
  /** "Só ir": the learner took a too-broad topic as it is, so the map is its
   *  essential four and the offers never come back. */
  essentials?: boolean;
  language?: Language;
}

/** The band for a request: Pareto sizes by its share, a quick look by its own. */
export const boundsFor = (p: Pick<MapParams, "goal">) => mapNodeBounds(undefined, p.goal);

/** Concept-count band per map: the range the prompt asks for, plus the
 *  validator bounds around it. A Pareto map is deliberately smaller. */
export function mapNodeBounds(
  paretoPct?: number,
  goal?: GoalKind,
): {
  ask: [number, number];
  min: number;
  max: number;
} {
  // The band is wide on purpose and the prompt picks from it: a topic that is
  // one technique is not 12 concepts, and asking for 12 anyway got 12 — the
  // surplus arriving as chapter headings and split hairs.
  // The band is the union across domains, because the prompt carries the
  // per-domain target and the model picks its own row: a Spanish map of 30
  // competencies and a formal map of 12 concepts come back through the same
  // validator. Its job here is catching nonsense (2 nodes, 90 nodes), not
  // enforcing a band the prompt states more precisely.
  if (goal === "glance") return { ask: [1, 4], min: 1, max: 4 };
  if (paretoPct === undefined) return { ask: [6, 16], min: 5, max: 44 };
  // 20% -> ~7 concepts, 50% -> ~12, 80% -> ~17.
  const target = Math.round(4 + (paretoPct / 100) * 16);
  return {
    ask: [target - 1, target + 1],
    min: Math.max(4, target - 3),
    max: target + 4,
  };
}

// "Circuitos elétricos capítulo 2" came back as the whole course: the goal
// hints and the syllabus step both read the book's name and mapped the book.
// A named part is the learner saying where they are — earlier parts are behind
// them, and a gap there surfaces through the checks, not through the map.
const PART_OF_WORK = `If the topic names ONE PART of a larger work — a chapter, section, unit or lecture of a book or course ("capítulo 2", "Ch. 3", "Lecture 5") — map ONLY that part, and the answer-first rule gives way to the part's own order. If the topic itself lists the part's sections or contents, those ARE the part, exactly. Otherwise first recall that part's own sections in that work; every concept comes from those sections. When the part has more sections than this map holds, keep the concepts its capstone needs, the capstone included — never only its first sections. Nothing an earlier part already taught is a concept here, not even as a root (for a textbook's chapter 2, chapter 1's definitions, units and sign conventions are held by the learner), and nothing a later part teaches either. A topic that names no such part is mapped as usual.`;

/** Everything about THIS request — the topic, its grounding, its neighbours,
 *  and whether it may come back as offers. Written last in the prompt, after
 *  the fixed rules, so the rules are a prefix every map call shares. */
export function mapContext(params: MapParams, ask: [number, number]): string {
  const { topic, outline } = params;
  // As a guide, a chapter's section list still let chapter 1's sign
  // convention in as a root: the "foundations" rules outweighed it.
  const grounding = !outline?.trim()
    ? ""
    : params.part
      ? `\nThe learner named one part of a work. These are THAT part's sections, and they are the map's HARD BOUNDARY:\n${learnerText("outline", outline.trim())}\nEvery concept must be one these sections themselves introduce. A concept they only use — taught in an earlier part — is NOT a node, not even a root or a foundation; the learner already holds it. Nothing past these sections either.\n`
      : `\nGround the map in this course outline the learner uploaded — its units and their order are the source of truth for what to cover, within this map's size:\n${learnerText("outline", outline.trim())}\n`;
  // A picked scope arrives as a bare label with its period or qualifier left
  // behind in the offer's note, so the model re-reads it as wide and offers to
  // scope it again — and again. The escape hatch is answered once, and an
  // outline or a named part already says what the map covers.
  const escape = params.essentials
    ? `The learner chose to go straight in on this whole topic: pick the FOUR concepts a newcomer most needs from all of it, in the order they build. Do NOT return "tooBroad".`
    : params.scoped
      ? `This topic is ALREADY a part the learner chose from a list of offers. Build the map for it. Do NOT return "tooBroad" — narrow the treatment instead, and if the label is missing the period or qualifier that bounds it, take the reading its offer plainly meant.`
      : params.part || outline?.trim()
        ? `Do NOT return "tooBroad": the sections above say what the map covers.`
        : `If (and only if) the topic's essentials genuinely need MORE than four concepts — a whole course or field ("Cálculo 1", "História da Igreja", "machine learning") — return ONE object instead of a map, and nothing else:
{"tooBroad": true, "scopes": [{"label": "a part of it (2-4 words)", "note": "one sentence on what that map covers"}, ...]}   // 3-5 offers, each a part a learner could map in 1-4 concepts; for history, periods rather than themes
A question about one thing is never too broad: answer it.`;
  // One country of a continent: its neighbours are whole maps of their own,
  // and a concept both of them carry is a lesson the learner sits twice.
  const continent = params.neighbours?.length
    ? `\nThis map is one country of a larger continent the learner is charting. The NEIGHBOURING maps below are separate maps with their own concepts:\n${params.neighbours.map((n) => `- ${n}`).join("\n")}\nNo concept on this map may duplicate or re-teach one of theirs. Where this topic genuinely rests on one of them that the learner has charted, treat it as known instead of mapping it again.\n`
    : "";
  return `THIS MAP — the learner's topic:
${learnerText("topic", topic)}
${grounding}${continent}
${sizeRule({
  unit: "concepts",
  min: ask[0],
  max: ask[1],
  atMin: "a topic that is one idea, where a single concept genuinely is the whole of it",
  atMax: "a topic whose answer has several separate parts a newcomer needs",
})}
Never more than ${ask[1]}, whatever a rule above suggests, and never a reworded repeat to reach a count.
${escape}`;
}

/**
 * The map as a whole, written once before any concept: what the server stamps
 * onto the topic (`stampTopicMeta`) and every later generation reads back
 * through `withTopicAxes`. One object rather than per-node fields, because
 * none of these is a property of a concept.
 */
export const ABOUT_SHAPE = `{"about": {"domain": "formal|executable|empirical|interpretive|performative|craft|general", "targetLanguage": null, "jurisdictional": false, "lenses": []}}`;

export const ABOUT_RULE = `The "about" object describes the map as a whole:
- "domain": the TOPIC's domain (see the domain rule), once.
- "targetLanguage": ONLY when the topic is learning to speak, hear or read a language — its BCP-47 tag WITH region, the variant the learner most plausibly wants ("es-ES" for Spain, "es-MX", "pt-PT", "en-GB", "fr-FR", "it-IT"). null for every other topic, including one merely written in a language.
- "jurisdictional": true when what is correct depends on the learner's country — personal finance, law, tax, medicine and prescribing, driving, employment, and anything a national code or technical standard governs (electrical, gas and building work, food safety, workplace safety). false for mathematics, science, history, languages, programming.
- "lenses": [] — except for a confessional or genuinely contested subject (religious history, a scripture, a political ideology), where it names TWO short readings a learner could study it through (e.g. "Academic historiography", "The Church's own reading, with its documents"). Never more than two.`;

/** One node as the model writes it — shared by the single-shot and streamed
 *  prompts so the two can't ask for different fields. */
export const NODE_SHAPE = `{"id": "short-kebab-id", "label": "Concept Name", "summary": "one sentence on what this concept is", "kind": "fact|concept|procedure|principle", "domain": "formal|executable|empirical|interpretive|performative|craft|general", "domainWhy": "only when the domain differs from the topic's", "difficulty": "easy|medium|hard", "deeper": [{"label": "Harder Level", "summary": "what it adds"}]}`;

export const graphShape = () => `{
  "about": ${ABOUT_SHAPE.slice(10, -1)},
  "nodes": [${NODE_SHAPE}, ...],   // the concepts, the answer first
  "edges": [["prereq-id", "dependent-id"], ...]                        // direction is prerequisite -> dependent; must form a DAG; every non-root node needs at least one prerequisite
}`;

/**
 * What kind of thing each concept is — which decides how it gets practised.
 *
 * The discriminator is what the learner must be able to *do*, never the
 * subject area: "photosynthesis" and "how a bill becomes law" are both
 * `principle`. Ambiguity resolves to `concept`, which is what every node was
 * before kinds existed, so a bad pick costs nothing.
 */
export const KIND_RULE = `"kind" is exactly one of:
  "fact" — an arbitrary association with nothing to reason from: a date, a symbol, a constant, a term's name. Knowing it IS remembering it.
  "concept" — a class with defining attributes, members and non-members. The learner must be able to tell instances from near-misses.
  "procedure" — an ordered sequence the learner carries out to produce an outcome. The learner must be able to run it, not just describe it.
  "principle" — a causal relation or multi-stage mechanism. The learner must be able to predict what happens when one part changes.
Pick by what the learner must be able to DO, not by subject area. When two fit, choose "concept".`;

/**
 * The second axis: what SETTLES a claim here.
 *
 * Independent of `kind` — a procedure exists in every domain — and, like kind,
 * never read off the subject. History and religion are both `interpretive`
 * because their epistemics are identical: a text, a context, a contested
 * reading, provenance that matters. The topic string already carries the
 * subject into every prompt; this carries the stance.
 */
export const DOMAIN_RULE = `"domain" is what SETTLES a claim in this corner of the world. It is INDEPENDENT of "kind" — a procedure exists in every domain — and, like kind, is never read off the subject area:
  "formal" — settled by derivation from stated rules. Mathematics, logic, theory.
  "executable" — settled by running it and watching it fail. Programming, software, protocols. A rule about how something must be BUILT or wired is not this: it is settled by a standard, so it is "general".
  "empirical" — settled by measurement, carrying uncertainty. The sciences, medicine, econometrics.
  "interpretive" — settled by a source read in context, and genuinely contested between honest readers. History, religion, law, literature, philosophy.
  "performative" — settled by producing it live, in real time, where fluency is the point. Languages, performance, rhetoric.
  "craft" — settled by a physical artifact no screen can inspect. Woodwork, cooking, welding, repair, gardening.
  "general" — none of those genuinely fits. Choose it rather than forcing one.
Decide the TOPIC's domain ONCE, first, in the map's "about" object, and build the whole map by its row below. Every node INHERITS it. A node may carry a different "domain" only together with "domainWhy": one sentence on why what settles a claim about THIS node differs from the topic (a machine-learning map's gradient is "formal" because it is derived; implementing the layer is "executable" because it runs). Without "domainWhy" the node takes the topic's domain — a budget is not code because it has steps.`;

/**
 * Layer 1: what the domain does to the MAP, as opposed to what it does to a
 * node's prompt. Every row travels in every map prompt and the model applies
 * the one it chose — a separate classification call would put a second cold
 * generation on the onboarding path. A row shapes the concepts, never their
 * number: the size rule alone sets that.
 */
export const DOMAIN_MAP_RULE = `HOW YOUR CHOSEN DOMAIN SHAPES THE CONCEPTS — what they are and how an edge reads, never how many:
- formal: an edge means "B is incoherent until A is understood". Every concept is something the learner can be made to DO on paper, not only recognise.
- executable: an edge means "you cannot build B without A"; each concept is something that can be built and run.
- empirical: an edge means "B's evidence assumes A". Prefer concepts where a quantity is measured or a claim is tested over ones that only name a phenomenon.
- interpretive: an edge means "A SET THE STAGE FOR B", not "A is a prerequisite of B" — order the concepts chronologically, earliest first. They are events, institutions, movements, controversies and documents.
- performative: concepts are things the learner can SAY or DO, never things they understand ("ordering food", "the sounds that mark a foreign speaker"), ordered by real use, not grammatical tidiness; an edge means "you need A to say B". When the output language is closely related to the target (Portuguese and Spanish, say), spend the concepts only on the deltas — false friends, the contrasts that genuinely differ, pronunciation.
- craft: concepts are build stages in the order they must be done — an edge means "A must be finished before B can start" — each with its tolerances and the ways it goes wrong.
- general: the rules above stand.`;

/** Difficulty sizes the work under a concept (`CELL_BUDGET`); every concept
 *  is "working", so importance is not asked for. */
export const DIFFICULTY_RULE = `"difficulty" is how hard the concept is for a newcomer who ALREADY holds its prerequisites: "easy" when it lands on first explanation, "hard" when it genuinely resists — counter-intuitive, many moving parts, a classic stumbling block of this topic — and "medium" otherwise. Rate it honestly, and never drop or soften a concept because it is hard: the answer to what the learner asked belongs on the map however difficult it is.`;

/** The summary rule, shared by the single-shot and streamed map prompts: it is
 *  the only thing the detail rail says about the topic itself, so it has to
 *  teach the gist rather than restate the label. */
export const SUMMARY_RULE = `"summary" is ONE sentence (max ~22 words) telling a learner who has never met this concept what it actually is and what it lets them do, in words that would fit no neighbouring concept. "Elimination turns a system of equations into steps, so the unknowns fall out one at a time" does that; "A key method for solving systems" does not. Never restate the label ("Gradient Descent is about gradient descent"), never describe the concept's role in the map or its difficulty, never start with "This concept".`;

/**
 * Optional depth past a concept (levels II and III), offered to a learner only
 * after they master it and never counted toward the map. The shape shows a
 * filled level so the model sees the form; `deeperOf` drops a level that only
 * echoes it.
 */
export const DEPTH_RULE = `"deeper" lists 0-2 HARDER LEVELS of that same concept, for a learner who has mastered it and wants to go further — level II, then level III. The shape above shows one level only to show its form: never copy its wording. Give levels where the concept genuinely has harder layers a serious learner would study next (a deeper formalism, a harder class of cases, the expert's version) — on a typical map that is roughly half of the concepts, mostly the harder ones, and almost never a "fact"; every other concept gets []. Each level is {"label": "1-3 word name", "summary": "one sentence on what this level adds beyond the one before"}. A level goes BEYOND its concept — never a restatement, a prerequisite, or any other concept on this map — and level III goes beyond level II.`;

/** The fixed rules — the same text for every map call, so it can sit in the
 *  prompt before anything that varies. */
export const mapRules = () =>
  `Rules: labels are 1-3 words, capitalized the way the output language capitalizes a heading — English title case, but sentence case in languages that do not title-case (pt-BR: "Reações dependentes da luz", never "Reações Dependentes Da Luz"). ${SUMMARY_RULE}
${KIND_RULE}
${DOMAIN_RULE}
${ABOUT_RULE}
${DEPTH_RULE}
${DIFFICULTY_RULE}
A prerequisite edge means "B cannot be UNDERSTOOD without A" — never "A came earlier" or "A is usually taught first". Test it on each concept's own definition or formula: when working B out uses a result that is another concept on this map, that concept is B's prerequisite and comes before it, even when B is the answer the learner asked for (the total probability in the denominator of Bayes' theorem comes first). Concepts that do not need each other are siblings, not a chain.
Every node is a CONCEPT the learner can be taught and then tested on — never a chapter heading or a container: no "Introduction", "Overview", "Fundamentals", "Advanced Topics", "Applications", "Conclusion". Each concept appears ONCE: never write it again under a reworded label or a synonym ("Ministério Galileu" and "Ministério na Galileia" are one node) — when the distinct concepts run out, stop. Ids are plain ASCII kebab-case, accents dropped ("joao-batista").

${DOMAIN_MAP_RULE}`;

/** The opening every map prompt shares: what is being built, before the rules. */
export const MAP_OPENING = `Build a prerequisite concept map for the learner's topic, which is given at the end under THIS MAP. ${MAP_HINT}
${PART_OF_WORK}`;
