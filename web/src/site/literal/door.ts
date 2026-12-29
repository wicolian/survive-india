// The first screen: the filmed driver of the city, and one button into his street.
import { languageNow, onLanguage } from "./hero";
import { lines, words as copy } from "./words";

const door = document.querySelector<HTMLElement>(".door")!;
const still = door.querySelector("img")!, film = door.querySelector("video")!, go = door.querySelector<HTMLAnchorElement>("[data-door]")!;
const quiet = matchMedia("(prefers-reduced-motion: reduce)");
const small = (navigator as { connection?: { saveData?: boolean } }).connection?.saveData;
let shown = true;

function show() {
  // The first line of a language has the same name as its filmed street.
  const line = lines.find((l) => l.lang === languageNow())!, from = `/majestic/${line.id}`;
  door.querySelector("[data-door-title]")!.textContent = copy.doorTitle(copy.languages[line.lang]);
  go.textContent = copy.talkTo(line.driver);
  go.href = `/majestic/?scene=${line.scene}`;
  door.querySelector<HTMLAnchorElement>("[data-full]")!.href = `/play/?ride&story=${line.scene}`;
  still.alt = line.driver;
  if (!still.src.endsWith(`${from}/actor.webp`)) still.src = `${from}/actor.webp`;
  delete film.dataset.on;
  film.src = `${from}/listen.mp4`;
  move();
}
/** The film loads and moves only in view, and not for somebody who asked for less motion or less data. */
function move() {
  if (shown && !small && !quiet.matches && !document.hidden) film.play().catch(() => { /* The picture stays. */ });
  else film.pause();
}
film.addEventListener("playing", () => { film.dataset.on = ""; });
new IntersectionObserver(([e]) => { shown = e!.isIntersecting; move(); }).observe(film);
quiet.addEventListener("change", move);
document.addEventListener("visibilitychange", move);
onLanguage(show);
show();
