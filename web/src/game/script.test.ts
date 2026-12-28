import { expect, it } from "vitest";
import type { EarReport, EarWord, HeardLine, Listen } from "../contract";
import { gotThrough, gotUnsure, noDoubtLeft } from "../screens/EarSays";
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

it("shows a word that it is not sure of as no mistake, only when he understood and no listen wrote another word", () => {
  const word = (meant: string, heard: string, verdict: EarWord["verdict"]) => ({ meant, meantRoman: meant, heard, verdict }) as EarWord;
  const listen = (words: number[], ...wrote: (string | null)[]): Listen => ({ words, from: 0, to: 1, mode: "transcribe", text: "x", wrote });
  const said = (...listens: Listen[]) => ({ words: [word("ನಮಸ್ಕಾರ", "ನಮಸ್ಕಾರ", "ok"), word("ಅಣ್ಣ", "ಅನ್ನ", "unsure")], listens }) as unknown as EarReport;
  const whole = listen([0, 1], "ನಮಸ್ಕಾರ", "ಅಣ್ಣ");
  const turn = { heard: { text: "ನಮಸ್ಕಾರ ಅಣ್ಣ", roman: "namaskaara aNNa" }, mood: "idle" } as const;
  expect(noDoubtLeft(said(whole, listen([1], null)), turn)).toBe(true);
  expect(noDoubtLeft(said(whole, listen([1], "ಅನ್ನ")), turn)).toBe(false);
  expect(noDoubtLeft(said(whole, listen([1], "ಅಣ್ಣ")), { ...turn, mood: "confused" })).toBe(false);
  expect(noDoubtLeft(said(), turn)).toBe(false);
});

it("puts \"he understood you\" over a word that it is not sure of, and not over \"more\" said for \"less\"", () => {
  const word = (meant: string, verdict: EarWord["verdict"], more: Partial<EarWord> = {}) => ({ meant, meantRoman: meant, heard: meant, verdict, ...more }) as EarWord;
  const said = (...words: EarWord[]) => ({ lang: "kn-IN", words }) as unknown as EarReport;
  const turn = { heard: { text: "ಅಣ್ಣ ಕಡಿಮೆ", roman: "aNNa kaDime" }, mood: "idle" } as const;
  expect(gotUnsure(said(word("ಅಣ್ಣ", "ok"), word("ಕಡಿಮೆ", "unsure")), turn)).toBe(true);
  expect(gotUnsure(said(word("ಅಣ್ಣ", "ok"), word("ಕೊಡ್ತೀನಿ", "ok", { disputed: true, plain: "ಮಾಡ್ತೀನಿ" })), turn)).toBe(true);
  expect(gotUnsure(said(word("ಅಣ್ಣ", "ok"), word("ಕಡಿಮೆ", "unsure", { plain: "ಜಾಸ್ತಿ" })), turn)).toBe(false);
  expect(gotUnsure(said(word("ಅಣ್ಣ", "ok"), word("ಕಡಿಮೆ", "ok")), turn)).toBe(false);
});
