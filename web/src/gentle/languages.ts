import type { HeardLang } from "../contract";

/** The 12 languages that Sarvam hears and does not speak. Each name is in the script that Saaras writes for it. */
export const EAR_ONLY: Record<HeardLang, { own: string; rtl?: true }> = {
  "as-IN": { own: "অসমীয়া" },
  "brx-IN": { own: "बर'" },
  "doi-IN": { own: "डोगरी" },
  "ks-IN": { own: "کٲشُر", rtl: true },
  "kok-IN": { own: "कोंकणी" },
  "mai-IN": { own: "मैथिली" },
  "mni-IN": { own: "ꯃꯩꯇꯩꯂꯣꯟ" },
  "ne-IN": { own: "नेपाली" },
  "sa-IN": { own: "संस्कृतम्" },
  "sat-IN": { own: "ᱥᱟᱱᱛᱟᱲᱤ" },
  "sd-IN": { own: "सिन्धी" },
  "ur-IN": { own: "اردو", rtl: true },
};
export const EAR_ONLY_LANGS = Object.keys(EAR_ONLY) as HeardLang[];
export const isEarOnly = (l: string): l is HeardLang => l in EAR_ONLY;

/** For `lang` and `dir`, so that the browser picks the font and joins the letters. Sindhi here is in Devanagari. */
export const inScript = (l: HeardLang) => ({
  lang: l === "sd-IN" ? "sd-Deva" : l.split("-")[0]!,
  dir: EAR_ONLY[l].rtl ? ("rtl" as const) : ("ltr" as const),
});
