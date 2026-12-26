import type { EarReport, EarWord } from "../../contract";
import { inDoubt } from "../../ear/doubt";

/** How a word of the visitor looks. "slip" is red, and only a language that is proven with real people can have it. "ask": it only
 *  sounded like another word, and nobody is wrong. */
export type Tone = "ok" | "slip" | "ask" | "unsure" | "missing";

export function toneOf(w: EarWord, { state }: Pick<EarReport, "state">): Tone {
  if (w.verdict !== "slip") return w.verdict;
  return state === "strict" && !inDoubt(w) ? "slip" : "ask";
}

/** The one word that the answer talks about: a slip first, then a question, then a word that did not come through. -1: every word was clear. */
export function firstToTell(words: EarWord[], report: Pick<EarReport, "state">): number {
  const tones = words.map((w) => toneOf(w, report));
  for (const t of ["slip", "ask", "missing", "unsure"] as const) if (tones.includes(t)) return tones.indexOf(t);
  return -1;
}
