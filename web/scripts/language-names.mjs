// The names of the 22 languages (and English) in each language of the app, from CLDR, as Node carries it:
//   node scripts/language-names.mjs
// Browsers leave some out: Chrome has no Punjabi or Odia names at all, and no name for Bodo, Kashmiri and Santali.
import { writeFileSync } from "node:fs";

const SPOKEN = ["en", "hi", "kn", "ta", "te", "ml", "mr", "bn", "gu", "pa", "od"];
const HEARD = ["as", "brx", "doi", "ks", "kok", "mai", "mni", "ne", "sa", "sat", "sd", "ur"];
const tag = (l) => (l === "od" ? "or" : l);
const all = Object.fromEntries(
  SPOKEN.map((ui) => {
    const names = new Intl.DisplayNames([tag(ui)], { type: "language", fallback: "none" });
    return [ui, Object.fromEntries([...SPOKEN, ...HEARD].map((l) => {
      const name = names.of(tag(l));
      if (!name) throw new Error(`${ui} has no name for ${l}`);
      return [l, name];
    }))];
  }),
);
writeFileSync(new URL("../src/i18n/languages/names.json", import.meta.url), JSON.stringify(all, null, 1) + "\n");
