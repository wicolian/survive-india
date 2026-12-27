// The first visit: what do you speak, and which city? Then the first line is on that street, with its meaning in that language.
import type { Lang } from "../../contract";
import { asksFirst, keep } from "../../game/first";
import { UI_LANGS } from "../../i18n/own-names";
import words from "./first.json";
import { lines, PAGE, words as copy, type Line } from "./words";

const short = (l: string) => l.slice(0, 2);
let speaks: string | null = null;
try {
  speaks = JSON.parse(localStorage.getItem("street.ui") ?? "null");
} catch { /* The page stays in its own language. */ }

/** What the line means, in the language that the visitor speaks. Null when the page has it already, or when it is the line itself. */
export function meansFor(line: Line): { text: string; lang: string } | null {
  if (!speaks || PAGE === "hi" || line.lang === speaks) return null;
  const text = (words.means as Record<string, Record<string, string>>)[line.id]?.[short(speaks)];
  return text ? { text, lang: speaks === "od-IN" ? "or" : short(speaks) } : null;
}

export function askFirst(hero: HTMLElement, go: { show: () => void; done: (scene: string) => void }): void {
  if (!asksFirst()) return;
  const $ = <T extends HTMLElement>(what: string) => hero.querySelector<T>(what)!;
  const title = $("[data-first-title]"), picks = $("[data-picks]"), skip = $("[data-skip]");
  const pick = (big: string, small: string, lang: string, then: () => void) => {
    const button = document.createElement("button");
    button.type = "button";
    button.append(Object.assign(document.createElement("b"), { textContent: big, lang }));
    if (small && small !== big) button.append(Object.assign(document.createElement("span"), { textContent: small }));
    button.onclick = then;
    return button;
  };
  const cities = () => {
    const l = short(speaks ?? (PAGE === "hi" ? "hi" : "en")) as keyof typeof words.city;
    title.textContent = words.city[l];
    title.lang = l === "od" ? "or" : l;
    skip.textContent = words.skip[l];
    picks.replaceChildren(...Object.entries(words.cities).map(([city, name]) => {
      const { scene, lang } = lines.find((x) => x.scene.startsWith(`${city}-`))!;
      return pick(name[PAGE], copy.languages[lang], PAGE, () => end(scene));
    }));
    picks.dataset.of = "cities";
    title.focus({ preventScroll: true });
  };
  const end = (scene: string | null) => {
    keep("first", 1);
    if (scene) keep("scene", scene);
    // The whole page exists in Hindi.
    const line = lines.find((x) => x.scene === scene) ?? lines[0]!;
    if (speaks === "hi-IN" && PAGE !== "hi") return location.assign(`/hi/?line=${line.id}`);
    go.done(line.scene);
  };
  // A visitor of the Hindi page has answered the first question.
  if (PAGE === "hi") cities();
  else {
    picks.dataset.of = "languages";
    picks.replaceChildren(...(Object.entries(UI_LANGS) as [Lang, string][]).map(([l, own]) =>
      pick(own, l === "en-IN" ? "" : copy.languages[l as Line["lang"]], l === "od-IN" ? "or" : short(l), () => { speaks = l; keep("ui", l); cities(); })));
  }
  $("[data-tongue]").textContent = copy.local;
  skip.onclick = () => end(null);
  go.show();
}
