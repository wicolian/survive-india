import type { EarReport, EarWord } from "../contract";
import { canMishear, inDoubt } from "./doubt";

/** What the new sentence says about the one word that it is for.
 *  right: the word was clear, and so was enough of the sentence around it. near: the near word again.
 *  part: the word came, and most of the sentence did not. unsure: nobody can tell, so nobody is blamed. */
export type FreshEnd = "right" | "near" | "part" | "unsure";

/** Looks only at the word. A slip of another word is not what the player came for. */
export function judgeFresh(report: EarReport, meant: string): { end: FreshEnd; word?: EarWord } {
  const word = report.words.find((w) => w.meant === meant);
  if (!word) return { end: "unsure" };
  if (word.verdict === "slip" && !inDoubt(word) && !canMishear(report)) return { end: "near", word };
  if (word.verdict !== "ok") return { end: "unsure", word };
  // The word said alone is the old exercise. A new sentence has to be a sentence.
  const others = report.words.filter((w) => w !== word);
  const said = others.filter((w) => w.verdict !== "missing").length;
  return { end: said * 2 >= others.length ? "right" : "part", word };
}
