import { describe, expect, it } from "vitest";
import {
  isFactoryCard,
  spineBucket,
  spineIds,
  spineItems,
  type ExamQuestion,
} from "@/lib/curriculum";
import { validateSpine } from "@/lib/server/generate/spine";
import { checkQuestion, Paper } from "@/lib/server/generate/exam";
import { spineLevel } from "@/lib/server/spineJob";
import { capSpines } from "@/lib/server/examJob";
import { itemsOf } from "@/lib/server/store/spines";
import { resolveJob } from "@/lib/server/job";
import { SLOT } from "@/lib/server/store/content";
import {
  examCardId,
  examMissCards,
  missedQuestions,
} from "@/components/atlas/examWriteBack";
import { isDue } from "@/lib/fsrs";

const raw = {
  ideas: [
    { text: "A matrix is a linear map.", why: "Otherwise products look arbitrary." },
    { text: "Columns are images of the basis.", why: "It is how you read one." },
    { text: "Composition is multiplication.", why: "Order matters." },
  ],
  cases: [
    { situation: "Rotating a sprite in a game." },
    { situation: "Fitting a line." },
  ],
  edges: [
    { condition: "The matrix is singular.", whatChanges: "It has no inverse." },
    { condition: "Non-square shapes.", whatChanges: "Only one side composes." },
  ],
  traps: [
    {
      belief: "AB equals BA.",
      tempting: "Numbers commute.",
      fix: "Maps applied in another order differ.",
    },
  ],
  terms: [{ term: "rank", meaning: "Dimension of the image.", notation: "rank(A)" }],
};

describe("validateSpine", () => {
  it("stamps ids in the order written, never trusting the model's", () => {
    const s = validateSpine(
      "n1",
      1,
    )({
      ...raw,
      ideas: raw.ideas.map((i) => ({ ...i, id: "X9" })),
    });
    expect(spineIds(s)).toEqual(["K1", "K2", "K3", "C1", "C2", "E1", "E2", "M1"]);
    expect(s.cases[1].frequency).toBe(2);
    expect(s).toMatchObject({ nodeId: "n1", level: 1 });
    expect(s.terms[0].notation).toBe("rank(A)");
  });

  it("allows a concept with no terms of its own", () => {
    const { terms: _t, ...noTerms } = raw;
    expect(validateSpine("n1", 2)(noTerms).terms).toEqual([]);
  });

  it("refuses a bucket outside its band", () => {
    expect(() =>
      validateSpine("n1", 1)({ ...raw, ideas: raw.ideas.slice(0, 2) }),
    ).toThrow(/ideas/);
    expect(() => validateSpine("n1", 1)({ ...raw, traps: [] })).toThrow(/traps/);
  });

  it("refuses an empty field", () => {
    expect(() =>
      validateSpine("n1", 1)({ ...raw, cases: [{ situation: "" }, raw.cases[1]] }),
    ).toThrow(/situation/);
  });
});

