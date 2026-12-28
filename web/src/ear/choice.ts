import type { EarReport, EarWord } from "../contract";

// The price words in engine's Kannada bargaining rules. Match only whole words.
const price = {
  ಕಡಿಮೆ: { roman: "kaDime", meaning: "less" },
  ಜಾಸ್ತಿ: { roman: "jaasti", meaning: "more" },
} as const;
const priceWord = (text: string) => Object.hasOwn(price, text) ? price[text as keyof typeof price] : undefined;

export function choice(report: EarReport, word: EarWord, terms: { more: string; less: string }) {
  if (word.verdict === "ok" || word.listens || word.proof === "alone") return null;
  // Never guess a position in a partial transcript. When there is no alignment, every other word must match.
  const at = report.words.indexOf(word);
  if (at < 0) return null;
  const plain = report.plain?.split(/[\s,.!?।]+/).filter(Boolean);
  const aligned = plain?.length === report.words.length && report.words.every((w, i) => i === at || w.meant === plain[i]);
  const heard = word.plain || (aligned && plain[at]);
  if (!heard || heard === word.meant) return null;
  if (report.lang === "kn-IN") {
    const a = priceWord(heard), b = priceWord(word.meant);
    if (a && b) return { said: a.roman, heardMeaning: terms[a.meaning], need: b.roman, meantMeaning: terms[b.meaning] };
  }
  const slip = word.slip;
  if (slip?.kind !== "other" || heard !== word.heard || !word.heardRoman || !slip.heardMeaning || !slip.meantMeaning) return null;
  return { said: word.heardRoman, heardMeaning: slip.heardMeaning, need: word.meantRoman, meantMeaning: slip.meantMeaning };
}
