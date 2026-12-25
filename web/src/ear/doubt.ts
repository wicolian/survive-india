import type { EarWord } from "../contract";

/** In its line the word passes. Cut out and heard alone, it sounds like another word. A right word said fast can do that
 *  too, so nobody is blamed: the player says this one word once more, and that try decides. */
export const inDoubt = (w: EarWord): boolean => w.verdict === "slip" && w.proof === "alone";

/** What the one more try says about the word: right, a slip after all, or nothing. There is never a third try. */
export function decide(heard: EarWord): { word: EarWord; end: "right" | "slip" | "open" } {
  if (heard.verdict === "ok") return { word: heard, end: "right" };
  if (heard.verdict === "slip" && !inDoubt(heard)) return { word: heard, end: "slip" };
  const { slip: _, proof: __, ...word } = heard;
  return { word: { ...word, verdict: "unsure" }, end: "open" };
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
