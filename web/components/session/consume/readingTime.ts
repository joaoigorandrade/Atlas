import type { ConsumeChunk } from "@/lib/curriculum";

/** Reading speed the estimates assume. */
export const WORDS_PER_MINUTE = 200;

/** Words a section asks the learner to read: its prose and its worked example. */
export function wordsOf(c: ConsumeChunk): number {
  const count = (s: string) => s.split(/\s+/).filter(Boolean).length;
  return count(c.body.join(" ")) + count((c.example?.steps ?? []).join(" "));
}

/** What the recap says the reading cost: the whole pass, at least a minute. */
export function totalReadMinutes(chunks: readonly ConsumeChunk[]): number {
  const words = chunks.reduce((sum, c) => sum + wordsOf(c), 0);
  return Math.max(1, Math.round(words / WORDS_PER_MINUTE));
}

/**
 * Honest time-left estimate: the words still ahead of section `idx`.
 *
 * ponytail: while still streaming we don't yet know the pass's true length
 * (4-6 sections), so the average size of what's landed so far stands in for
 * sections not yet written — close enough to plan a skim vs. a read.
 */
export function minutesLeft(
  chunks: readonly ConsumeChunk[],
  idx: number,
  streaming: boolean,
): number {
  const readWords = chunks.slice(0, idx + 1).reduce((sum, c) => sum + wordsOf(c), 0);
  const knownWords = chunks.reduce((sum, c) => sum + wordsOf(c), 0);
  const avgWords = chunks.length ? knownWords / chunks.length : 0;
  const projectedTotal = streaming ? Math.max(knownWords, avgWords * 5) : knownWords;
  return Math.round(Math.max(0, projectedTotal - readWords) / WORDS_PER_MINUTE);
}
