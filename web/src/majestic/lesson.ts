import type { EarReport } from "../contract";
import { isThisLine } from "../ear/other-line";

type Target = {
  lang: string;
  words: readonly { own: string }[];
  at: number;
  heard: { own: string };
  gentle: boolean;
};

const sameWords = (own: readonly string[], report: EarReport) =>
  report.words.length === own.length && report.words.every((w, i) => w.meant === own[i]);

/** Did the player say the word of the lesson?
 *  "match": the ear heard that word, and the line around it was there. "other": the ear is sure of the other word, and only that
 *  starts the joke. "retry": all the rest, and then nobody says that the player was wrong. */
export function pronunciation(line: Target, report: EarReport): "match" | "other" | "retry" {
  if (report.lang !== line.lang || report.lost || !sameWords(line.words.map((w) => w.own), report) || !isThisLine(report)) return "retry";
  if (report.words.some((w, i) => w.disputed || (i !== line.at && w.verdict === "missing"))) return "retry";
  const focus = report.words[line.at]!;
  if (focus.verdict === "ok" && focus.heard === focus.meant) return "match";
  // The line was there (see above). Another word of it may be unclear: it changes nothing about this one.
  if (focus.verdict === "slip" && focus.heard === line.heard.own && focus.proof === "together" && report.state === "strict" && !line.gentle) return "other";
  return "retry";
}

/** The ear is not sure, but it may have been the other word. It is good for a tip, and never for a verdict. */
export const maybeOther = (line: Target, report: EarReport): boolean =>
  report.lang === line.lang && report.words[line.at]?.verdict === "slip" && report.words[line.at]?.heard === line.heard.own;

/** Did the driver understand the line? Its first `number` words count: of an offer they are the price. The sounds of the other words do not matter. */
export function understood(lang: string, line: { own: string; number: number }, report: EarReport): boolean {
  return report.lang === lang && sameWords(line.own.split(" "), report) && isThisLine(report)
    && report.words.slice(0, line.number).every((w) => w.verdict === "ok" && !w.disputed);
}
/** Did he understand this price? "220" has all the words of "200" in it, so the whole amount counts, and it is the only one. */
export const offered = (lang: string, offer: { own: string; number: number }, rupees: number, report: EarReport): boolean =>
  understood(lang, offer, report) && !!report.prices?.length && report.prices.every((n) => n === rupees);

export type Stamp = { recalled: boolean; spoken: boolean; steps?: How[] };
/** How a step was done. "voice": the ear confirmed it. "tap": a card. "helped": the lesson went on without it. */
export type How = "voice" | "tap" | "helped";
const RANK: Record<How, number> = { helped: 0, tap: 1, voice: 2 };

export function finish(previous: Stamp | undefined, unaided: boolean, spoken: boolean): Stamp {
  return {
    recalled: unaided || previous?.recalled === true,
    spoken: spoken || previous?.spoken === true,
  };
}

/** What a stamp says. A step with help is not a tap, and a street with one is not "by tapping". */
export function stampOf(how: readonly How[]): { big: string; small: string } {
  const voice = how.filter((h) => h === "voice").length;
  if (voice) return { big: `${voice} of ${how.length}`, small: "by voice" };
  return { big: "Done", small: how.every((h) => h === "tap") ? "by tapping" : "with help" };
}

/** A later run never takes a better one away. */
export const better = (before: readonly How[] | undefined, now: readonly How[]): How[] =>
  now.map((how, i) => (before?.[i] && RANK[before[i]] > RANK[how] ? before[i] : how));
