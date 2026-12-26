import type { EarReport } from "../contract";

/** The share of its words that must be there. Under it the ride drops the report too: `read_line` in crates/edge/src/play.rs. */
const LEAST = 0.34;

/**
 * Did the clip hold this line at all? A word is there when the ear heard it right or as a slip of a sound, or when the listen to
 * the whole line wrote it. A slip of the kind "other" is another word: English "away" for "ide". If the line is not there, the person said something else, and then no word of the report says anything about their sounds.
 *
 * The ride asks this of the first listen, and /v1/ear gives the answer after the close listens. These can turn a word that was
 * there into "not sure", so the whole line counts too. The numbers are in other-line.test.ts.
 */
export function isThisLine({ words, listens }: Pick<EarReport, "words" | "listens">): boolean {
  const whole = listens?.[0]?.wrote;
  const there = words.filter((w, i) => w.verdict === "ok" || (w.verdict === "slip" && w.slip?.kind !== "other") || whole?.[i] === w.meant).length;
  return there / words.length >= LEAST;
}
