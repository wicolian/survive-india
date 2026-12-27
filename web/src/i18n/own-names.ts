import type { Lang } from "../contract";

/** Each language in its own script, for the picker. */
export const UI_LANGS: Record<Lang, string> = {
  "en-IN": "English",
  "hi-IN": "हिन्दी",
  "kn-IN": "ಕನ್ನಡ",
  "ta-IN": "தமிழ்",
  "te-IN": "తెలుగు",
  "ml-IN": "മലയാളം",
  "mr-IN": "मराठी",
  "bn-IN": "বাংলা",
  "gu-IN": "ગુજરાતી",
  "pa-IN": "ਪੰਜਾਬੀ",
  "od-IN": "ଓଡ଼ିଆ",
};

/** The language of this phone, when it is one of these. */
export function langOfPhone(known: readonly Lang[]): Lang {
  for (const l of navigator.languages ?? []) {
    const two = l.slice(0, 2).toLowerCase();
    const hit = known.find((u) => u.startsWith(two === "or" ? "od" : two));
    if (hit) return hit;
  }
  return "en-IN";
}
