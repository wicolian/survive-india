import { expect, test } from "vitest";
import type { EarReport, EarWord, Verdict } from "../contract";
import { readingOf } from "./reading";

const word = (verdict: Verdict, start: number, end: number) => ({ verdict, start, end }) as EarWord;
const report = (words: EarWord[]) => ({ words }) as EarReport;

test("a reader gets no credit for a changed or skipped word, and keeps a word the ear doubts", () => {
  // Eight words in six seconds of speech, after two seconds of quiet. Six of them stand: 6 words in 6 s is 60 a minute.
  const r = readingOf(
    report([
      word("ok", 2, 2.5), word("ok", 2.6, 3), word("slip", 3.1, 4), word("missing", 0, 0),
      word("ok", 4.2, 5), word("unsure", 5.1, 6), word("ok", 6.1, 7), word("ok", 7.2, 8),
    ]),
  );
  expect(r).toEqual({ perMinute: 60, right: 6, changed: 1, skipped: 1, unsure: 1 });
});

test("no speed is claimed when almost nothing was read", () => {
  expect(readingOf(report([word("ok", 0.2, 0.9), word("missing", 0, 0)])).perMinute).toBeNull();
  expect(readingOf(report([word("missing", 0, 0)])).perMinute).toBeNull();
});
