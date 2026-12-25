import type { EarReport, EarWord } from "../contract";

export interface Plain {
  text: string;
  roman?: string | undefined;
  /** It wrote the word that was meant, although another word was heard. */
  repaired: boolean;
}

/** What a normal speech to text wrote for this word, or for the whole line when the word has no clear place in it. */
export function plainFor(report: EarReport, word: EarWord): Plain | null {
  if (word.plain) return { text: word.plain, roman: word.plainRoman, repaired: word.plain === word.meant && word.heard !== word.meant };
  if (report.plain) return { text: report.plain, roman: report.plainRoman, repaired: false };
  return null;
}