describe("spine plumbing", () => {
  it("reads the level off a deeper level's node id", () => {
    expect(spineLevel("a")).toBe(1);
    expect(spineLevel("a~2")).toBe(2);
    expect(spineLevel("a~3")).toBe(3);
    expect(spineLevel("a~7")).toBe(1);
  });

  it("is a cacheable, recorded kind keyed without the learner's interests", () => {
    expect(SLOT.spine).toBe("spine");
    const body = {
      kind: "spine" as const,
      topic: "Linear algebra",
      nodeId: "n1",
      nodeLabel: "Matrices",
    };
    const a = resolveJob({ ...body, interests: "games" });
    const b = resolveJob({ ...body, interests: "finance" });
    expect(a.key).toBeTruthy();
    expect(a.key).toBe(b.key);
    expect(resolveJob({ ...body, nodeId: "n1~2" }).key).not.toBe(a.key);
  });

  it("flattens a spine to K, C, E, M lines, from either stored shape", () => {
    const s = validateSpine("n1", 1)(raw);
    const items = spineItems(s);
    expect(items.map((i) => i.id)).toEqual(spineIds(s));
    expect(items.at(-1)?.text).toContain("Maps applied in another order differ.");
    expect(itemsOf({ spine: s })).toEqual(items);
    expect(itemsOf(s)).toEqual(items);
    expect(itemsOf({ nope: 1 })).toEqual([]);
    expect(spineBucket("E2")).toBe("E");
    expect(spineBucket("Z1")).toBeNull();
  });

  it("caps what reaches the exam prompt to the pool's own concepts", () => {
    const long = Array.from({ length: 14 }, (_, i) => ({
      id: `K${i}`,
      text: "x".repeat(400),
    }));
    const capped = capSpines({ a: long, stranger: long }, [{ id: "a" }]);
    expect(Object.keys(capped)).toEqual(["a"]);
    expect(capped.a).toHaveLength(10);
    expect(capped.a[0].text).toHaveLength(240);
  });
});

describe("exam questions against the spine", () => {
  const ids = new Set(["a"]);
  const spines = {
    a: [
      { id: "K1", text: "…" },
      { id: "M1", text: "…" },
    ],
  };
  const q = (spine?: string) => ({
    nodeId: "a",
    q: "Which holds?",
    opts: ["one", "two", "three", "four"],
    correctIndex: 1,
    explain: "Two holds because…",
    ...(spine ? { spine } : {}),
  });

  it("keeps a tag that names one of the concept's own items", () => {
    expect(checkQuestion(q("M1"), "q", ids, spines).spine).toBe("M1");
  });

  it("drops a tag naming nothing on this concept, without failing the question", () => {
    expect(checkQuestion(q("E4"), "q", ids, spines).spine).toBeUndefined();
    expect(checkQuestion(q("K1"), "q", ids).spine).toBeUndefined();
  });

  it("carries the tag onto the paper", () => {
    const paper = new Paper({ a: 1 }, () => 0.3);
    expect(paper.take(checkQuestion(q("K1"), "q", ids, spines))?.spine).toBe("K1");
  });
});

describe("exam write-back", () => {
  const question = (id: string, correctIndex: number, spine?: string): ExamQuestion => ({
    id,
    nodeId: "a",
    q: `Question ${id}`,
    opts: ["w", "x", "y", "z"],
    correctIndex,
    explain: "Because.",
    ...(spine ? { spine } : {}),
  });
  const paper = [question("ex-1", 0, "C1"), question("ex-2", 1), question("ex-3", 2)];
  const picks = { "ex-1": 3, "ex-2": 1, "ex-3": -1 };
  const now = new Date("2026-12-04T10:00:00Z");

  it("finds the misses, an own-words answer that matched nothing among them", () => {
    expect(missedQuestions(paper, picks).map((q) => q.id)).toEqual(["ex-1", "ex-3"]);
  });

  it("files one card per miss, due now, answer and why on the back", () => {
    const cards = examMissCards("p1", missedQuestions(paper, picks), [], now);
    expect(cards.map((c) => c.id)).toEqual([
      examCardId("p1", "ex-1"),
      examCardId("p1", "ex-3"),
    ]);
    expect(cards[0]).toMatchObject({
      nodeId: "a",
      front: "Question ex-1",
      back: "w\n\nBecause.",
      spine: ["C1"],
      format: "qa",
    });
    expect(cards[1].spine).toBeUndefined();
    expect(cards.every((c) => isDue(c, now))).toBe(true);
  });

  it("files a paper once", () => {
    const missed = missedQuestions(paper, picks);
    const first = examMissCards("p1", missed, [], now);
    expect(examMissCards("p1", missed, first, now)).toEqual([]);
  });

  it("never stands in for the concept's own Retain deck", () => {
    const [card] = examMissCards("p1", [paper[0]], [], now);
    expect(isFactoryCard(card)).toBe(false);
  });
});
