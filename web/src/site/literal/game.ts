// "Can you fool the transcript?" Two recordings of one line, one with a wrong word. Speech to text wrote the same text for both.
// Every answer here was given for these clips before, and is kept with them. The game sends no request.
import { say } from "./hero";
import pairs from "./game.json";
import { calm } from "./scene";
import { hush, openSound, play, warmUp } from "./voice";

type Pair = (typeof pairs)[number];
type Side = "right" | "slip";
const root = document.querySelector<HTMLElement>("[data-game]")!;
const $ = <T extends HTMLElement = HTMLElement>(what: string) => root.querySelector<T>(what)!;
const cards = [...root.querySelectorAll<HTMLElement>("[data-card]")];
const PLACE = ["first", "second"];

let n = 0, found = 0, sides: Side[] = [], pair: Pair = pairs[0]!;
const lang = () => pair.lang.slice(0, 2);
const url = (side: Side) => `/literal/${pair.id}-${side}.mp3`;
const own = (box: HTMLElement, text: string) => { box.lang = lang(); box.textContent = text; };

function deal() {
  hush();
  pair = pairs[n]!;
  sides = Math.random() < 0.5 ? ["right", "slip"] : ["slip", "right"];
  root.dataset.state = "ask";
  own($("[data-text]"), pair.clips.slip.whole.replace(/[.।]$/, ""));
  $("[data-meaning]").textContent = pair.en.join("");
  $("[data-round]").textContent = `Pair ${n + 1} of ${pairs.length}`;
  $("[data-verdict]").textContent = "";
  for (const c of cards) {
    delete c.dataset.side;
    delete c.dataset.picked;
    c.querySelector<HTMLElement>("[data-proof]")!.hidden = true;
    c.querySelector<HTMLButtonElement>("[data-pick]")!.hidden = false;
  }
}

async function sound(button: HTMLElement, side: Side, part?: { from: number; to: number; rate?: number }) {
  openSound();
  root.querySelector("[data-on]")?.removeAttribute("data-on");
  button.dataset.on = "";
  await play(url(side), part).catch(() => false);
  delete button.dataset.on;
}

function pick(i: number) {
  if (root.dataset.state === "done") return;
  const yes = sides[i] === "slip", wrong = sides.indexOf("slip"), unsure = pair.clips.slip.verdict === "unsure";
  if (yes) found++;
  root.dataset.state = "done";
  cards.forEach((c, k) => {
    const side = sides[k]!, clip = pair.clips[side], word = side === "right" ? pair.meant : pair.heard;
    c.dataset.side = side === "slip" && unsure ? "unsure" : side;
    if (k === i) c.dataset.picked = "";
    c.querySelector<HTMLButtonElement>("[data-pick]")!.hidden = true;
    const proof = c.querySelector<HTMLElement>("[data-proof]")!;
    own(proof.querySelector("[data-own]")!, word.own);
    proof.querySelector("[data-en]")!.textContent = word.en;
    own(proof.querySelector("[data-whole]")!, pair.meant.own);
    own(proof.querySelector("[data-short]")!, clip.short.join(", "));
    proof.querySelector("[data-says]")!.textContent = side === "right" ? "The right word." : unsure ? "Not sure. It asks for the line once more." : `It sounded like ${word.en}.`;
    proof.hidden = false;
  });
  const which = `the ${PLACE[wrong]} one`;
  $("[data-verdict]").textContent = unsure
    ? `${yes ? "Yes" : "No"}, ${which} says "${pair.heard.en}". Here the ear heard something odd too, but its listens did not agree. So it blames nobody.`
    : yes ? `Yes, ${which} says "${pair.heard.en}". You heard it. The transcript did not.` : `It was ${which}: it says "${pair.heard.en}". The transcript missed it too.`;
  const next = $("[data-more]");
  next.textContent = n + 1 < pairs.length ? "Next pair" : `You found ${found} of ${pairs.length}. Play again`;
  if (!calm) $("[data-verdict]").animate([{ transform: "translateY(0.5rem)", opacity: 0 }, {}], { duration: 260, easing: "cubic-bezier(0.22, 1, 0.36, 1)" });
}

cards.forEach((c, i) => {
  c.querySelector<HTMLButtonElement>("[data-hear]")!.onclick = (e) => void sound(e.currentTarget as HTMLElement, sides[i]!);
  c.querySelector<HTMLButtonElement>("[data-pick]")!.onclick = () => pick(i);
  c.querySelector<HTMLButtonElement>("[data-one-word]")!.onclick = (e) => {
    const [from, to] = pair.clips[sides[i]!].word as [number, number];
    void sound(e.currentTarget as HTMLElement, sides[i]!, { from: from - 0.03, to: to + 0.04, rate: 0.8 });
  };
});
$("[data-more]").onclick = () => { n = (n + 1) % pairs.length; if (!n) found = 0; deal(); };
$("[data-now]").onclick = () => { hush(); say(pair.line ?? "village"); };
// The letters and the voices of the game come when somebody moves to it, so that they do not hold the hero back.
const near = () => {
  if ("near" in root.dataset) return;
  root.dataset.near = "";
  for (const p of pairs) for (const s of ["right", "slip"]) void warmUp(`/literal/${p.id}-${s}.mp3`).catch(() => {});
};
addEventListener("scroll", near, { once: true, passive: true });
root.addEventListener("focusin", near, { once: true });
setTimeout(near, 12000);
deal();
