import type { EarReport } from "../contract";

export interface Reading {
  /** Words read right in one minute. Null when the reading was too short to say. */
  perMinute: number | null;
  right: number;
  changed: number;
  skipped: number;
  /** The ear could not decide. These count as right: nobody loses a word to a doubt. */
  unsure: number;
}

export function readingOf(report: EarReport): Reading {
  const count = (v: string) => report.words.filter((w) => w.verdict === v).length;
  const unsure = count("unsure");
  const right = count("ok") + unsure;
  const heard = report.words.filter((w) => w.verdict !== "missing" && w.end > w.start);
  const seconds = heard.length ? Math.max(...heard.map((w) => w.end)) - Math.min(...heard.map((w) => w.start)) : 0;
  return {
    perMinute: seconds >= 2 ? Math.round((right * 60) / seconds) : null,
    right,
    changed: count("slip"),
    skipped: count("missing"),
    unsure,
  };
}
