import type { EarReport, EarWord } from "../contract";
import { inDoubt } from "./doubt";

export interface Reading {
  /** Words read right in one minute. Null when the reading was too short to say. */
  perMinute: number | null;
  right: number;
  changed: number;
  skipped: number;
  /** The ear could not decide, and wrote something else down. These count as right: nobody loses a word to a doubt. */
  unsure: number;
}

/** Words that were said and are not in the text. `at`: how many words of the text come before each. */
export const addedTo = (report: EarReport) => report.reading?.added ?? [];

/** A passage is too long to hear every word alone. A word that the whole reading already has as meant stands. */
export const readRight = (w: EarWord) =>
  w.verdict === "ok" || (w.verdict === "unsure" && !!w.heardRoman && w.heardRoman === w.meantRoman);

export function readingOf(report: EarReport): Reading {
  const count = (v: string) => report.words.filter((w) => w.verdict === v).length;
  const unsure = report.words.filter((w) => (w.verdict === "unsure" || inDoubt(w)) && !readRight(w)).length;
  const right = report.words.filter(readRight).length + unsure;
  const heard = report.words.filter((w) => w.verdict !== "missing" && w.end > w.start);
  const seconds = heard.length ? Math.max(...heard.map((w) => w.end)) - Math.min(...heard.map((w) => w.start)) : 0;
  return {
    perMinute: seconds >= 2 ? Math.round((right * 60) / seconds) : null,
    right,
    changed: report.words.filter((w) => w.verdict === "slip" && !inDoubt(w)).length,
    skipped: count("missing"),
    unsure,
  };
}
