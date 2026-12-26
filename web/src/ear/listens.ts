import type { EarWord, Lang } from "../contract";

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
