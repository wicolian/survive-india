import type { EarReport, EarWord, Lang, Listen } from "../contract";

/** One piece of a clip that Saaras heard, and what it wrote for it. Nothing is corrected or left out. */
export interface Piece {
  /** Seconds in the clip. */
  from: number;
  to: number;
  /** The words of the line that are in the piece: indexes of `words`. */
  words: number[];
  text: string;
  roman: string;
  /** Which of the two words stands in the text. Null: neither. */
  wrote: "meant" | "near" | null;
}

/** A check that kept every listen. Made by scripts/listens.py from the answers that the bench of the ear has. */
export interface SavedCheck {
  clip: string;
  lang: Lang;
  seconds: number;
  /** The word that the check is about. */
  at: number;
  verdict: "ok" | "slip" | "unsure";
  words: { own: string; roman: string; start: number; end: number }[];
  near: { own: string; roman: string };
  whole: Pick<Piece, "text" | "roman" | "wrote">;
  /** All listens of the check, also the ones that do not hold the word. */
  count: number;
  /** The listens that hold the word, in the order that the ear asked for them. */
  short: Piece[];
}

const all = async () => (await import("./listens.json")).default as SavedCheck[];

export const checkOf = async (clip: string) => (await all()).find((c) => c.clip === clip) ?? null;

/** A saved check in the same language: the same word if there is one, then one that ended the same way. */
export async function checkLike(lang: string, { meant, verdict }: Pick<EarWord, "meant" | "verdict">): Promise<SavedCheck | null> {
  const mine = (await all()).filter((c) => c.lang === lang);
  const same = mine.filter((c) => c.verdict === verdict);
  return same.find((c) => c.words[c.at]?.own === meant) ?? same[0] ?? mine[0] ?? null;
}

/** What a listen says about the word: it wrote the word, the slip, or something else. */
export interface Said {
  says: "meant" | "near" | "other" | "neither" | "nothing" | "failed";
  /** The text that stands for the word, when it is not the word and not the slip. */
  own?: string;
}
export interface Evidence {
  /** The words of the clip, at their place in it. */
  words: { roman: string; start: number; end: number }[];
  seconds: number;
  /** The word that this is about. -1: all of them. */
  at: number;
  /** All listens to the clip, also the ones that are not shown. */
  count: number;
  shown: (Listen & Said)[];
}

/** The listens of an answer: the ones that hold the word, or all of them. Null: the answer kept none, as older ones. */
export function evidence({ words, listens = [] }: Pick<EarReport, "words" | "listens">, word?: EarWord): Evidence | null {
  // A word that was said once more has a clip of its own. The listens to the line say nothing about it.
  if (word?.listens) return ofTry(word, word.listens);
  const [whole] = listens;
  if (!whole) return null;
  const at = word ? words.indexOf(word) : -1;
  const shown = listens.filter((l) => at < 0 || l.words.includes(at));
  return {
    words: words.map((w) => ({ roman: w.meantRoman, start: w.start, end: w.end })),
    seconds: whole.to,
    at,
    count: listens.length,
    shown: shown.map((l) => ({ ...l, ...(at < 0 ? saidAll(l, words) : said(l, l.words.indexOf(at), word!)) })),
  };
}

function ofTry(word: EarWord, listens: Listen[]): Evidence | null {
  const [whole, ...short] = listens;
  if (!whole) return null;
  // All short listens hold the word, so it is where they overlap.
  const start = Math.max(0, ...short.map((l) => l.from));
  const end = Math.min(whole.to, ...short.map((l) => l.to));
  return { words: [{ roman: word.meantRoman, start, end }], seconds: whole.to, at: 0, count: listens.length, shown: listens.map((l) => ({ ...l, ...said(l, 0, word) })) };
}

function said(l: Listen, k: number, word: Pick<EarWord, "meant" | "heard">): Said {
  if (l.failed) return { says: "failed" };
  if (!l.text.trim()) return { says: "nothing" };
  const own = l.wrote?.[k];
  if (!own) return { says: "neither" };
  return own === word.meant ? { says: "meant" } : own === word.heard ? { says: "near" } : { says: "other", own };
}

/** No single word is asked about: the first word of the piece that was not written speaks for it. */
function saidAll(l: Listen, words: EarWord[]): Said {
  const each = l.words.map((i, k) => said(l, k, { meant: words[i]!.meant, heard: "" }));
  return each.find((s) => s.says !== "meant") ?? { says: "meant" };
}

/** Only for a deliberate dare. Count all listens that include the target, but require at least one
 * short match at its aligned position. The final verdict may have picked the intended word. */
export function dareCount(report: Pick<EarReport, "words" | "listens">, target: EarWord, near: string) {
  const found = evidence(report, target);
  if (!found || found.at < 0) return null;
  const matches = found.shown.filter((l) =>
    !l.failed && l.text.trim() && l.wrote?.[l.words.indexOf(found.at)] === near
  );
  return matches.some((l) => l.words.length <= 2) ? { hits: matches.length, all: found.shown.length } : null;
}
