import type { HeardLang, Lang } from "../contract";
import { languageName } from "../i18n";

/** The 12 languages that Sarvam hears and does not speak. Each name is in the script that Saaras writes for it. */
export const EAR_ONLY: Record<HeardLang, { own: string; name: string; od: string; rtl?: true }> = {
  "as-IN": { own: "অসমীয়া", name: "Assamese", od: "ଅସମୀୟା" },
  "brx-IN": { own: "बर'", name: "Bodo", od: "ବୋଡୋ" },
  "doi-IN": { own: "डोगरी", name: "Dogri", od: "ଡୋଗ୍ରୀ" },
  "ks-IN": { own: "کٲشُر", name: "Kashmiri", od: "କାଶ୍ମୀରୀ", rtl: true },
  "kok-IN": { own: "कोंकणी", name: "Konkani", od: "କୋଙ୍କଣୀ" },
  "mai-IN": { own: "मैथिली", name: "Maithili", od: "ମୈଥିଳୀ" },
  "mni-IN": { own: "ꯃꯩꯇꯩꯂꯣꯟ", name: "Manipuri", od: "ମଣିପୁରୀ" },
  "ne-IN": { own: "नेपाली", name: "Nepali", od: "ନେପାଳୀ" },
  "sa-IN": { own: "संस्कृतम्", name: "Sanskrit", od: "ସଂସ୍କୃତ" },
  "sat-IN": { own: "ᱥᱟᱱᱛᱟᱲᱤ", name: "Santali", od: "ସାନ୍ତାଳୀ" },
  "sd-IN": { own: "सिन्धी", name: "Sindhi", od: "ସିନ୍ଧୀ" },
  "ur-IN": { own: "اردو", name: "Urdu", od: "ଉର୍ଦ୍ଦୁ", rtl: true },
};
export const EAR_ONLY_LANGS = Object.keys(EAR_ONLY) as HeardLang[];
export const isEarOnly = (l: string): l is HeardLang => l in EAR_ONLY;

/** For `lang` and `dir`, so that the browser picks the font and joins the letters. Sindhi here is in Devanagari. */
export const inScript = (l: HeardLang) => ({
  lang: l === "sd-IN" ? "sd-Deva" : l.split("-")[0]!,
  dir: EAR_ONLY[l].rtl ? ("rtl" as const) : ("ltr" as const),
});

/** "Dogri" in the language of the reader. A browser that does not know the name gives back the code or English. */
export function earOnlyName(l: HeardLang, ui: Lang): string {
  if (ui === "od-IN") return EAR_ONLY[l].od;
  const name = languageName(l, ui);
  return name.toLowerCase().startsWith(l.split("-")[0]!) && name.length <= 3 ? EAR_ONLY[l].name : name;
}
