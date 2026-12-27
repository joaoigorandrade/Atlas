// What each phase's prompt promises the model, and what its validator holds the
// answer to — with a spine (docs/PLAN-FLOW.md §2) and without one. The model
// call is a stub: it records the messages, then answers from a queue through
// the real validator, with the real one corrective retry.
import {
  deckProblems,
  givesItselfAway,
  nodeDeckBand,
} from "@/lib/server/generate/deckRules";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ChatMessage } from "@/lib/server/openrouter";

const { answers, sent } = vi.hoisted(() => ({
  answers: [] as unknown[],
  sent: [] as { label: string; messages: { content: string }[] }[],
}));

vi.mock("@/lib/server/openrouter", () => {
  const record = (messages: ChatMessage[], label?: string) =>
    sent.push({ label: label ?? "", messages });
  return {
    generateJson: async (
      messages: ChatMessage[],
      validate: (raw: unknown) => unknown,
      opts: { label?: string } = {},
    ) => {
      record(messages, opts.label);
      let last: unknown = new Error("no answer queued");
      for (let i = 0; i < 2 && answers.length; i++) {
        try {
          return validate(answers.shift());
        } catch (err) {
          last = err;
        }
      }
      throw last;
    },
    streamJsonObjects: async function* (
      messages: ChatMessage[],
      validate: (raw: unknown, i: number) => unknown,
      opts: { label?: string } = {},
    ) {
      record(messages, opts.label);
      for (const [i, o] of (answers.shift() as unknown[]).entries()) yield validate(o, i);
    },
    streamJsonObjectsProgressive: async function* (
      messages: ChatMessage[],
      validate: (raw: unknown, i: number) => unknown,
      opts: { label?: string } = {},
    ) {
      record(messages, opts.label);
      for (const [i, o] of (answers.shift() as unknown[]).entries())
        yield { value: validate(o, i), index: i, partial: false };
    },
  };
});
// Jev off, and every blind solve unanswered: checks ship as written.
vi.mock("@/lib/server/generate/jev", () => ({
  sizeDeck: async () => null,
  jevSolve: async () => {
    throw new Error("off");
  },
}));

import { cardProblem } from "@/lib/server/cardShape";
import { toReviewCard } from "@/lib/fsrs";
import { seedDrafted } from "@/components/atlas/retainDraft";
import { spineFixture } from "@/lib/server/fixturesSpine";
import { explainContent, performContent } from "@/lib/server/fixturesPhases";
import { boundaryNote, keyStandsOut, sizeRule } from "@/lib/server/generate/common";
import { consumeBand } from "@/lib/server/generate/cellNote";
import {
  generateConsume,
  generateConsumeStream,
  validateConsume,
} from "@/lib/server/generate/consume";
import { generateExplain, validateExplain } from "@/lib/server/generate/explain";
import { generatePerform, validatePerform } from "@/lib/server/generate/perform";
import {
  generateRetain,
  generateRetainStream,
  retainNodes,
  validateRetain,
} from "@/lib/server/generate/retain";
import { checkQuestion } from "@/lib/server/generate/exam";
import { generatePassage } from "@/lib/server/generate/passage";
import { knownIds, runCase, spineNote, uncovered } from "@/lib/server/generate/spineNote";

const spine = spineFixture({ nodeId: "n", nodeLabel: "Row reduction" });
const digests = [
  {
    label: "Vectors",
    ideas: ["A vector adds componentwise."],
    terms: [{ term: "norm", meaning: "its length", notation: "‖v‖" }],
  },
];
const base = {
  topic: "Linear algebra",
  nodeId: "n",
  nodeLabel: "Row reduction",
  prereqLabels: ["Vectors"],
  priorLabels: ["Vectors", "Matrices"],
  laterLabels: ["Rank"],
  interests: "",
};

beforeEach(() => {
  answers.length = 0;
  sent.length = 0;
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});

const promptOf = (label: string) => {
  const call = sent.find((s) => s.label === label);
  if (!call) throw new Error(`no ${label} call among ${sent.map((s) => s.label)}`);
  return call.messages.at(-1)!.content;
};
/** The prompt a generator sends, whatever becomes of the answer. */
async function ask(label: string, run: () => Promise<unknown>) {
  sent.length = 0;
  await run().catch(() => {});
  return promptOf(label);
}
async function drain<T>(gen: AsyncGenerator<T>): Promise<T[]> {
  const out: T[] = [];
  for await (const x of gen) out.push(x);
  return out;
}

