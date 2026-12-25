import { expect, test } from "vitest";
import type { EarReport, EarWord } from "../contract";
import { plainFor } from "./plain";

const slip = { meant: "ಹಳ್ಳಿ", meantRoman: "haLLi", heard: "ಹಲ್ಲಿ", heardRoman: "halli" } as EarWord;
const report = { words: [slip], plain: "ನಮ್ಮಹಳಿ", plainRoman: "nammahaLi" } as EarReport;

test("a normal ear is said to hide the slip only when it wrote the word that was meant", () => {
  expect(plainFor(report, { ...slip, plain: "ಹಳ್ಳಿ" })?.repaired).toBe(true);
  expect(plainFor(report, { ...slip, plain: "ಹಲ್ಲಿ" })?.repaired).toBe(false);
  // No place for the word: the whole line is shown, and no claim is made.
  expect(plainFor(report, slip)).toEqual({ text: "ನಮ್ಮಹಳಿ", roman: "nammahaLi", repaired: false });
});
