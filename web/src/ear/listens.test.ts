import { expect, it } from "vitest";
import type { EarReport, EarWord, Listen } from "../contract";
import { checkLike, checkOf, dareCount, evidence } from "./listens";

/** Saaras wrote these for the clip. The evidence loses its worth when a listen that disagrees is dropped or corrected. */
it("keeps the listen that disagrees next to the ones that agree", async () => {
  const check = await checkOf("/literal/village-slip.mp3");
  expect([check!.whole, ...check!.short].map((p) => [p.text, p.wrote])).toEqual([
    ["ನಮ್ಮ ಹಳ್ಳಿ ತುಂಬಾ ದೂರ ಇದೆ.", "meant"],
    ["ನಮ್ಮ ಹಲ್ಲಿ ತುಂಬಾ", "near"],
    ["ಹಲ್ಲಿತು", "near"],
    ["ಹಳ್ಳಿ", "meant"],
    ["ಹಲ್ಲಿತು.", "near"],
  ]);
});

it.each([
  ["the same word", "kn-IN", { meant: "ಹಾಲು", verdict: "slip" }, "/literal/milk-slip.mp3"],
  ["a word that the ear could not tell either", "hi-IN", { meant: "नाम", verdict: "unsure" }, "/literal/water-slip.mp3"],
  ["another word of the language", "ta-IN", { meant: "வாலை", verdict: "slip" }, "/literal/rain-slip.mp3"],
  ["nothing, and not a word of another language", "en-IN", { meant: "big", verdict: "unsure" }, undefined],
] as const)("shows %s next to an answer without listens", async (_, lang, word, clip) => {
  expect((await checkLike(lang, word))?.clip).toBe(clip);
});

const word = (meant: string, heard: string, start: number): EarWord => ({
  meant, meantRoman: `${meant}'`, heard, heardRoman: `${heard}'`, verdict: meant === heard ? "ok" : "slip", start, end: start + 0.4, aksharas: [],
});
const listen = (words: number[], from: number, to: number, wrote: (string | null)[]): Listen => ({ words, from, to, mode: "verbatim", text: wrote.map((w) => w ?? "hm").join(" "), wrote });
const failed: Listen = { words: [1], from: 0.4, to: 1.1, mode: "verbatim", text: "", failed: true };
const line: Pick<EarReport, "words" | "listens"> = {
  words: [word("our", "our", 0), word("village", "lizard", 0.5), word("far", "far", 1)],
  listens: [
    listen([0, 1, 2], 0, 1.6, ["our", "village", "far"]), listen([0, 1], 0, 1, ["our", "lizard"]), listen([2], 0.9, 1.5, ["far"]),
    listen([1], 0.4, 1, ["villages"]), listen([1], 0.5, 0.9, [null]), failed,
  ],
};
const seen = (e: ReturnType<typeof evidence>) => e?.shown.map((l) => [l.says, l.own].filter(Boolean).join(" "));

it("shows for a word each listen that holds it, also the ones that disagree or failed", () => {
  const found = evidence(line, line.words[1]);
  expect(seen(found)).toEqual(["meant", "near", "other villages", "neither", "failed"]);
  expect([found?.seconds, found?.at, found?.count]).toEqual([1.6, 1, 6]);
});

it("shows all listens when no word is open, and does not hide the one that wrote another word", () => {
  expect(seen(evidence(line))).toEqual(["meant", "other lizard", "meant", "other villages", "neither", "failed"]);
});

it("takes the listens of the new clip for a word that was said once more, and never those of the line", () => {
  const again = { ...line.words[1]!, heard: "village", verdict: "ok" as const, listens: [listen([0], 0, 0.9, ["village"]), listen([0], 0.2, 0.7, ["village"])] };
  const words = line.words.with(1, again);
  const found = evidence({ ...line, words }, again);
  expect(found).toMatchObject({ seconds: 0.9, at: 0, count: 2, words: [{ start: 0.2, end: 0.7 }] });
  expect(seen(found)).toEqual(["meant", "meant"]);
  // That try came from an older edge: then nothing is known, and the listens to the line are no answer.
  const old = { ...again, listens: [] };
  expect(evidence({ ...line, words: line.words.with(1, old) }, old)).toBeNull();
});

it("has nothing to show for an older answer", () => {
  expect(evidence({ words: line.words }, line.words[1])).toBeNull();
});

it("counts the requested near word only at the dare word's position, with at least one short listen", () => {
  const target = word("ಹಳ್ಳಿ", "ಹಳ್ಳಿ", 0.5);
  const report = { ...line, words: line.words.with(1, target) };
  const whole = listen([0, 1, 2], 0, 1.6, ["our", "ಹಲ್ಲಿ", "far"]);
  const other = listen([0, 1], 0, 1, ["ಹಲ್ಲಿ", target.meant]);
  const pair = listen([0, 1], 0, 1, ["our", "ಹಲ್ಲಿ"]);
  const single = listen([1], 0.4, 1, ["ಹಲ್ಲಿ"]);
  expect(dareCount({ ...report, listens: [whole, other] }, target, "ಹಲ್ಲಿ")).toBeNull();
  expect(dareCount({ ...report, listens: [whole, other, pair] }, target, "ಹಲ್ಲಿ")).toEqual({ hits: 2, all: 3 });
  expect(dareCount({ ...report, listens: [other, single] }, target, "ಹಲ್ಲಿ")).toEqual({ hits: 1, all: 2 });
});
