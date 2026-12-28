import { describe, expect, it } from "vitest";
import type { EarWord, SlipKind } from "../contract";
import { change, columns, markHeard, markMeant, newsOf, nextAim, type Aim } from "./aim";

type Try = [heard: string, roman: string, kind: SlipKind, at: number[]];
const slip = (meant: string, meantRoman: string, [heard, heardRoman, kind, at]: Try, tip = kind): EarWord =>
  ({ meant, meantRoman, heard, heardRoman, verdict: "slip", start: 0, end: 1, aksharas: [], slip: { kind, at, tip } });
/** The words, the spelling and the places are what crates/ear gives for these pairs. */
const show = (w: EarWord, was?: Aim) => {
  const aim = nextAim(was, w)!;
  return { aim, meant: markMeant(w, aim)?.join("|"), heard: markHeard(w, aim)?.join("|"), change: change(w, aim) };
};

describe("the part of a word to change", () => {
  it.each<[string, string, Try, string, string, [string, string]]>([
    ["ಹಳ್ಳಿ", "haLLi", ["ಹಲ್ಲಿ", "halli", "retroflex", [1]], "ha|LLi|", "ha|lli|", ["LL", "ll"]],
    // The r was right and closes the sound before it. When the r itself is off, it is in the mark.
    ["ಬರ್ತೀರಾ", "bartiiraa", ["ಬರ್ತಿರಾ", "bartiraa", "length", [1]], "bar|tii|raa", "bar|ti|raa", ["tii", "ti"]],
    ["ಬರ್ತೀರಾ", "bartiiraa", ["ಬದ್ತೀರಾ", "badtiiraa", "other", [1]], "ba|rtii|raa", "ba|dtii|raa", ["rt", "dt"]],
    // The north writes vowels that nobody says.
    ["पढ़ना", "paRhnaa", ["पड़ना", "paRnaa", "aspiration", [1]], "pa|Rh|naa", "pa|R|naa", ["Rh", "R"]],
    // Two parts are off, and the tip is about the length.
    ["ಹಾಲು", "haalu", ["ಹಲ್ಲು", "hallu", "length", [0, 1]], "|haa|lu", "|ha|llu", ["haa", "ha"]],
  ])("%s", (meant, roman, heard, marked, came, [right, wrong]) => {
    expect(show(slip(meant, roman, heard))).toMatchObject({ meant: marked, heard: came, change: { right, wrong } });
  });

  it("marks nothing in a word that came out with other parts", () => {
    const { meant, heard, change } = show(slip("ಅರವತ್ತು", "aravattu", ["ನೂರಐವತ್ತು", "nuuraaivattu", "other", [0]]));
    expect({ meant, heard, change }).toEqual({ meant: "|a|ravattu", heard: undefined, change: null });
  });

  it("stays over the tries until the ear hears it right, and only then goes to the next one", () => {
    const say = (...heard: Try) => slip("ಬರ್ತೀರಾ", "bartiiraa", heard);
    const first = show(say("ಬರ್ತಿರಾ", "bartiraa", "length", [1]));
    const both = show(say("ಪರ್ತಿರಾ", "partiraa", "voicing", [0, 1]), first.aim);
    expect(both).toMatchObject({ aim: { tip: "length" }, meant: "bar|tii|raa", heard: "par|ti|raa" });
    const unclear = nextAim(both.aim, { ...say("", "", "other", []), verdict: "unsure", slip: undefined });
    expect(unclear).toEqual(both.aim);
    const next = show(say("ಪರ್ತೀರಾ", "partiiraa", "voicing", [0]), unclear);
    expect(next).toMatchObject({ aim: { done: "tii", tip: "voicing" }, meant: "|ba|rtiiraa", change: { right: "b", wrong: "p" } });
    expect(nextAim(next.aim, say("ಪರ್ತೀರಾ", "partiiraa", "voicing", [0]))).not.toHaveProperty("done");
  });
});

/** Each try of "bartiiraa": what crates/ear gives for it. */
const TRIES = {
  bartiraa: ["ಬರ್ತಿರಾ", "bartiraa", "length", [1]],
  partiraa: ["ಪರ್ತಿರಾ", "partiraa", "voicing", [0, 1]],
  partiiraa: ["ಪರ್ತೀರಾ", "partiiraa", "voicing", [0]],
} satisfies Record<string, Try>;

describe("the last try next to the one before", () => {
  const after = (...tries: (keyof typeof TRIES)[]) => {
    let aim: Aim | undefined, w!: EarWord;
    for (const t of tries) aim = nextAim(aim, (w = slip("ಬರ್ತೀರಾ", "bartiiraa", TRIES[t])));
    return { news: newsOf(aim!), rows: columns(w, aim!)!.map((c) => `${c.need.join("")}/${c.came.join("")}${c.off ? ` ${c.off}` : ""}`) };
  };
  const unsure = { what: "unsure", sound: "b" } as const;
  it.each<[string, (keyof typeof TRIES)[], ReturnType<typeof after>["news"], string[]]>([
    ["says nothing new about the first one", ["bartiraa"], null, ["bar/bar", "tii/ti aim", "raa/raa"]],
    ["tells a second sound, and does not blame it yet", ["bartiraa", "partiraa"], { what: "two" }, ["bar/par once", "tii/ti aim", "raa/raa"]],
    ["blames it when two tries agree", ["bartiraa", "partiraa", "partiraa"], null, ["bar/par wrong", "tii/ti aim", "raa/raa"]],
    ["is not sure of a sound that is right again", ["bartiraa", "partiraa", "bartiraa"], unsure, ["bar/bar", "tii/ti aim", "raa/raa"]],
    ["is not sure when it comes and goes", ["bartiraa", "partiraa", "bartiraa", "partiraa"], unsure, ["bar/par once", "tii/ti aim", "raa/raa"]],
    ["lets a doubt go when two tries agree that it is right", ["bartiraa", "partiraa", "bartiraa", "bartiraa"], null, ["bar/bar", "tii/ti aim", "raa/raa"]],
    ["does not blame a sound that comes and goes when it is next", ["bartiraa", "partiraa", "bartiraa", "partiiraa"], unsure, ["bar/par doubt", "tii/tii", "raa/raa"]],
    ["goes to the next sound when the first is right", ["bartiraa", "partiiraa"], { what: "next" }, ["bar/par aim", "tii/tii", "raa/raa"]],
  ])("%s", (_, tries, news, rows) => {
    expect(after(...tries)).toEqual({ news, rows });
  });

  it("lines nothing up when it is not clear which letters belong together", () => {
    const w = slip("ಅರವತ್ತು", "aravattu", ["ನೂರಐವತ್ತು", "nuuraaivattu", "other", [0]]);
    expect(columns(w, nextAim(undefined, w)!)).toBeNull();
  });
});
