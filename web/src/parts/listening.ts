export const rounds = [
  { words: ["village", "lizard"], lines: ["look", "photo", "like"], sound: "LL" },
  { words: ["house", "stool"], lines: ["whose", "new", "old"], sound: "N" },
] as const;

export type Pair = (typeof rounds)[number];
export type Word = Pair["words"][number];
export type Answer = Word | "unsure";

// Pick the word we hear twice and where the other one falls. All six orders are possible.
export function questions(pair: Pair) {
  const twice = Math.random() < 0.5 ? 0 : 1;
  const onceAt = Math.floor(Math.random() * pair.lines.length);
  return pair.lines.map((line, i) => ({ line, word: pair.words[i === onceAt ? 1 - twice : twice]! }));
}

export function countRight(lines: ReturnType<typeof questions>, answers: Answer[]) {
  return lines.filter(({ word }, i) => answers[i] === word).length;
}

const key = "street.listen.kn.village.v1";
type Score = { right: number; date: string };

export function lastScore(): Score | null {
  try {
    // Old results were bare words. Only a complete three-line score has a date.
    const score = JSON.parse(localStorage.getItem(key) ?? "null");
    if (Number.isInteger(score?.right) && score.right >= 0 && score.right <= 3 &&
        typeof score.date === "string" && Number.isFinite(Date.parse(score.date))) return score;
  } catch { /* Old value or storage unavailable. */ }
  return null;
}

export function saveScore(right: number): Score {
  const score = { right, date: new Date().toISOString() };
  try { localStorage.setItem(key, JSON.stringify(score)); } catch { /* Still show this round. */ }
  return score;
}
