import type { EarReport, EarWord } from "../contract";
import { canMishear } from "../ear/doubt";
import { isThisLine } from "../ear/other-line";
import type { Lang } from "./tongues";
import type { Help } from "./turns";

/** Word boundaries in seconds, measured in the six stored help recordings.
 *  Keep these separate from the ear's times, which belong to the player. */
const cuts: Record<Lang, [place: number[], direction: number[]]> = {
  "kn-IN": [[0, 0.4, 0.66, 1.04], [0, 0.91, 1.46, 1.98, 2.53]],
  "hi-IN": [[0, 0.65, 1.23, 1.38, 1.86, 2.22], [0, 0.46, 0.65, 1.25, 1.75, 2.38]],
  "ta-IN": [[0, 0.53, 0.84, 1.33], [0, 0.45, 0.99, 1.31, 1.68, 2.3]],
};

export function helpWord(lang: Lang, line: Help, word: string) {
  const words = line.own.normalize().split(" ");
  const few = word.normalize().split(" ");
  const i = words.findIndex((_, at) => few.every((w, j) => words[at + j] === w));
  const times = cuts[lang][line.means === "manju.line1" ? 0 : 1];
  return i < 0 ? null : { from: times[i]!, to: times[i + few.length]! };
}

/** The agent's transcript chooses a line, never a verdict. A doubtful cut,
 *  an unproven language or another sentence cannot support a correction. */
export function resultOf(report: EarReport, target: string) {
  const { words } = report;
  const fits = words.map((w) => w.meant).join(" ").normalize() === target.normalize();
  const sure = fits && report.measured !== false && report.state === "strict" &&
    (words.length === 1 ? !canMishear(report) : isThisLine(report));
  const slip = sure && words.find((w) => w.verdict === "slip" && w.proof === "together");
  if (slip) return { verdict: "slip", word: slip } as const;
  const open = words.find((w) => w.verdict !== "ok");
  if (!fits || open || !words.length || report.lost) return { verdict: "unsure", word: fits ? open : undefined } as const;
  return { verdict: "ok" } as const;
}

export function wordPart(word: EarWord, seconds: number, pad: number) {
  if (word.start < 0 || word.end <= word.start || word.start >= seconds) return null;
  return { from: Math.max(0, word.start - pad), to: Math.min(seconds, word.end + pad) };
}
