import type { PhraseHeard } from "../contract";

/** What is left when the words that nobody can compare are taken out. */
export function count({ words }: Pick<PhraseHeard, "words">) {
  const compared = words.filter((w) => w.state !== "notCompared");
  return { same: compared.filter((w) => w.state === "same").length, all: compared.length };
}

/** How to say each word of the phrase, in the letters a to z. Empty when it does not go word by word. */
export function romanWords(roman: string | undefined, words: number): string[] {
  const all = (roman ?? "").split(/\s+/).map((w) => w.replace(/^\p{P}+|\p{P}+$/gu, "")).filter(Boolean);
  return all.length === words ? all : [];
}

/** Sarvam wrote the phrase as it is. */
export const wholePhrase = (a: Pick<PhraseHeard, "words">) => {
  const { same, all } = count(a);
  return all > 0 && same === all;
};
