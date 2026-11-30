import type { Lesson } from '@marrow/skeleton';
import { LESSON_LINES, PROMPTS, fill } from './guide';

/** The tables on offer. */
export const TABLES = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] as const;

/**
 * A times-table lesson. The kit knows nothing about maths: this is the whole
 * lesson. Jump on a multiple of `n`; let anything else go by. A mistake is
 * explained with the sum, so a wrong press teaches the table.
 */
export function timesTable(n: number): Lesson {
  if (!Number.isInteger(n) || n < 2) throw new Error('A times table needs a whole number from 2 up.');
  return {
    title: `${n} times table`,
    prompt: fill(PROMPTS.multiples, { words: n }),
    values: [1, n * 12],
    isTarget: (value) => value % n === 0,
    explainWrong: (value) => fill(LESSON_LINES.multiplesWrong, { v: value, words: n }),
    explainMiss: (value) => fill(LESSON_LINES.multiplesMiss, { v: value, n, q: value / n }),
  };
}
