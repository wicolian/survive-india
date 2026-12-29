import { describe, expect, it } from "vitest";
import type { EarReport } from "../contract";
import { apology, finish, offered, pronunciation, remembered } from "./lesson";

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
  // The ear's real answer at the flower stall, 29 Dec: haavu for huuvu, sure, and kooDi for koDi.
  it("still hears the snake when another word of the line was unclear", () => {
    const report: EarReport = { ...slip, words: [{ ...slip.words[0]!, heard: "ನಮ", verdict: "slip", proof: "together" }, slip.words[1]!] };
    expect(pronunciation(line, report)).toBe("other");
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
  // The mock's answer in Kolkata, 29 Dec: "dusho kuRi Taka deb" (220) for the line "dusho Taka deb" (200). Every word of the line is there.
  it("does not take 220 for an offer of 200, and other words change nothing", () => {
    const offer = { own: "দুশো টাকা দেব", number: 1 };
    const report = (heard: string, prices?: number[]): EarReport => ({ ...heard_, meant: offer.own, heard, prices });
    const heard_: EarReport = { ...heard, lang: "bn-IN", words: offer.own.split(" ").map((own) => ({ ...heard.words[0]!, meant: own, heard: own })) };
    expect(offered("bn-IN", offer, 200, report("দুশো টাকা দেব", [200]))).toBe(true);
    expect(offered("bn-IN", offer, 200, report("দাদা দুশো টাকা দেব", [200]))).toBe(true);
    for (const prices of [[220], [200, 220], [2000], []]) expect(offered("bn-IN", offer, 200, report("দুশো কুড়ি টাকা দেব", prices))).toBe(false);
    expect(offered("bn-IN", offer, 200, report("দুশো কুড়ি টাকা দেব"))).toBe(false);
  });
});

/** What the live ear answered on 29 December for a right "oraaL kuuTi kayarraam" and for the words alone. */
describe("What a natural voice says", () => {
  const listen = (text: string, wrote: string[]) => ({ words: wrote.map((_, i) => i), from: 0, to: 1, mode: "transcribe", text, wrote }) as unknown as NonNullable<EarReport["listens"]>[number];
  const word = (meant: string, verdict: string, said = "") => ({ ...heard.words[0]!, meant, heard: said, verdict }) as EarReport["words"][number];

  it("takes a line whose last word is said the everyday way, and not a line without it", () => {
    const own = ["ഒരാൾ", "കൂടി", "കയറാം"];
    const kochi = { lang: "ml-IN", words: own.map((o) => ({ own: o })), at: 0, heard: { own: "ഒരാൽ" }, gentle: true };
    const report = { ...heard, lang: "ml-IN", state: "gentle", words: [word(own[0]!, "ok", own[0]), word(own[1]!, "ok", own[1]), word(own[2]!, "missing")] } as EarReport;
    expect(pronunciation(kochi, { ...report, listens: [listen("ഒരാൾ കൂടി കേറാം.", [own[0]!, own[1]!, "കേറാം"])] })).toBe("match");
    expect(pronunciation(kochi, { ...report, listens: [listen("ഒരാൾ കൂടി.", [own[0]!, own[1]!, ""])] })).toBe("retry");
  });

  it("knows a remembered word in its everyday spelling, and never takes another word or a sure slip", () => {
    const chai = { lang: "bn-IN", words: [{ own: "চাই" }], at: 0, heard: { own: "ছাই" }, gentle: false, also: ["চায়"] };
    const report = (text: string, verdict = "unsure") => ({ ...heard, lang: "bn-IN", words: [word("চাই", verdict, text)], listens: [listen(text, [text])] }) as EarReport;
    expect(remembered(chai, report("চায়।"))).toBe(true);
    expect(remembered(chai, report("আমার একটা ট্যাক্সি চাই।"))).toBe(true);
    expect(remembered(chai, report("ভাত।"))).toBe(false);
    expect(remembered(chai, report("চায়।", "slip"))).toBe(false);
    expect(remembered({ ...chai, also: [] }, report("চায়।"))).toBe(false);
  });

  it("takes chai when only the word cut out alone is unclear, and not when it changes beside its neighbour", () => {
    const taxi = { lang: "bn-IN", words: [{ own: "ট্যাক্সি" }, { own: "চাই" }], at: 1, heard: { own: "ছাই" }, gentle: false, also: ["চায়"] };
    const report = (pair: string) => ({
      ...heard, lang: "bn-IN", words: [word("ট্যাক্সি", "ok", "ট্যাক্সি"), word("চাই", "unsure", "চায়")],
      listens: [listen("ট্যাক্সি চাই।", ["ট্যাক্সি", "চাই"]), listen(`ট্যাক্সি ${pair}`, ["ট্যাক্সি", pair]), { ...listen("চায়", ["চায়"]), words: [1] }],
    }) as EarReport;
    expect(pronunciation(taxi, report("চাই"))).toBe("match");
    expect(pronunciation(taxi, report("ছাই"))).toBe("retry");
  });

  it("takes the right price in the whole line although one sound of the number is unclear, and not the price alone", () => {
    const own = "ਸੱਠ ਰੁਪਏ ਲੈ ਲਓ", offer = { own, number: 1 }, words = own.split(" ");
    const report = (wrote: (string | null)[], prices: number[]) => ({
      ...heard, lang: "pa-IN", prices, words: words.map((w, i) => (i === 1 ? word(w, "ok", w) : i ? word(w, "missing") : word(w, "unsure", "ਸਾਠ"))), listens: [listen("60 ਰੁਪਏ ਲੈ ਲਓ।", wrote as string[])],
    }) as EarReport;
    expect(offered("pa-IN", offer, 60, report(words, [60]))).toBe(true);
    expect(offered("pa-IN", offer, 60, report([words[0]!, null, words[2]!, words[3]!], [60]))).toBe(true);
    expect(offered("pa-IN", offer, 60, report(words, [70]))).toBe(false);
    expect(offered("pa-IN", offer, 60, report([words[0]!, words[1]!, null, null], [60]))).toBe(false);
  });

  it("takes a rough sorry and an English one, and no other line", () => {
    const report = (text: string, score: number, first = text.split(" ")[0]!) => ({
      ...heard, heard: text, score, words: [word("ಕ್ಷಮಿಸಿ", first ? "unsure" : "missing", first), word("ಅಣ್ಣ", "unsure", "ಅನ್ನ")],
    }) as EarReport;
    // The ear's real answers to one learner, 29 Dec: his sorry, and the line of the first step in place of it.
    expect(apology("kn-IN", report("ಶಮಶಿ ಅನ್ನ.", 50))).toBe(true);
    expect(apology("kn-IN", report("ನಮ್ಮ ಹಳ್ಳಿ ತುಂಬಾ ದೂರ ಇದೆ.", 0))).toBe(false);
    expect(apology("kn-IN", report("ಸಾರಿ, ಮಂಜು.", 0))).toBe(true);
    expect(apology("kn-IN", report("ಅಣ್ಣ", 50, ""))).toBe(false);
  });
});
