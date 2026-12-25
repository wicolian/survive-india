import learners from "virtual:site-learners";
import { code } from "./common";
import { check, type Answer } from "./ear";
import { line, mark } from "./line";

code();

const $ = <T extends Element>(s: string) => document.querySelector<T>(s)!;
const intro = $<HTMLElement>(".hero-intro");
const panel = $<HTMLElement>(".hear");
const start = $<HTMLButtonElement>("[data-hear]");
const picture = $<HTMLImageElement>(".hero-street .heard");
const phone = matchMedia("(max-width: 63.99rem)");

let turn = 0;
let audio: HTMLAudioElement | null = null;

start.hidden = false;
start.onclick = () => hear(0);

/** The clip plays, each word lights up, then the page shows what each listener made of it. */
async function hear(n: number, again = false) {
  const mine = ++turn;
  const learner = learners[n]!;
  audio?.pause();
  audio = new Audio(learner.audio);
  picture.removeAttribute("data-on");

  intro.hidden = true;
  panel.hidden = false;
  const ask = tag("p", "hear-ask", "Listen to the learner");
  const words = line(learner.report);
  panel.replaceChildren(ask, words);
  if (!again) picture.src = learner.picture ? `/site/${learner.picture}${phone.matches ? "-phone" : ""}.webp` : "";

  const live = check(learner).catch(() => null);
  const played = await play(audio, (t) => mark(words, learner.report, t));
  if (mine !== turn) return;
  // The clip is over. The fresh answer is nearly always here by now. If not, the kept one is as good.
  const answer: Answer = (await Promise.race([live, new Promise<null>((r) => setTimeout(r, 500))])) ?? { report: learner.report, live: false };
  if (mine !== turn) return;
  result(n, answer, played);
}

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

function result(n: number, { report, live }: Answer, played: boolean) {
  const slip = report.words.find((w) => w.verdict === "slip");
  const learner = learners[n]!;
  if (slip && learner.picture && slip.slip?.heardMeaning === learner.report.words.find((w) => w.verdict === "slip")?.slip?.heardMeaning) {
    picture.hidden = false;
    picture.decode().then(() => (picture.dataset.on = ""), () => {});
  }
  const wrote = report.heard.replace(/[.।?!]+$/, "");
  const forgave = slip && wrote.includes(slip.meant);
  const say = (roman: string, meaning?: string) => (meaning ? `${roman}, ${meaning}` : roman);

  const list = document.createElement("dl");
  if (slip) {
    list.append(
      pair("Speech-to-text wrote", forgave ? say(slip.meantRoman, slip.slip?.meantMeaning) : say(slip.heardRoman, slip.slip?.heardMeaning)),
      pair("The street heard", say(slip.heardRoman, slip.slip?.heardMeaning), "wrong"),
    );
  } else list.append(pair("The street heard", "Every word as it was meant"));
  list.dataset.late = "";

  const more = tag("div", "hear-more");
  const again = button("Hear it again", () => hear(n, true));
  more.append(again, button("Another learner", () => hear((n + 1) % learners.length)));
  const go = tag("div", "hero-go");
  const link = Object.assign(document.createElement("a"), { className: "btn main", href: "/play/", textContent: "Now you say it" });
  go.append(link);

  const ask = !slip ? "The street found no slip this time" : forgave ? "Only one of them noticed" : "This time both of them noticed";
  const from = live ? `Checked just now in ${(report.ms / 1000).toFixed(1)} seconds.` : "This answer was recorded on 25 December 2026.";
  panel.replaceChildren(
    tag("p", "hear-ask", ask),
    line(report, true),
    list,
    ...(slip?.slip?.tip ? [tag("p", "hear-tip", slip.slip.tip)] : []),
    go,
    more,
    tag("p", "small-print", `${played ? "" : "Your browser did not play the sound. "}The learner is a computer voice. ${from}`),
  );
}

function tag(name: string, className: string, text = "") {
  return Object.assign(document.createElement(name), { className, textContent: text });
}

function button(text: string, onclick: () => void) {
  return Object.assign(document.createElement("button"), { type: "button" as const, className: "link", textContent: text, onclick });
}

function pair(term: string, words: string, tone = "") {
  const div = document.createElement("div");
  const dd = Object.assign(document.createElement("dd"), { textContent: words });
  if (tone) dd.dataset.tone = tone;
  div.append(Object.assign(document.createElement("dt"), { textContent: term }), dd);
  return div;
}
