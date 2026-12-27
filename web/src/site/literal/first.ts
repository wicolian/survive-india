// Two small menus at the top: what the visitor speaks, and the city of the line. The first line never waits for them.
import type { Lang } from "../../contract";
import { keep } from "../../game/first";
import { langOfPhone, UI_LANGS } from "../../i18n/own-names";
import words from "./first.json";
import hindi from "./hi.json";
import { languageList } from "./language";
import { lines, PAGE, words as copy, type Line } from "./words";

const LANGS = Object.keys(UI_LANGS) as Lang[];
const tag = (l: Lang) => (l === "od-IN" ? "or" : l.slice(0, 2));

/** What the visitor picked, or else the language of the phone. The guess is not kept. */
function speaksNow(): Lang {
  try {
    const kept = JSON.parse(localStorage.getItem("street.ui") ?? "null");
    if (LANGS.includes(kept)) return kept;
  } catch { /* Nothing is kept here. */ }
  return langOfPhone(LANGS);
}
let speaks = speaksNow();

/** What the line means, in the language that the visitor speaks. Null when the page has it already, or when it is the line itself. */
export function meansFor(line: Line): { text: string; lang: string } | null {
  if (PAGE === "hi" || line.lang === speaks) return null;
  const text = speaks === "hi-IN"
    ? (hindi.lines as Record<string, { en: string[] }>)[line.id]?.en.join("")
    : (words.means as Record<string, Record<string, string>>)[line.id]?.[speaks.slice(0, 2)];
  return text ? { text, lang: tag(speaks) } : null;
}

const cityOf = (scene: string) => scene.split("-")[0] as keyof typeof words.cities;
/** One line for each city. */
const cities = (Object.keys(words.cities) as (keyof typeof words.cities)[]).map((city) => lines.find((l) => cityOf(l.scene) === city)!);

/** `now`: the line on the page. `changed`: write the line again. `go`: show this line on its street. */
export function topMenus(hero: HTMLElement, on: { now: () => Line; changed: () => void; go: (line: Line) => void }) {
  const speak = hero.querySelector<HTMLButtonElement>("[data-speaks]")!, city = hero.querySelector<HTMLButtonElement>("[data-city]")!;
  const show = () => {
    const l: Lang = PAGE === "hi" ? "hi-IN" : speaks, name = words.cities[cityOf(on.now().scene)][PAGE];
    speak.textContent = UI_LANGS[l];
    speak.lang = tag(l);
    speak.setAttribute("aria-label", `${copy.speaks} ${UI_LANGS[l]}`);
    city.textContent = name;
    city.setAttribute("aria-label", `${copy.whichCity} ${name}`);
  };
  languageList(speak, LANGS.map((l) => ({ name: UI_LANGS[l], lang: tag(l) })), () => LANGS.indexOf(PAGE === "hi" ? "hi-IN" : speaks), (i) => {
    speaks = LANGS[i]!;
    keep("ui", speaks);
    // The whole page exists in Hindi, at its own address.
    if ((speaks === "hi-IN") !== (PAGE === "hi")) return location.assign(`${speaks === "hi-IN" ? "/hi/" : "/"}?line=${on.now().id}`);
    show();
    on.changed();
  }, copy.speaks);
  languageList(city, cities.map((l) => ({ name: words.cities[cityOf(l.scene)][PAGE], small: copy.languages[l.lang] })), () => cities.findIndex((l) => cityOf(l.scene) === cityOf(on.now().scene)), (i) => {
    keep("scene", cities[i]!.scene);
    on.go(cities[i]!);
  }, copy.whichCity);
  return show;
}
