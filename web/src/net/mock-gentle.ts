/** The 12 ear-only languages for a screen without a server: the real phrases and the real numbers, and an answer that
 *  is made up. `?heard=same,else,none,added,latin,digits` or a Failure sets what comes back for each try. */
import type { HeardLang, HeardLanguage, HeardWord, Measured, PhraseHeard } from "../contract";
import report from "../../../lab/languages/report.json";

const files = import.meta.glob<{ default: Omit<HeardLanguage, "measured"> }>("../../../content/gentle/*.json");

const measured = (lang: string): Measured[] =>
  report.sets
    .flatMap((s) => {
      if (s.lang !== lang || typeof s.word_error !== "number") return [];
      return [{ wordError: s.word_error, clips: s.clips, words: s.reference_words ?? 0, set: s.title, url: s.url, licence: s.licence, speech: s.speech, madeBySarvam: "made_by_sarvam" in s && !!s.made_by_sarvam }];
    })
    .sort((a, b) => b.wordError - a.wordError);

let all: Promise<HeardLanguage[]> | undefined;
export const languages = () =>
  (all ??= Promise.all(Object.values(files).map((f) => f())).then((found) =>
    found
      .map(({ default: { lang, name, script, direction, font, phrases } }) => ({
        lang, name, script, direction, font, measured: measured(lang),
        phrases: phrases.map(({ id, text, roman, meaning }) => ({ id, text, meaning, ...(roman && { roman }) })),
      }))
      .sort((a, b) => a.name.localeCompare(b.name)),
  ));

const bare = (text: string) => text.split(/\s+/).map((w) => w.replace(/[?!.,।॥؟۔،꯫᱾]+$/u, "")).filter(Boolean);

export async function hear(lang: HeardLang, id: string, what: string): Promise<PhraseHeard> {
  const at = (await languages()).find((l) => l.lang === lang)!;
  const phrase = at.phrases.find((p) => p.id === id)!;
  const other = bare(at.phrases[(at.phrases.indexOf(phrase) + 3) % 10]!.text)[0]!;
  const said = bare(phrase.text);
  const words = said.map((meant, i): HeardWord => {
    if (i !== said.length - 1 || what === "same" || what === "added") return { meant, state: "same" };
    if (what === "none") return { meant, state: "else" };
    if (what === "latin") return { meant, state: "notCompared", heard: "toilet", why: "script" };
    if (what === "digits") return { meant, state: "notCompared", heard: "10", why: "digits" };
    return { meant, state: "else", heard: other };
  });
  const added = what === "added" ? [other] : [];
  const heard = [...words.flatMap((w) => (w.state === "same" ? w.meant : (w.heard ?? []))), ...added].join(" ");
  return { lang, phrase: id, meant: phrase.text, heard, words, added, measured: at.measured, ms: 640 };
}
