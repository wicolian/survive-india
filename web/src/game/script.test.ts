import { expect, it } from "vitest";
import type { EarReport, EarWord, HeardLine } from "../contract";
import { gotThrough } from "../screens/EarSays";
import { showsScript } from "./store";

it("shows a new player the letters of the street only when the app is in the same letters, until the player decides", () => {
  expect(showsScript({ script: null, ui: "en-IN" }, "kn-IN")).toBe(false);
  expect(showsScript({ script: null, ui: "hi-IN" }, "kn-IN")).toBe(false);
  expect(showsScript({ script: null, ui: "kn-IN" }, "kn-IN")).toBe(true);
  expect(showsScript({ script: null, ui: "hi-IN" }, "mr-IN")).toBe(true);
  expect(showsScript({ script: true, ui: "en-IN" }, "kn-IN")).toBe(true);
  expect(showsScript({ script: false, ui: "kn-IN" }, "kn-IN")).toBe(false);
});

it("says that he understood only when he answered the line, and never next to a word that slipped", () => {
  const report = (...verdicts: EarWord["verdict"][]) => ({ words: verdicts.map((verdict) => ({ verdict })) }) as EarReport;
  const heard: HeardLine = { text: "ನಮಸ್ಕಾರ ಅಣ್ಣ", roman: "namaskaara aNNa" };
  expect(gotThrough(report("ok", "unsure", "unsure"), { heard, mood: "idle" })).toBe(true);
  expect(gotThrough(report("ok", "unsure"), { heard, mood: "confused" })).toBe(false);
  expect(gotThrough(report("ok", "unsure"), { mood: "idle" })).toBe(false);
  expect(gotThrough(report("slip", "unsure"), { heard, mood: "idle" })).toBe(false);
});
