import learners from "virtual:site-learners";
import type { EarReport } from "../contract";
import { code } from "./common";
import { check, type Answer } from "./ear";
import { line, mark } from "./line";

code();

const slipBox = document.querySelector<HTMLElement>(".slip")!;
const start = document.querySelector<HTMLButtonElement>("[data-hear]")!;
const picture = document.querySelector<HTMLImageElement>(".hero-street .heard")!;
const phone = matchMedia("(max-width: 63.99rem)");

let turn = 0;
let shown = 0;
let audio: HTMLAudioElement | null = null;

start.hidden = false;
start.onclick = () => hear(shown);

/** The clip plays and each word lights up. Meanwhile the real ear checks the same clip. Then the three tiles say what came out. */
async function hear(n: number) {
  const mine = ++turn;
  const learner = learners[n]!;
  shown = n;
  audio?.pause();
  audio = new Audio(learner.audio);

  const words = line(learner.report);
  slipBox.replaceChildren(words, note("Listen for the wrong word."));

  const live = check(learner).catch(() => null);
  const played = await play(audio, (t) => mark(words, learner.report, t));
  if (mine !== turn) return;
  if (played) await Promise.race([live, wait(400)]);
  // The fresh answer, if it is here within three seconds. If not, the kept one, and the page says so.
  slipBox.lastElementChild!.textContent = "The strict ear listens to each word.";
  const fresh: Answer | null = await Promise.race([live, wait(3000)]);
  // The word in this clip is wrong for sure. When the ear misses it now, the page says so and shows the answer it gave before.
  const missed = fresh !== null && fresh.report.words[slipOf(learner.report)]?.verdict !== "slip";
  if (mine === turn) show(n, fresh && !missed ? fresh : { report: learner.report, live: false }, played, missed);
}

const wait = (ms: number) => new Promise<null>((r) => setTimeout(r, ms, null));

function play(sound: HTMLAudioElement, each: (t: number) => void): Promise<boolean> {
  return new Promise((done) => {
    let frame = 0;
    const stop = (ok: boolean) => {
      cancelAnimationFrame(frame);
      each(-1);
      done(ok);
    };
    const tick = () => {
      each(sound.currentTime);
      frame = requestAnimationFrame(tick);
    };
    sound.onended = () => stop(true);
    sound.onerror = () => stop(false);
    sound.onpause = () => !sound.ended && stop(false);
    sound.play().then(tick, () => stop(false));
  });
}

const slipOf = (r: EarReport) => r.words.findIndex((w) => w.verdict === "slip");

function show(n: number, { report, live }: Answer, played: boolean, missed: boolean) {
  const learner = learners[n]!;
  const kept = slipOf(learner.report);
  const w = report.words[kept]!;
  const known = learner.report.words[kept]!.slip;
  const meant = { own: w.meant, roman: w.meantRoman, means: w.slip?.meantMeaning ?? known?.meantMeaning };
  const heard = { own: w.heard, roman: w.heardRoman, means: w.slip?.heardMeaning };
  // What plain Saaras wrote for this word. An answer without it (a kept one) still has the whole line.
  const wrote = w.plain
    ? { own: w.plain, roman: w.plainRoman ?? "", means: w.plain === w.meant ? meant.means : w.plain === heard.own ? heard.means : undefined }
    : report.heard.includes(w.meant) ? meant : heard;

  // The thing in the picture is what the street heard. No picture of it: the driver just waits.
  const thing = heard.means === known?.heardMeaning ? learner.picture : null;
  picture.src = `/site/${thing ?? "street"}${phone.matches ? "-phone" : ""}.webp`;
  picture.decode().then(() => {
    picture.hidden = false;
    picture.dataset.on = "";
  }, () => {});

  const three = el("dl", "three");
  three.lang = "en";
  three.dataset.new = "";
  const last = tile("The street heard", heard, report.lang);
  last.dataset.heard = "";
  three.append(tile("You meant", meant, report.lang), tile("Saaras wrote", wrote, report.lang), last);

  const more = el("div", "slip-more");
  more.append(link("Hear it again", () => hear(n)), link("Another slip", () => hear((n + 1) % learners.length)));
  const from = live
    ? "Checked just now by the real ear."
    : `${missed ? "Just now the ear did not catch this slip. You see its answer from" : "The answer was recorded on"} 25 December 2026.`;
  slipBox.replaceChildren(
    line(report, true),
    three,
    ...(w.slip?.tip ? [el("p", "slip-tip", w.slip.tip)] : []),
    more,
    note(`${played ? "" : "Your browser did not play the sound. "}A sample in a computer voice. ${from}`),
  );
  start.hidden = true;
}

function el(name: string, className: string, text = "") {
  return Object.assign(document.createElement(name), { className, textContent: text });
}
const note = (text: string) => el("p", "small-print", text);
const link = (text: string, onclick: () => void) => Object.assign(document.createElement("button"), { type: "button" as const, className: "link", textContent: text, onclick });

function tile(title: string, word: { own: string; roman: string; means?: string }, lang: string) {
  const div = document.createElement("div");
  const dd = document.createElement("dd");
  const own = Object.assign(document.createElement("b"), { textContent: word.own, lang: lang.slice(0, 2) });
  dd.append(own, Object.assign(document.createElement("i"), { textContent: word.roman }));
  if (word.means) dd.append(Object.assign(document.createElement("span"), { textContent: word.means }));
  div.append(Object.assign(document.createElement("dt"), { textContent: title }), dd);
  return div;
}
