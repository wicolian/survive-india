// One strict turn for a voice bot: the caller says a line, and the bot asks again only for the word that was wrong.
import { check } from "strict-ear";

/**
 * @param turn.meant the line that the caller must say
 * @param turn.lang  for example "kn-IN"
 * @param turn.ear   { apiKey } or { endpoint }
 * @param turn.hear  records the caller until they stop, and gives the audio
 * @param turn.say   gets a word of the report, and says "only this word again" to the caller
 * @param turn.tries how many times to ask for one word
 * @returns the report of the line, the words that are still wrong (open), and the words in doubt (unsure)
 */
export async function strictTurn({ meant, lang, ear, hear, say, tries = 2 }) {
  const report = await check({ meant, lang, audio: await hear(), ...ear });
  const open = [];
  // A word in doubt is not in this list: the ear is not sure, so the caller is right.
  for (const word of report.words.filter((w) => w.verdict === "slip" || w.verdict === "missing")) {
    let good = false;
    for (let i = 0; i < tries && !good; i++) {
      await say(word);
      const again = await check({ meant: word.meant, lang, audio: await hear(), ...ear });
      // "alone" again: the ear cannot tell a slip from a word said fast. The caller gets the benefit.
      good = again.words.every((w) => w.verdict === "ok" || w.verdict === "unsure" || w.proof === "alone");
    }
    if (!good) open.push(word);
  }
  // Not wrong, and not proved right. Say so to a person when the word matters.
  const unsure = report.words.filter((w) => w.verdict === "unsure");
  return { report, open, unsure };
}
