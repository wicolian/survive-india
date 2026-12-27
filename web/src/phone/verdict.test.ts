import { expect, it } from "vitest";
import type { EarReport, EarWord } from "../contract";
import { resultOf } from "./verdict";

const left: EarWord = {
  meant: "ಎಡಕ್ಕೆ", meantRoman: "eDakke", heard: "ಎದಕ್ಕೆ", heardRoman: "edakke", verdict: "slip", proof: "together",
  start: 0.5, end: 0.9, aksharas: [], slip: { kind: "retroflex", at: [1], tip: "Curl your tongue back." },
};
const turn: EarWord = { meant: "ತಿರುಗಿ", meantRoman: "tirugi", heard: "ತಿರುಗಿ", heardRoman: "tirugi", verdict: "ok", start: 1, end: 1.5, aksharas: [] };
const uncertain: EarWord = {
  meant: "ಎಡಕ್ಕೆ", meantRoman: "eDakke", heard: "ಎದಕ್ಕೆ", heardRoman: "edakke",
  verdict: "unsure", start: 0.5, end: 0.9, aksharas: [],
};
const text = "ಎಡಕ್ಕೆ ತಿರುಗಿ";
const report: EarReport = { lang: "kn-IN", state: "strict", meant: text, heard: "ಎದಕ್ಕೆ ತಿರುಗಿ", words: [left, turn], score: 80, ms: 500 };

it("offers the one word the ear can prove, even if another word is uncertain", () => {
  const changed: EarWord = {
    ...turn, heard: "ತಿರುಗೀ", heardRoman: "tirugii", verdict: "slip", proof: "together",
    slip: { kind: "length", at: [2], tip: "Shorten the vowel." },
  };
  const answer = { ...report, heard: "ಎದಕ್ಕೆ ತಿರುಗೀ", words: [uncertain, changed] };
  expect(resultOf(answer, text)).toMatchObject({ verdict: "slip", word: { meant: "ತಿರುಗಿ" } });
});

it("never presents a question, a skipped word or a different line as a confirmed slip or success", () => {
  for (const answer of [
    { ...report, state: "gentle" as const },
    { ...report, words: [{ ...left, proof: "alone" as const }, turn] },
    { ...report, words: [{ ...uncertain, heard: "", heardRoman: "", verdict: "missing" as const }, turn] },
    { ...report, words: [uncertain, turn] },
    { ...report, words: [] },
  ]) expect(resultOf(answer, text).verdict).toBe("unsure");
  expect(resultOf(report, "ಬೇಕರಿ ಮುಂದೆ ಇದ್ದೀನಿ").verdict).toBe("unsure");
});
