import { describe, expect, it } from "vitest";
import type { ConsumeChunk } from "@/lib/curriculum";
import {
  minutesLeft,
  totalReadMinutes,
  wordsOf,
} from "@/components/session/consume/readingTime";

const chunk = (words: number, exampleWords = 0): ConsumeChunk =>
  ({
    id: `c${words}`,
    body: [Array(words).fill("w").join(" ")],
    example: exampleWords
      ? { steps: [Array(exampleWords).fill("s").join(" ")] }
      : undefined,
  }) as unknown as ConsumeChunk;

describe("reading time", () => {
  it("counts prose and worked-example words", () => {
    expect(wordsOf(chunk(10, 5))).toBe(15);
  });

  it("never reports less than a minute for a finished pass", () => {
    expect(totalReadMinutes([chunk(20)])).toBe(1);
    expect(totalReadMinutes([chunk(400), chunk(400)])).toBe(4);
  });

  it("counts what is left after the current section", () => {
    const pass = [chunk(400), chunk(400), chunk(400)];
    expect(minutesLeft(pass, 0, false)).toBe(4);
    expect(minutesLeft(pass, 2, false)).toBe(0);
  });

  it("projects five sections while the pass is still streaming", () => {
    // Two sections of 400 landed; three more of the same size are assumed.
    expect(minutesLeft([chunk(400), chunk(400)], 0, true)).toBe(8);
  });
});
