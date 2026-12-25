import { Fragment, createElement, type ReactNode } from "react";
import type { HeardLang, Lang } from "../contract";
import en from "./en.json";

export type Key = Exclude<keyof typeof en, "_note">;
type Strings = Partial<Record<Key, string>>;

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

const files = import.meta.glob<{ default: Strings }>(["./*.json", "!./en.json"]);
const fileOf = (l: Lang) => files[`./${l.slice(0, 2)}.json`];

/** Only the languages that have a file. */
export const uiLangs = (Object.keys(UI_LANGS) as Lang[]).filter((l) => l === "en-IN" || fileOf(l));

let strings: Strings = en;

export async function loadUi(lang: Lang): Promise<void> {
  strings = lang === "en-IN" ? en : ((await fileOf(lang)?.())?.default ?? en);
  document.documentElement.lang = lang === "od-IN" ? "or-IN" : lang;
}

/** The language of this phone, when we have it. */
export function guessUi(): Lang {
  for (const l of navigator.languages ?? []) {
    const two = l.slice(0, 2).toLowerCase();
    const hit = uiLangs.find((u) => u.startsWith(two === "or" ? "od" : two));
    if (hit) return hit;
  }
  return "en-IN";
}

type Values = Record<string, string | number>;

/** "recording-ஐ": the ending belongs to the word, so a line must not break after that hyphen. */
const raw = (key: Key): string => (strings[key] ?? en[key]).replace(/([A-Za-z}]-)(?=[^\x00-\x7F])/g, "$1\u2060");

export const t = (key: Key, values: Values = {}): string =>
  raw(key).replace(/\{(\w+)\}/g, (all, name: string) => String(values[name] ?? all));

/** The same, with elements in the holes: a word in its own script and its own colour. */
export function rich(key: Key, values: Record<string, ReactNode>): ReactNode {
  return raw(key)
    .split(/(\{\w+\})/)
    .map((part, i) => createElement(Fragment, { key: i }, /^\{\w+\}$/.test(part) ? values[part.slice(1, -1)] : part));
}

/** The right tag for text in a script, so that the browser picks the font and a screen reader picks the voice. */
export const htmlLang = (l: Lang | HeardLang) => (l === "od-IN" ? "or" : l.split("-")[0]!);

/** Chrome does not know the names of the languages in Odia: it gives them in English. */
const IN_ODIA: Record<Lang, string> = {
  "en-IN": "ଇଂରାଜୀ",
  "hi-IN": "ହିନ୍ଦୀ",
  "kn-IN": "କନ୍ନଡ଼",
  "ta-IN": "ତାମିଲ",
  "te-IN": "ତେଲୁଗୁ",
  "ml-IN": "ମାଲାୟାଲମ",
  "mr-IN": "ମରାଠୀ",
  "bn-IN": "ବଙ୍ଗଳା",
  "gu-IN": "ଗୁଜରାଟୀ",
  "pa-IN": "ପଞ୍ଜାବୀ",
  "od-IN": "ଓଡ଼ିଆ",
};

/** "Kannada" in the language of the reader. */
export const languageName = (lang: Lang | HeardLang, ui: Lang): string => {
  const known = lang as Lang;
  if (ui === "od-IN" && IN_ODIA[known]) return IN_ODIA[known];
  try {
    return new Intl.DisplayNames([htmlLang(ui)], { type: "language" }).of(htmlLang(lang)) ?? UI_LANGS[known];
  } catch {
    return UI_LANGS[known];
  }
};
