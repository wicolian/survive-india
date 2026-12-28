import { describe, expect, it } from "vitest";
import type { EarReport } from "../contract";
import { finish, pronunciation } from "./lesson";

const line = {
  lang: "kn-IN",
  words: [{ own: "ನಮ್ಮ" }, { own: "ಹಳ್ಳಿ" }],
  at: 1,
  heard: { own: "ಹಲ್ಲಿ" },
  gentle: false,
};
const heard: EarReport = {
  lang: "kn-IN",
  state: "strict",
  meant: "ನಮ್ಮ ಹಳ್ಳಿ",
  heard: "ನಮ್ಮ ಹಳ್ಳಿ",
  score: 100,
  ms: 90,
  words: line.words.map(({ own }) => ({
    meant: own,
    heard: own,
    meantRoman: "",
    heardRoman: "",
    start: 0,
    end: 1,
    verdict: "ok",
    aksharas: [],
  })),
};
const slip: EarReport = {
  ...heard,
  words: [
    heard.words[0]!,
    { ...heard.words[1]!, heard: "ಹಲ್ಲಿ", verdict: "slip", proof: "together" },
  ],
};

describe("What earns a spoken stamp on the street", () => {
  it("distinguishes a clean line from a confirmed joke and leaves weak evidence open", () => {
    expect(pronunciation(line, heard)).toBe("match");
    expect(pronunciation(line, slip)).toBe("other");
    for (const report of [
      { ...heard, lost: 1 },
      { ...heard, words: heard.words.slice(1) },
      {
        ...heard,
        words: [{ ...heard.words[0]!, verdict: "missing" }, heard.words[1]!],
      },
      {
        ...heard,
        words: [heard.words[0]!, { ...heard.words[1]!, disputed: true }],
      },
      { ...slip, state: "gentle" },
      {
        ...slip,
        words: [slip.words[0]!, { ...slip.words[1]!, proof: "alone" }],
      },
      { ...slip, words: [slip.words[0]!, { ...slip.words[1]!, heard: "ಇಲಿ" }] },
    ] satisfies EarReport[])
      expect(pronunciation(line, report)).toBe("retry");
    expect(pronunciation({ ...line, gentle: true }, slip)).toBe("retry");
  });
  it("keeps recall and speaking independent through replays", () => {
    const assisted = finish(undefined, false, false);
    expect(assisted).toEqual({ recalled: false, spoken: false });
    const quiet = finish(assisted, true, false);
    expect(quiet).toEqual({ recalled: true, spoken: false });
    expect(finish(quiet, false, true)).toEqual({
      recalled: true,
      spoken: true,
    });
  });
});
