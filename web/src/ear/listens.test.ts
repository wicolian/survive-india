import { expect, it } from "vitest";
import { checkLike, checkOf } from "./listens";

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
