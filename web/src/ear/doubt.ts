import type { EarReport, EarWord } from "../contract";

/** In its line the word passes. Cut out and heard alone, it sounds like another word. A right word said fast can do that
 *  too, so nobody is blamed: the player says this one word once more, and that try decides. */
export const inDoubt = (w: EarWord): boolean => w.verdict === "slip" && w.proof === "alone";

/** A word that we are not sure of: the ear could not tell, or the whole line has another word than the one it passed. */
export const doubtful = (w: EarWord) => w.verdict === "unsure" || (w.verdict === "ok" && !!w.disputed);

/** Is one word alone not proven with real people in this language? Then a right word can come back as its neighbour, again
 *  and again, so a try that does not pass is never the player's fault. A whole line has a proof of its own: `EarState`. */
export const canMishear = ({ lang }: Pick<EarReport, "lang">): boolean => !__ONE_WORD_PROVEN__.includes(lang);

/** The word as a question that nobody can answer: no slip, and not right. */
export function leftOpen({ slip: _, proof: __, ...word }: EarWord): EarWord {
  return { ...word, verdict: "unsure" };
}

/** What the one more try says about the word: right, a slip after all, or nothing. There is never a third try. */
export function decide(heard: EarWord): { word: EarWord; end: "right" | "slip" | "open" } {
  if (heard.verdict === "ok") return { word: heard, end: "right" };
  if (heard.verdict === "slip" && !inDoubt(heard)) return { word: heard, end: "slip" };
  return { word: leftOpen(heard), end: "open" };
}

/** Only one word is asked for, and only once. Any other word in doubt is a word that nobody can tell. */
export const askOnly = (words: EarWord[], asked?: string): EarWord[] =>
  words.map((w) => (inDoubt(w) && w.meant !== asked ? decide(w).word : w));

const lost = (w: EarWord) => (w.verdict === "slip" && !inDoubt(w)) || w.verdict === "missing";

/** The word to open first: one that did not land, then one to ask about. -1: none. */
export function firstOpen(words: EarWord[]): number {
  const i = words.findIndex(lost);
  return i >= 0 ? i : words.findIndex(inDoubt);
}