const section = (n: number, covers?: unknown) => ({
  kicker: `${n} · Part ${n}`,
  ...(covers === undefined ? null : { covers }),
  takeaway: `Idea ${n}.`,
  terms: [],
  body: ["One paragraph.", "Another paragraph."],
  example: { title: "A case", steps: ["**Set:** x", "**Read:** y"] },
  ask: "Why?",
  check: {
    q: `What about ${n}?`,
    work: "It is a.",
    opts: [
      { label: "a", correct: true },
      { label: "b", correct: false },
      { label: "c", correct: false },
    ],
    right: "Yes.",
    wrong: "No.",
  },
});
const whole = { chunks: [section(1, ["K1", "K2", "C1"]), section(2, ["k3", "E1"])] };
const holed = { chunks: [section(1, ["K1"]), section(2, ["E1"])] };

describe("every prompt, with a spine and without one", () => {
  const node = { id: "n", label: "Row reduction", state: "learned" };
  const kinds: [string, (s: boolean) => Promise<unknown>][] = [
    ["consume", (s) => generateConsume({ ...base, ...(s ? { spine } : null) })],
    ["explain", (s) => generateExplain({ ...base, ...(s ? { spine } : null) })],
    ["perform", (s) => generatePerform({ ...base, ...(s ? { spine } : null) })],
    [
      "retain",
      (s) =>
        generateRetain({
          topic: base.topic,
          budgetMin: 8,
          nodes: [{ ...node, ...(s ? { spine } : null) }],
        }),
    ],
  ];

  it.each(kinds)("%s puts the spine after every fixed rule", async (label, run) => {
    const with_ = await ask(label, () => run(true));
    const at = with_.indexOf("THIS CONCEPT:");
    expect(at).toBeGreaterThan(0);
    expect(with_.indexOf("<spine>\n")).toBeGreaterThan(at);
    expect(with_).toContain(`K1: ${spine.ideas[0].text}`);
    // Nothing of this concept before the marker: the rules are a shared prefix.
    expect(with_.slice(0, at)).not.toContain("Row reduction");
    expect(with_.slice(0, at)).not.toContain(spine.traps[0].belief);
  });

  it.each(kinds)("%s never mentions a spine it was not given", async (label, run) => {
    const without = await ask(label, () => run(false));
    expect(without).not.toMatch(/spine|\bK1\b|\bM1\b|undefined|\[object/i);
  });

  it.each(kinds)("%s writes the pt-BR voice in Portuguese, last", async (label) => {
    const run = {
      consume: () => generateConsume({ ...base, language: "pt-BR" }),
      explain: () => generateExplain({ ...base, language: "pt-BR" }),
      perform: () => generatePerform({ ...base, language: "pt-BR" }),
      retain: () =>
        generateRetain({
          topic: "T",
          budgetMin: 8,
          nodes: [{ id: "n", label: "N", state: "learned" }],
          language: "pt-BR",
        }),
    }[label as "consume"];
    const prompt = await ask(label, run);
    expect(prompt.slice(prompt.indexOf("OUTPUT LANGUAGE"))).toMatch(/nunca traduza/);
  });

  it("gives each phase only the buckets it reads", () => {
    expect(spineNote(spine, "explain")).not.toMatch(/C1:|TERMS/);
    expect(spineNote(spine, "perform")).not.toMatch(/M1:/);
    expect(spineNote(spine, "retain")).not.toMatch(/C1:/);
    expect(spineNote(spine, "consume")).toMatch(/K1:[\s\S]*C1:[\s\S]*E1:[\s\S]*M1:/);
    expect(spineNote(undefined, "consume")).toBe("");
  });

  it("fences a learner's highlighted passage and answers in as few as one", async () => {
    const prompt = await ask("passage", () =>
      generatePassage({
        topic: "T",
        nodeLabel: "N",
        kicker: "1 · A",
        section: "The section.",
        selection: "the bit",
        question: "",
      }),
    );
    expect(prompt).toContain("<section>\nThe section.\n</section>");
    expect(prompt).toContain("1-3 short paragraphs");
  });
});

describe("boundaryNote with digests", () => {
  it("shows what a digested concept taught and drops it from the bare labels", () => {
    const note = boundaryNote({ ...base, digests });
    expect(note).toContain("A vector adds componentwise.");
    expect(note).toContain("norm (written ‖v‖): its length");
    expect(note).toMatch(/recall it in a single line/);
    expect(note).toMatch(/earlier on the map: Matrices\./);
  });

  it("names the sibling map a digest comes from, and keeps today's line without any", () => {
    const sibling = [{ ...digests[0], map: "Cálculo 1" }];
    const note = boundaryNote({ priorLabels: ["Vectors"], digests: sibling });
    expect(note).toContain('on the learner\'s map "Cálculo 1"');
    // Same label, another map: this map's own concept keeps its line.
    expect(note).toMatch(/earlier on the map: Vectors\./);
    expect(boundaryNote(base)).toMatch(/earlier on the map: Vectors, Matrices\./);
    expect(boundaryNote(base)).not.toContain("already_taught");
  });

  it("offers Perform nothing to teach", () => {
    expect(boundaryNote(base)).toContain("yours to teach");
    expect(boundaryNote(base, false)).not.toContain("yours to teach");
  });
});

describe("spine ids", () => {
  const known = new Set(["K1", "K2", "E1"]);
  it("keeps the ids that exist, however they were written", () => {
    expect(knownIds(["k1", "K9", 3, "E1", "K1"], known)).toEqual(["K1", "E1"]);
    expect(knownIds("K1, K2", known)).toEqual(["K1", "K2"]);
    expect(knownIds(undefined, known)).toEqual([]);
  });
  it("finds what no tag names, in the buckets asked", () => {
    expect(uncovered(["K1", "K2", "E1"], [["K1"], undefined], "K")).toEqual(["K2"]);
    expect(uncovered(["K1", "K2", "E1"], [["K1"]], "KE")).toEqual(["K2", "E1"]);
  });
});

describe("Consume on a spine", () => {
  it("sizes the reading by its key ideas and its difficulty", () => {
    expect(consumeBand("21", 6)).toEqual({ min: 2, max: 3 });
    expect(consumeBand("22", 6)).toEqual({ min: 3, max: 4 });
    expect(consumeBand("23", 6)).toEqual({ min: 4, max: 5 });
    expect(consumeBand("22", 3)).toEqual({ min: 2, max: 2 });
    expect(sizeRule({ unit: "sections", min: 2, max: 2, atMin: "", atMax: "" })).toMatch(
      /exactly 2 sections/,
    );
  });

  it("stamps covers on a section and cuts ids the spine does not have", () => {
    const out = validateConsume(whole, spine);
    expect(out.map((c) => c.covers)).toEqual([
      ["K1", "K2", "C1"],
      ["K3", "E1"],
    ]);
    expect(out[0].check).not.toHaveProperty("work");
    expect(validateConsume(whole)[0]).not.toHaveProperty("covers");
  });

  it("refuses a pass with a key idea no section covers, naming it", () => {
    expect(() => validateConsume(holed, spine)).toThrow(/no section covers K2 \(".+K3/);
  });

  it("refuses a made-up id", () => {
    const stray = { chunks: [whole.chunks[0], section(2, ["K3", "K7"])] };
    expect(() => validateConsume(stray, spine)).toThrow(/names K7/);
  });

  it("asks again for the hole, then ships the pass rather than lose it", async () => {
    answers.push(holed, whole);
    expect((await generateConsume({ ...base, spine }))[1].covers).toEqual(["K3", "E1"]);
    answers.push(holed, holed);
    expect(await generateConsume({ ...base, spine })).toHaveLength(2);
    // A pass no screen can render is still a failure.
    answers.push({ chunks: [] }, { chunks: [] });
    await expect(generateConsume({ ...base, spine })).rejects.toThrow(/chunks/);
  });

  it("streams a pass with a hole whole, logging what it missed", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    answers.push([section(1, ["K1", "Z1"]), section(2, ["E1"])]);
    const frames = await drain(generateConsumeStream({ ...base, spine }));
    expect(frames[0].v).toMatchObject({ covers: ["K1"] });
    expect(new Set(frames.map((f) => ("i" in f ? f.i : -1)))).toEqual(new Set([0, 1]));
    expect(warn.mock.calls.flat().join()).toMatch(/consume_uncovered.*K2, K3/);
  });
});

describe("Explain on a spine", () => {
  const raw = () => {
    const { nodeId: _n, nodeLabel: _l, ...rest } = explainContent(base);
    return structuredClone(rest);
  };

  it("stamps the misconception it is built on, never the model's tag", () => {
    const tagged = { ...raw(), spine: ["K9"] };
    expect(validateExplain("n", "N", spine)(tagged).spine).toEqual(["M1"]);
    expect(validateExplain("n", "N")(tagged)).not.toHaveProperty("spine");
  });

  it("refuses a right reply its length gives away", () => {
    const loud = raw();
    const right = loud.listener.replies.find((r) => r.correct)!;
    right.label = `${right.label} ${right.label} ${right.label}`;
    expect(() => validateExplain("n", "N")(loud)).toThrow(/gives it away/);
  });
});

describe("keyStandsOut", () => {
  it("trips on a key far longer than every distractor, and on nothing closer", () => {
    const long = "it doubles, because both sides grow by the same factor";
    expect(keyStandsOut([long, "it halves", "nothing"], 0)).toBe(true);
    expect(keyStandsOut([long, "it halves", "nothing"], 1)).toBe(false);
    expect(keyStandsOut(["7:15 pm", "7", "9"], 0)).toBe(false);
    expect(keyStandsOut([long, `${long.slice(0, 40)}`, "x"], 0)).toBe(false);
  });

  it("keeps such a question off the exam paper", () => {
    const q = {
      nodeId: "a",
      q: "What happens to the area?",
      opts: ["It grows by the square of the factor, sides both scaling", "2", "3", "4"],
      correctIndex: 0,
      explain: "Because.",
    };
    expect(() => checkQuestion(q, "q", new Set(["a"]))).toThrow(/by length/);
  });
});

describe("Perform on a spine", () => {
  const raw = (tag?: string[]) => {
    const { nodeId: _n, nodeLabel: _l, ...rest } = performContent(base);
    return {
      ...rest,
      steps: rest.steps.map((s) => ({ ...s, ...(tag ? { spine: tag } : null) })),
    };
  };

  it("walks the situations, then the boundaries, without repeating a pair", () => {
    const at = (r: number) => {
      const { situation, edge } = runCase(spine, r, false);
      return `${situation?.id}${edge?.id ?? ""}`;
    };
    expect([0, 1, 2, 3].map(at)).toEqual(["C1", "C2E1", "C1E2", "C2E2"]);
    expect(runCase(spine, 0, true).edge?.id).toBe("E1");
    expect(runCase({ cases: [], edges: [] }, 2, true)).toEqual({});
  });

  it("asks for C1 first and the next case at a boundary on a re-run", async () => {
    const run = (extra: object) =>
      ask("perform", () =>
        generatePerform({ ...base, nodeKind: "principle", spine, ...extra }),
      );
    const first = await run({});
    expect(first).toContain(spine.cases[0].situation);
    expect(first).not.toContain("decides it");
    const again = await run({ rerun: 1 });
    expect(again).toContain(spine.cases[1].situation);
    expect(again).toContain("E1 decides it");
  });

  it("holds the run to the lesson, with a spine or without", async () => {
    const lesson = "THE WHOLE LESSON TEXT";
    const run = (extra: object) =>
      ask("perform", () =>
        generatePerform({ ...base, nodeKind: "principle", lesson, ...extra }),
      );
    expect(await run({})).toContain(lesson);
    const grounded = await run({ spine });
    expect(grounded).toContain(lesson);
    expect(grounded).toContain("the lesson wins");
    expect(grounded).toContain("THE TOOLKIT");
  });

  it("keeps a step's real ids, and asks once for the ones it left out", async () => {
    expect(validatePerform("n", "N", spine)(raw(["K1", "X1"])).steps[0].spine).toEqual([
      "K1",
    ]);
    expect(validatePerform("n", "N")(raw(["K1"])).steps[0]).not.toHaveProperty("spine");
    const params = { ...base, nodeKind: "principle" as const, spine };
    answers.push(raw(), raw(["K2"]));
    expect((await generatePerform(params)).steps[0].spine).toEqual(["K2"]);
    answers.push(raw(), raw());
    expect((await generatePerform(params)).steps).toHaveLength(3);
  });
});

describe("Retain on a spine", () => {
  const node = { id: "n", label: "Row reduction", state: "learned", spine };
  const ids = ["K1", "K2", "K3", "E1", "E2", "M1"];
  const card = (n: number, tag?: string) => ({
    type: "why",
    node: "n",
    format: "contrast",
    front: `Why ${n}?`,
    back: `Because ${n}.`,
    atom: "pivot",
    reExplain: "Look again. What follows?",
    ...(tag ? { spine: [tag, "C1", "X9"] } : null),
  });
  const deck = (tags: string[], count = 8) =>
    Array.from({ length: count }, (_, i) => card(i, tags[i]));
  const known = new Set(ids);

  it("owes every key idea, boundary and misconception a card", () => {
    const read = validateRetain(8, new Set(["n"]), 20, 1, known);
    expect(deckProblems(read({ cards: deck(ids) }).cards, node)).toBeNull();
    const short = read({ cards: deck(ids.slice(0, 4)) }).cards;
    expect(deckProblems(short, node)).toMatch(/no card asks E2, M1/);
    expect(deckProblems(short, { ...node, spine: undefined })).toBeNull();
    expect(nodeDeckBand(1, undefined, 13).min).toBe(13);
  });

  it("names a card's form, and stamps a cloze's", () => {
    const read = validateRetain(8, new Set(["n"]), 20, 1, known);
    const cloze = { ...card(0), cloze: ["a", "b"], answer: "x", format: "step" };
    const cards = read({
      cards: [card(1), cloze, { ...card(2), format: "figure" }],
    }).cards;
    expect(cards.map((c) => c.format)).toEqual(["contrast", "cloze", "qa"]);
  });

  it("spots a cloze that contains its own answer, as a whole word only", () => {
    const cloze = (a: string, b: string, answer: string) =>
      ({ cloze: [a, b], answer }) as never;
    expect(givesItselfAway(cloze("The rate, or", "of change", "Rate"))).toBe(true);
    expect(givesItselfAway(cloze("It is generated by", "alone", "rate"))).toBe(false);
    expect(givesItselfAway(cloze("From 2 to", "is one", "2"))).toBe(false);
  });

  it("tops a streamed deck up with the ids nothing asks", async () => {
    answers.push(deck(ids.slice(0, 5)), {
      cards: [card(20, "M1"), card(21, "M1")],
    });
    const params = { topic: "T", budgetMin: 8, nodes: [node] };
    const frames = await drain(generateRetainStream(params));
    expect(promptOf("retain")).toMatch(/None of them asks M1/);
    const last = frames.at(-1)!.v as { cards: { spine?: string[] }[] };
    expect(last.cards.some((c) => c.spine?.includes("M1"))).toBe(true);
  });

  it("keeps a full deck when the top-up fails", async () => {
    answers.push(deck(ids.slice(0, 5)));
    const params = { topic: "T", budgetMin: 8, nodes: [node] };
    const frames = await drain(generateRetainStream(params));
    expect((frames.at(-1)!.v as { cards: unknown[] }).cards).toHaveLength(8);
  });

  it("carries a card's trace from the draft to the stored card and back", () => {
    const [drafted] = validateRetain(
      8,
      new Set(["n"]),
      20,
      1,
      known,
    )({
      cards: [card(1, "K2")],
    }).cards;
    const [stored] = seedDrafted({ budgetMin: 8, cards: [drafted] }, []);
    const trace = { spine: ["K2"], format: "contrast", atoms: ["n:pivot"] };
    expect(stored).toMatchObject(trace);
    expect(cardProblem(stored)).toBeNull();
    expect(cardProblem({ ...stored, spine: "K2" })).toBe("card_trace");
    expect(toReviewCard(stored)).toMatchObject(trace);
  });

  it("keeps a node's stamped spine in the draft's inputs", () => {
    expect(retainNodes([node], 40)[0].spine).toEqual(spine);
  });
});
