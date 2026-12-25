import { readFileSync } from "node:fs";

/** The languages where one word said alone is proven with real people. The measurement decides it, and the build reads it:
 *  a new measurement changes the app by itself. */
const { languages } = JSON.parse(readFileSync(new URL("../../lab/human/languages.json", import.meta.url), "utf8"));
const proven = Object.keys(languages).filter((lang) => languages[lang].oneWord?.proven === true);

export const oneWord = { __ONE_WORD_PROVEN__: JSON.stringify(proven) };
