import type { PhraseHeard } from "../contract";

/** What is left when the words that nobody can compare are taken out. */
export function count({ words }: Pick<PhraseHeard, "words">) {
  const compared = words.filter((w) => w.state !== "notCompared");
  return { same: compared.filter((w) => w.state === "same").length, all: compared.length };
}

/** Sarvam wrote the phrase as it is. */
export const wholePhrase = (a: Pick<PhraseHeard, "words">) => {
  const { same, all } = count(a);
  return all > 0 && same === all;
};
