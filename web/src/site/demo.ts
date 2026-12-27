import { onePlayer } from "../one-player";

// The game runs in the phone only after a tap: it is heavy, and a tap lets it play sound.
const start = document.querySelector<HTMLButtonElement>("[data-watch]")!;
const phone = document.querySelector<HTMLElement>(".phone")!;
const words = document.querySelector<HTMLElement>(".demo-words")!;
const show = (it: HTMLElement) => it.scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
const ride = () => phone.querySelector("iframe");
const rideStarts = onePlayer(ride);
start.hidden = false;
// The game gets the size of a real phone, 390 points wide, and the frame is made smaller to fit.
new ResizeObserver(([size]) => phone.style.setProperty("--zoom", String(size!.contentRect.width / 390))).observe(phone);
start.onclick = () => {
  const frame = document.createElement("iframe");
  frame.src = "/play/?watch=1&go=1"; // go: the person has tapped once already
  frame.title = "One ride in Bengaluru that plays by itself";
  frame.allow = "autoplay";
  frame.tabIndex = 0;
  ride()?.remove();
  phone.append(frame);
  rideStarts();
  phone.dataset.on = "";
  start.textContent = "Start again";
  start.classList.remove("main");
  words.querySelector("[data-try]")!.classList.add("main");
  show(phone);
  frame.focus({ preventScroll: true });
};

// The short film: seven cuts of the same 30 seconds, so a change of language keeps the moment.
const film = document.querySelector<HTMLVideoElement>(".tongues video")!;
const tongues = [...document.querySelectorAll<HTMLAnchorElement>("[data-film]")];
const speak = (code: string) => {
  const link = tongues.find((a) => a.dataset.film === code) ?? tongues[0]!;
  tongues.forEach((a) => (a === link ? a.setAttribute("aria-current", "true") : a.removeAttribute("aria-current")));
  film.lang = link.lang;
  film.poster = `/site/film-${link.lang}.webp`;
  film.src = link.pathname;
};
const asked = new URLSearchParams(location.search).get("film");
speak([asked, ...navigator.languages].map((l) => l?.slice(0, 2).toLowerCase()).find((l) => tongues.some((a) => a.dataset.film === l && (l !== "en" || asked === "en"))) ?? "hi");
for (const link of tongues) {
  link.onclick = (event) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey) return; // a new tab gets the file
    event.preventDefault();
    const at = film.ended ? 0 : film.currentTime;
    speak(link.dataset.film!);
    film.currentTime = at; // before the file is there, this is where it will start
    show(film);
    void film.play().catch(() => {}); // the player's own button is still there
    history.replaceState(null, "", `?film=${link.dataset.film}#film`);
  };
}
