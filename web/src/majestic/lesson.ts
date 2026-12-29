import type { EarReport } from "../contract";
import { isThisLine } from "../ear/other-line";

type Target = {
  lang: string;
  words: readonly { own: string }[];
  at: number;
  heard: { own: string };
  gentle: boolean;
  /** Other spellings that the ear writes for the right word when it is cut out alone: "chay" for "chai". */
  also?: readonly string[];
};

const sameWords = (own: readonly string[], report: EarReport) =>
  report.words.length === own.length && report.words.every((w, i) => w.meant === own[i]);

/** Did the player say the word of the lesson?
 *  "match": the ear heard that word, and the line around it was there. "other": the ear is sure of the other word, and only that
 *  starts the joke. "retry": all the rest, and then nobody says that the player was wrong. */
export function pronunciation(line: Target, report: EarReport): "match" | "other" | "retry" {
  if (report.lang !== line.lang || report.lost || !sameWords(line.words.map((w) => w.own), report) || !isThisLine(report)) return "retry";
  // A close listen can lose a word that is run together with the next one, or said the everyday way: "keerraam" for "kayarraam".
  // The listen to the whole line then still has a word in its place, and only the word of the lesson must be exact.
  const whole = report.listens?.[0]?.wrote;
  if (report.words.some((w, i) => w.disputed || (i !== line.at && w.verdict === "missing" && !whole?.[i]))) return "retry";
  const focus = report.words[line.at]!;
  if (focus.verdict === "ok" && focus.heard === focus.meant) return "match";
  // Beside its neighbours the word was exact each time, and only the word cut out alone has the other spelling. In a check with four
  // computer voices all right clips were like this or better, and no clip of the wrong word was: there the neighbour listen changes.
  const beside = (report.listens ?? []).filter((l) => l.words.length > 1 && l.words.includes(line.at));
  if (focus.verdict === "unsure" && line.also?.includes(focus.heard.normalize("NFC")) && beside.length > 1 && beside.every((l) => l.wrote?.[l.words.indexOf(line.at)] === focus.meant)) return "match";
  // The line was there (see above). Another word of it may be unclear: it changes nothing about this one.
  if (focus.verdict === "slip" && focus.heard === line.heard.own && focus.proof === "together" && report.state === "strict" && !line.gentle) return "other";
  return "retry";
}

/** Did the player remember the word? One word alone gives the ear little to go on, and here the question is the word and not its sound.
 *  So the listen to the whole clip is enough, also in an everyday spelling, and also when the player said the whole line. A sure slip
 *  is never enough. */
export function remembered(word: Target, report: EarReport): boolean {
  if (pronunciation(word, report) === "match") return true;
  if (report.lang !== word.lang || report.lost || !sameWords(word.words.map((w) => w.own), report)) return false;
  if (report.words.some((w) => w.disputed || w.verdict === "slip")) return false;
  const said = (report.listens?.[0]?.text ?? "").normalize("NFC").split(/[\s.,!?।]+/u);
  return [word.words[word.at]!.own, ...(word.also ?? [])].some((w) => said.includes(w.normalize("NFC")));
}

/** The ear is not sure, but it may have been the other word. It is good for a tip, and never for a verdict. */
export const maybeOther = (line: Target, report: EarReport): boolean =>
  report.lang === line.lang && report.words[line.at]?.verdict === "slip" && report.words[line.at]?.heard === line.heard.own;

/** Did the driver understand the line? Its first `number` words count: of an offer they are the price. The sounds of the other words do not matter. */
function understood(lang: string, line: { own: string; number: number }, report: EarReport): boolean {
  return report.lang === lang && sameWords(line.own.split(" "), report) && isThisLine(report)
    && report.words.slice(0, line.number).every((w) => w.verdict === "ok" && !w.disputed);
}
/** Is every word of the line there, clear or not? "two hundred rupees" in English has the price and not the verb of the line.
 *  The whole listen can write "₹60", and then only a close listen has the word for rupees. */
const allThere = (report: EarReport): boolean => {
  const whole = report.listens?.[0]?.wrote;
  return report.words.every((w, i) => !w.disputed && w.slip?.kind !== "other" && (w.verdict === "ok" || !!whole?.[i]));
};
/** Did he understand this price? "220" has all the words of "200" in it, so the whole amount counts, and it is the only one.
 *  With the right amount and the whole line, one unclear sound in the number changes nothing: a driver takes the offer. */
export const offered = (lang: string, offer: { own: string; number: number }, rupees: number, report: EarReport): boolean =>
  !!report.prices?.length && report.prices.every((n) => n === rupees)
  && (understood(lang, offer, report) || (report.lang === lang && sameWords(offer.own.split(" "), report) && isThisLine(report) && allThere(report)));

const SORRY = ["sorry", "ಸಾರಿ", "ಸಾರೀ", "सॉरी", "सारी", "सोरी", "சாரி", "ஸாரி", "சோரி", "సారీ", "సారి", "സോറി", "സോറീ", "সরি", "সরী", "સોરી", "સૉરી", "ਸੌਰੀ", "ਸੋਰੀ", "ਸਾਰੀ", "ସରି", "ସୋରି"];
/** An angry driver wants to hear that you are sorry, and not a perfect sound. So a rough try at his words is enough, and so is
 *  the English word that every street knows. The caller has already looked for an insult in it. */
export const apology = (lang: string, report: EarReport): boolean =>
  report.lang === lang && (report.tone === "sorry" || (!!report.words[0]?.heard && report.score >= 40)
    || report.heard.toLowerCase().split(/[\s,.!?।]+/).some((w) => SORRY.includes(w)));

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
