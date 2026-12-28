// Street Stories: one tap, and then the player only talks. The microphone, its end, the voices and the ear are those of the live game.
import type { EarReport, StreetOpen } from "../contract";
import { chime } from "../audio/chime";
import { LINE, WORD, type EndpointOptions } from "../audio/endpoint";
import { askMic, createRecorder, MicError, type Clip } from "../audio/recorder";
import { audioRole } from "../audio/session";
import { createSpeaker } from "../audio/speaker";
import { ask, EarError, openNow } from "../site/ear";
import { createFilm, dearData, dropFilms, fetchFilm, fetchFilms, isHere } from "./film";
import { better, finish, maybeOther, pronunciation, understood, type How } from "./lesson";
import { progress, save } from "./passport";
import { tour, type Said, type Shot, type Stop } from "./tour";

const songs = import.meta.glob<{ lines: { at: number[]; end: number; roman: string; meaning: Record<string, string> }[] }>("../../public/songs/*.json", { import: "default" });
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const stage = $("stage"), still = $<HTMLImageElement>("still"), back = $<HTMLImageElement>("back"), panel = $("panel"), sub = $("sub"), meter = $("meter"), skip = $("skip"), bar = $("bar");
/** The preview without a server has no ear, so it is played by tapping. */
const HAS_EAR = import.meta.env.VITE_RECORDED_ONLY !== "1";
const TRIES = 3;
/** The ear answers in one or two seconds. After this the line counts as lost. */
const EAR_MS = 15_000;
/** The line of the second offer comes after this, so the wait for a voice is longer there. */
const SHOW_MS = 4000;

const mic = createRecorder();
const speaker = createSpeaker();
const film = createFilm($<HTMLVideoElement>("film"), $<HTMLVideoElement>("loop"));
const stamps = progress(tour.map((s) => s.id));

let stop: Stop = tour[0]!;
/** Goes up when the player leaves what is on the screen. All that still runs then ends without a word. */
let flow = 0;
let tapping = !HAS_EAR;
let shut: StreetOpen | null = null;
/** Why a recording was cancelled: the player tapped a link, or left the page for a moment. */
let why: "tap" | "again" | "away" | null = null;
/** "Hear it again" while the line still plays: from its start. */
let replay = false;
/** Ends a wait for a tap. */
let answer: ((what: string) => void) | null = null;

class Gone extends Error {}
/** A second insult before a sorry. */
class Enough extends Error {}
const here = (id: number) => {
  if (id !== flow) throw new Gone();
};
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const rupees = (n: number) => `₹${n}`;
/** The price stands out in what he says. */
const priced = (en: string) => en.replace(/(\d+) rupees/, "<em>₹$1</em>");
const broke = (e: unknown) => e instanceof EarError && !!e.rest;

// ---- what is on the screen

const own = (text: string, cls = "own") => `<span class="${cls}" lang="${stop.tag}">${text}</span>`;
/** The sound that makes the difference is in another colour. */
function marked(roman: string, letters = stop.sound.letters): string {
  const at = roman.indexOf(letters);
  return at < 0 ? roman : `${roman.slice(0, at)}<em>${letters}</em>${roman.slice(at + letters.length)}`;
}
const lineOf = (s: Stop) => s.words.map((w, i) => (i === s.at ? `<b>${marked(w.roman)}</b>` : w.roman)).join(" ");

let shownAt = 0;
function show(view: string, html: string) {
  stage.dataset.view = view;
  panel.innerHTML = html;
  shownAt = performance.now();
}
interface Card { label: string; big: string; own?: string; mean?: string; tone?: "him" | "you" | "good"; picture?: string | null }
function card({ label, big, own: letters, mean, tone = "you", picture }: Card, links = "") {
  show("lesson", `<section class="card ${tone}${big.replace(/<[^>]+>/g, "").length > 26 ? " long" : ""}" aria-live="polite">
    ${picture ? `<img class="picture" alt="" src="/things/${picture}.webp">` : ""}
    <small>${label}</small><p class="big">${big}</p>${letters ? own(letters) : ""}${mean ? `<p class="mean">${mean}</p>` : ""}
    <div class="mic" data-mic="him"><span class="bars" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span><span id="mic"></span></div>
  </section><nav class="links">${links}</nav>`);
}
type Mic = "him" | "opening" | "listening" | "checking" | "good" | "wait";
function mike(state: Mic, text: string) {
  const row = panel.querySelector<HTMLElement>(".mic");
  if (!row) return;
  row.dataset.mic = state;
  $("mic").textContent = text;
}
function level(value: number) {
  panel.querySelector<HTMLElement>(".mic")?.style.setProperty("--level", value.toFixed(2));
}
const talks = () => mike("him", `${stop.driver} is talking`);
const link = (act: string, text: string) => `<button data-act="${act}">${text}</button>`;

let fareTimer = 0;
/** The meter runs from the old fare to the new one. */
function fare(to: number | null) {
  clearInterval(fareTimer);
  meter.hidden = to === null;
  const digits = meter.querySelector("b")!;
  if (to === null) return void (digits.textContent = "");
  meter.setAttribute("aria-label", `Fare ${to} rupees`);
  let now = Number(digits.dataset.now) || 0;
  digits.dataset.now = String(to);
  if (!now || calm) return void (digits.textContent = rupees(to));
  meter.classList.add("runs");
  fareTimer = window.setInterval(() => {
    now += Math.sign(to - now) * Math.min(10, Math.abs(to - now));
    digits.textContent = rupees(now);
    if (now === to) {
      clearInterval(fareTimer);
      meter.classList.remove("runs");
    }
  }, 60);
}
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
function step(n: number) {
  bar.setAttribute("aria-valuenow", String(n));
  bar.querySelectorAll("i").forEach((el, i) => (el.className = i < n ? "done" : i === n ? "now" : ""));
}

// ---- him

/** A film with the card over it. A tap on the picture skips it. */
async function scene(id: number, src: string | undefined, o: Parameters<typeof film.play>[1] = {}) {
  skip.hidden = false;
  const how = await film.play(src, o);
  skip.hidden = true;
  here(id);
  return how;
}
async function sound(id: number, src: string | undefined, rate = 1) {
  if (!src) return;
  await speaker.play(src, { rate });
  here(id);
}
/** He says a line of the lesson: his film, or his picture and time to read the words. */
async function he(id: number, what: "ask" | "less" | "deal" | "hint", label: string, onStart?: () => void) {
  const line = stop.says[what];
  card({ label, big: priced(line.en), own: line.own, tone: "him" });
  talks();
  const how = await scene(id, stop.files.clips[what], { onStart });
  if (how !== "failed") return;
  onStart?.();
  nudge();
  skip.hidden = false;
  await Promise.race([wait(900 + line.en.length * 45), tapOnPicture()]);
  skip.hidden = true;
  here(id);
}
let onSkip: (() => void) | null = null;
const tapOnPicture = () => new Promise<void>((yes) => (onSkip = yes));
function nudge(kind = "talks") {
  still.classList.remove("talks", "glad", "rages");
  void still.offsetWidth;
  still.classList.add(kind);
}
async function glad(id: number, text: string) {
  chime("good");
  navigator.vibrate?.([14, 60, 22]);
  mike("good", text);
  panel.querySelector(".card")?.classList.add("yes");
  nudge("glad");
  if ((await scene(id, stop.files.clips.nod, { patience: 600 })) === "failed") await wait(1100);
  here(id);
}

// ---- the turn of the player

interface Task {
  card(shown: boolean): Card;
  /** The line for the ear. */
  text: string;
  endpoint: EndpointOptions;
  /** How the line sounds. */
  sample: string | undefined;
  /** "now": the line is on the card and he says it first. "late": it comes after four seconds or a miss. "asked": only after a miss. */
  help: "now" | "late" | "asked";
  judge(report: EarReport): "yes" | "other" | "no";
  tip(report: EarReport): string;
  good: string;
  options: { said: Said; right: boolean; sound: string | undefined; no?: string }[];
  question: string;
  /** The line that calms an angry driver. He waits for it as long as it takes, and holds the price. */
  sorry?: true;
}

const LINKS = (shown: boolean) => link("again", shown ? "Hear it again" : "Show me") + link("tap", "I can't talk now");

async function record(id: number, task: Task): Promise<{ clip: Clip; report?: EarReport }> {
  /** What the player said up to a short pause goes to the ear at once. Mostly that was all of it. */
  let early: { report: Promise<EarReport>; off: AbortController } | null = null;
  let sent = 0;
  const send = (clip: Blob, off = new AbortController()) => {
    const timer = setTimeout(() => off.abort(new DOMException("late", "TimeoutError")), EAR_MS);
    off.signal.addEventListener("abort", () => clearTimeout(timer));
    return ask({ lang: stop.lang, text: task.text, lesson: true }, clip, off.signal).finally(() => clearTimeout(timer));
  };
  mike("opening", "Your turn");
  const clip = await mic.record({
    endpoint: task.endpoint,
    onLevel: (value) => id === flow && level(value),
    onOpen: () => id === flow && mike("listening", "Listening. Just talk"),
    onPause(said) {
      if (id !== flow || sent >= 2) return;
      sent++;
      const off = new AbortController();
      const mine = { off, report: said.then((c) => (c.spoke && !c.early ? send(c.wav, off) : Promise.reject(new Error("nothing")))) };
      early = mine;
      mine.report.then((r) => { if (early === mine && id === flow && (r.tone === "angry" || task.judge(r) === "yes")) mic.finish(); }, () => {});
    },
    onMore() {
      early?.off.abort();
      early = null;
    },
  });
  level(0);
  here(id);
  if (!clip.spoke || clip.early) return { clip };
  mike("checking", "Checking");
  const first = early as { report: Promise<EarReport> } | null;
  const report = await (first ? first.report.catch((e) => (broke(e) ? Promise.reject(e) : send(clip.wav))) : send(clip.wav));
  here(id);
  return { clip, report };
}

/** Waits until the player wants to go on. The microphone is off. */
async function pause(id: number, task: Task, text: string) {
  card({ ...task.card(true), label: `${stop.driver} waits for you` }, link("go", "I'm ready") + link("tap", "I can't talk now"));
  panel.querySelector(".links")!.classList.add("asks");
  mike("wait", text);
  const what = await new Promise<string>((yes) => (answer = yes));
  answer = null;
  here(id);
  if (what === "tap") tapping = true;
}

/** One line of the player, until it is said, tapped, or left for later. Nobody is ever stuck here. */
async function turn(id: number, task: Task): Promise<How> {
  let misses = 0, quiet = 0, lost = 0, shown = task.help === "now", sample = task.help === "now", note = "", slow = false;
  let peeked = false;
  while (!tapping) {
    card({ ...task.card(shown), ...(note ? { label: note } : {}) }, LINKS(shown));
    if (sample && task.sample) {
      mike("him", slow ? "Listen, a bit slower" : "Listen first");
      do {
        replay = false;
        await sound(id, task.sample, slow ? 0.8 : 1);
      } while (replay && !tapping);
      if (tapping) break;
    }
    sample = false;
    let late = 0;
    if (!shown && task.help === "late") late = window.setTimeout(() => {
      if (id !== flow || tapping) return;
      shown = true;
      const { big, own: letters } = task.card(true);
      const line = panel.querySelector(".big");
      if (line) line.innerHTML = big;
      panel.querySelector(".own")!.textContent = letters ?? "";
      panel.querySelector(".card")!.classList.add("comes");
    }, SHOW_MS);
    try {
      why = null;
      void film.idle(stop.files.clips.listen);
      const { clip, report } = await record(id, task);
      clearTimeout(late);
      if (!clip.spoke) {
        if (++quiet >= 2) {
          await pause(id, task, "The microphone is off");
          quiet = 0;
          sample = shown = true;
        } else {
          note = "Nothing heard. Say it out loud";
          sample = shown;
        }
        continue;
      }
      quiet = 0;
      if (clip.early || !report) {
        note = "A bit too early. Say it once more";
        continue;
      }
      if (report.tone === "angry") {
        if (task.sorry) throw new Enough();
        await temper(id, report.insult ?? "beep");
        if (tapping) break;
        // Back to the same step, and nothing is lost.
        note = "";
        sample = shown;
        continue;
      }
      const verdict = task.judge(report);
      if (verdict === "yes") {
        if (task.sorry) return "voice";
        await glad(id, task.good);
        return peeked ? "helped" : "voice";
      }
      misses++;
      if (task.sorry) {
        note = task.tip(report);
        sample = slow = true;
        if (misses % TRIES === 0) await pause(id, task, "The microphone is off");
        continue;
      }
      if (verdict === "other") {
        chime("slip");
        card({ label: `${stop.driver} heard`, big: `<b>${stop.heard.roman}</b>`, own: stop.heard.own, mean: stop.heard.en, tone: "him" });
        talks();
        await scene(id, stop.files.twist);
        note = `Tip: ${stop.sound.tip}`;
      } else if (misses < TRIES) {
        await he(id, "hint", "Not clear yet");
        note = report.tone === "rude" ? "Say it with respect" : task.tip(report);
      }
      if (misses >= TRIES) break;
      if (task.help === "asked") {
        // An unclear word alone can be a right one, so he asks once more. The second miss gives the word back, and then the step is one with help.
        if (misses < 2) continue;
        peeked = true;
      }
      shown = sample = slow = true;
    } catch (e) {
      if (id !== flow || e instanceof Gone) throw new Gone();
      if (e instanceof Enough) throw e;
      if (e instanceof DOMException && e.name === "AbortError" && why) {
        if (why === "again") {
          if (task.help === "asked") peeked = true;
          shown = sample = true;
        } else if (why === "away") {
          await pause(id, task, "Back again?");
          sample = shown;
        }
        continue;
      }
      if (e instanceof MicError) {
        tapping = true;
        said = "The microphone is off, so you play by tapping.";
      } else if (broke(e)) {
        tapping = true;
        said = "The live voice is used up for today, so you play by tapping.";
      } else if (++lost >= 2) {
        tapping = true;
        said = "The ear does not answer now, so you play by tapping.";
      } else note = "That got lost on the way. Say it once more";
    } finally {
      clearTimeout(late);
      level(0);
    }
  }
  if (tapping) return tapTurn(id, task);
  card({ ...task.card(true), label: "We come back to this one" });
  mike("him", "Listen once more");
  await sound(id, task.sample);
  await wait(500);
  here(id);
  return "helped";
}
/** One sentence about why the player taps now. It is said once. */
let said = "";

/** The same step without a voice: two cards, and a tap says the line. */
async function tapTurn(id: number, task: Task): Promise<How> {
  let note = "", missed = false;
  const options = [...task.options].sort(() => Math.random() - 0.5);
  for (;;) {
    show("lesson", `<section class="card you taps" aria-live="polite"><small>${note || said || "Tap what you would say"}</small><p class="big ask">${task.question}</p></section>
      <div class="options">${options.map((o, i) => `<button data-act="${i}"><b>${o.said.roman}</b>${own(o.said.own)}</button>`).join("")}</div>
      <nav class="links">${HAS_EAR && !shut ? link("voice", "Use my voice") : ""}</nav>`);
    said = "";
    const what = await new Promise<string>((yes) => (answer = yes));
    answer = null;
    here(id);
    if (what === "voice") {
      try {
        await askMic();
        here(id);
        audioRole("playback");
        tapping = false;
        return turn(id, task);
      } catch (e) {
        if (id !== flow || !(e instanceof MicError)) throw new Gone();
        note = "The microphone is off. Tap a card.";
        continue;
      }
    }
    const picked = options[Number(what)];
    if (!picked) continue;
    panel.querySelectorAll(".options button").forEach((b, i) => b.classList.add(i === Number(what) ? (picked.right ? "right" : "wrong") : "off"));
    await sound(id, picked.sound);
    if (picked.right) {
      chime("good");
      if (task.sorry) return "tap";
      nudge("glad");
      if ((await scene(id, stop.files.clips.nod, { patience: 600 })) === "failed") await wait(500);
      here(id);
      return missed ? "helped" : "tap";
    }
    missed = true;
    if (picked.no) note = picked.no;
    else {
      card({ label: "That one is", big: `<b>${stop.heard.roman}</b>`, own: stop.heard.own, mean: stop.heard.en, tone: "him" });
      talks();
      await scene(id, stop.files.twist);
      note = `Tip: ${stop.sound.tip}`;
    }
  }
}

// ---- respect

/** One film of an angry driver. Without the film he says it on the card. */
async function shot(id: number, label: string, line: Shot | null, words: Said) {
  const { en, own: letters } = line ?? words;
  card({ label, big: priced(en), own: letters, tone: "him" });
  panel.querySelector(".card")!.classList.add("rage");
  talks();
  nudge("rages");
  if ((await scene(id, line?.file, { patience: 2500 })) === "failed") await wait(900 + en.length * 45);
  here(id);
}
/** The word comes back first, then what he always says. The films of a few words come late: then the one with the beep plays. */
async function rage(id: number, key: string) {
  const { driver, rage: films, scold } = stop, label = `${driver} is angry`;
  chime("slip");
  navigator.vibrate?.([60, 40, 60]);
  const word = films?.openings[key], opening = word && isHere(word.file) ? word : films?.openings.beep;
  if (opening) await shot(id, label, opening, opening);
  await shot(id, label, films?.ending ?? null, scold);
}
/** An insult: ten rupees more, until the player says sorry. A second one ends the ride. */
async function temper(id: number, key: string) {
  const s = stop, before = Number(meter.querySelector("b")!.dataset.now) || null, more = (before ?? s.asked) + 10;
  if (before === null) fare(s.asked);
  fare(more);
  await rage(id, key);
  const task: Task = {
    card: () => ({ label: `Say sorry. It is ${rupees(more)} now`, big: s.sorry.roman, own: s.sorry.own, mean: s.sorry.en }),
    text: s.sorry.own, endpoint: LINE, sample: s.files.clips.sorry, help: "now", sorry: true,
    judge: (r) => (r.tone === "sorry" || understood(s.lang, s.sorry, r) ? "yes" : "no"),
    tip: () => `${s.driver} waits for a sorry. It stays ${rupees(more)}`,
    good: "", question: `${s.driver} waits for a sorry.`, options: [{ said: s.sorry, right: true, sound: s.files.clips.sorry }],
  };
  try {
    await turn(id, task);
  } catch (e) {
    if (e instanceof Enough) await rage(id, "beep");
    throw e;
  }
  fare(before);
  chime("good");
  card({ label: `${s.driver} is calm again`, big: s.calm ? priced(s.calm.en) : `${rupees(10)} comes off`, own: s.calm?.own, tone: "him" });
  mike("good", `${rupees(10)} off again`);
  nudge("glad");
  if ((await scene(id, s.calm?.file, { patience: 2000 })) === "failed") await wait(1600);
  here(id);
}
/** Out of the auto. The street starts again by itself. */
async function sent(id: number) {
  const s = stop, next = tour[(tour.indexOf(s) + 1) % tour.length]!;
  $("top").hidden = true;
  fare(null);
  show("sent", `<section class="bill"><h1>${s.driver} sent you away.</h1><p>Speak with respect, and try the street again. It starts by itself.</p>
    <button class="main" data-act="restart">Start again</button><button class="second" data-act="open${tour.indexOf(next)}">Next: ${next.city}, ${next.language}</button></section>`);
  await wait(9000);
  if (id === flow && !document.hidden) void lesson(!tapping);
}

// ---- the five steps

const dots = (n: number) => `<span class="gap">${"<i></i>".repeat(n)}</span>`;
function tasks(s: Stop): [word: Task, first: Task, second: Task, memory: Task] {
  const { files, meant, heard } = s;
  const words = [
    { said: meant, right: true, sound: files.good },
    { said: heard, right: false, sound: files.other },
  ];
  const alone = { ...s, words: [{ own: meant.own }], at: 0 };
  const tip = (report: EarReport, line: Parameters<typeof maybeOther>[0]) => (maybeOther(line, report) ? `That may have been ${heard.en}. ${upper(s.sound.tip)}` : `Once more. ${upper(s.sound.tip)}`);
  const offer = (i: 0 | 1): Task => {
    const line = s.offers[i], price = i ? s.deal : s.low, wrong = s.offers[i ? 0 : 1];
    return {
      card: (shown) => ({ label: i ? `Now offer ${rupees(price)}` : `Offer ${rupees(price)}`, big: shown ? line.roman : dots(line.own.split(" ").length), own: shown ? line.own : " ", mean: priced(line.en) }),
      text: line.own, endpoint: i ? { ...LINE, patienceMs: SHOW_MS + 7000, maxMs: 16_000 } : LINE,
      sample: files.clips[i ? "say2" : "say1"], help: i ? "late" : "now",
      judge: (r) => (understood(s.lang, line, r) ? "yes" : "no"),
      tip: () => `Say the number slowly: ${line.roman.split(" ").slice(0, line.number).join(" ")}`,
      good: `${s.driver} understood ${rupees(price)}`,
      question: i ? `${s.driver} wants ${rupees(s.less)}. Offer ${rupees(price)}.` : `${s.driver} wants ${rupees(s.asked)}. Offer ${rupees(price)}.`,
      options: [
        { said: line, right: true, sound: files.clips[i ? "say2" : "say1"] },
        { said: wrong, right: false, sound: files.clips[i ? "say1" : "say2"], no: i ? `That was ${rupees(s.low)}. That was not enough.` : `That was ${rupees(s.deal)}. Start lower.` },
      ],
    };
  };
  return [
    {
      card: () => ({ label: "Now you say it", big: lineOf(s), own: s.line.own, mean: s.line.en }),
      text: s.line.own, endpoint: LINE, sample: files.line, help: "now",
      judge: (r) => { const how = pronunciation(s, r); return how === "match" ? "yes" : how === "other" ? "other" : "no"; },
      tip: (r) => tip(r, s), good: `Yes, ${meant.roman}`, question: `Which one is “${meant.en}”?`, options: words,
    },
    offer(0),
    offer(1),
    {
      card: (shown) => ({ label: "From memory", big: shown ? `<b>${marked(meant.roman)}</b>` : `How do you say “${meant.en}”?`, own: shown ? meant.own : undefined, mean: shown ? meant.en : undefined, picture: s.picture }),
      text: meant.own, endpoint: { ...WORD, patienceMs: 7000, maxMs: 9000 }, sample: files.good, help: "asked",
      judge: (r) => (pronunciation(alone, r) === "match" ? "yes" : "no"),
      tip: (r) => tip(r, alone), good: `Yes, ${meant.roman}`, question: `One last time. Which one is “${meant.en}”?`, options: words,
    },
  ];
}
const upper = (t: string) => t[0]!.toUpperCase() + t.slice(1);

async function lesson(voice: boolean) {
  const id = ++flow;
  const s = stop, { files } = s;
  tapping = !voice;
  // All this is inside the tap: a phone gives the sound only here.
  speaker.unlock();
  film.unlock();
  chime("stop");
  fare(null);
  meter.querySelector("b")!.dataset.now = "";
  $("top").hidden = false;
  step(0);
  $("where").textContent = `${s.city}, ${s.language}: ${s.kind.toLowerCase()}`;
  history[history.state?.lesson === s.id ? "replaceState" : "pushState"]({ lesson: s.id }, "", `?scene=${s.scene}`);
  const alive = () => id === flow;
  const films = drawn().then(() => fetchFilms([files.twist, files.clips.listen, files.clips.nod, files.clips.ask, files.clips.hint, files.clips.less, files.clips.deal, s.rage?.openings.beep?.file, s.rage?.ending.file, s.calm?.file], alive));
  for (const src of [files.good, files.other, files.line, files.clips.say1, files.clips.say2, files.clips.sorry]) if (src) speaker.fetch?.(src);
  void songs[`../../public/songs/${s.scene}.json`]?.();
  try {
    if (voice) {
      card({ label: "First", big: "Let the page use your microphone", mean: `Then ${s.driver} can hear you.` });
      mike("wait", "Waiting for your OK");
      try {
        await askMic();
        mic.warm?.();
      } catch (e) {
        if (!(e instanceof MicError)) throw e;
        tapping = true;
        said = "The microphone is off, so you play by tapping.";
      }
      here(id);
      audioRole("playback");
    }
    void film.idle(files.clips.listen);

    // 1. Both words, and nobody has to speak.
    card({ label: "One word", big: `<b>${s.heard.roman}</b>`, own: s.heard.own, mean: s.heard.en, tone: "him" });
    talks();
    await Promise.all([sound(id, files.other), wait(1000)]);
    here(id);
    if ((await scene(id, files.twist)) === "failed") await wait(600);
    here(id);
    card({ label: "One small change", big: `<b>${marked(s.meant.roman)}</b>`, own: s.meant.own, mean: s.meant.en, tone: "him", picture: s.picture });
    talks();
    await Promise.all([sound(id, files.good), wait(1000)]);
    here(id);
    mike("him", upper(s.sound.tip));
    await wait(500);
    here(id);
    await sound(id, files.good, 0.8);
    await wait(700);
    here(id);

    const [word, first, second, memory] = tasks(s);
    const how: How[] = [];
    step(1);
    // From here on the player can insult him, and he throws the same word back. Where data is dear, the beep has to do.
    const insults = dearData() ? null : fetchFilms(Object.values(s.rage?.openings ?? {}).map((o) => o.file), alive);
    void Promise.all([films, insults]).then(() => fetchFilms([files.win], alive));
    how.push(await turn(id, word));
    step(2);
    await he(id, "ask", `${s.driver} wants`, () => fare(s.asked));
    how.push(await turn(id, first));
    await he(id, "less", `${s.driver} comes down`, () => fare(s.less));
    step(3);
    how.push(await turn(id, second));
    await he(id, "deal", "Deal", () => fare(s.deal));
    step(4);
    how.push(await turn(id, memory));
    step(5);
    await won(id, how);
  } catch (e) {
    if (e instanceof Enough) return sent(id);
    if (!(e instanceof Gone)) throw e;
  }
}

async function won(id: number, how: How[]) {
  const s = stop, before = stamps.get(s.id);
  const stamp = { ...finish(before, how[3] === "voice" || how[3] === "tap", how[0] === "voice"), steps: better(before?.steps, how) };
  save(stamps, s.id, stamp);
  show("win", `<p class="paid"><small>Deal</small>${rupees(s.deal)}</p>`);
  const song = await songs[`../../public/songs/${s.scene}.json`]?.().catch(() => null);
  here(id);
  await scene(id, s.files.win, {
    onTime(at) {
      const line = song?.lines.find((l) => at >= l.at[0]! - 0.12 && at <= l.end + 0.15);
      sub.hidden = !line;
      if (line && sub.dataset.now !== line.roman) {
        sub.dataset.now = line.roman;
        sub.innerHTML = `<b>${line.roman}</b><span>${line.meaning["en-IN"]}</span>`;
      }
    },
  });
  sub.hidden = true;
  end(how);
}

const DONE: Record<How, string> = { voice: "You said it", tap: "You tapped it", helped: "With help" };
function end(how: readonly How[]) {
  const s = stop, next = nextStop(), voice = how.filter((h) => h === "voice").length;
  $("top").hidden = true;
  const rows: [Said, How, number][] = [[s.line, how[0]!, 0], [s.offers[1], how[2]!, 1], [s.meant, how[3]!, 2]];
  show("end", `<section class="bill">
    <div class="stamp" aria-hidden="true"><b>${s.city}</b>${voice ? `<span>${voice} of 4</span><small>by voice</small>` : "<span>Done</span><small>by tapping</small>"}</div>
    <h1>You paid ${rupees(s.deal)}.</h1><p>${s.driver} asked for ${rupees(s.asked)}.</p>
    <ul>${rows.map(([line, h, i]) => `<li><button data-act="say${i}" aria-label="Hear ${line.roman}"><b>${line.roman}</b><span>${line.en}</span></button><small class="${h}">${DONE[h]}</small></li>`).join("")}</ul>
    ${next ? `<button class="main" data-act="next">Next: ${next.city === s.city ? next.place : next.city}, ${next.language}</button>` : `<button class="main" data-act="path">See all 12 streets</button>`}
    ${HAS_EAR ? `<a class="second" href="/play/?ride&amp;story=${s.scene}">Now without help</a>` : ""}
  </section>`);
  // Only the beginning of the next stop comes early: a phone pays for its data.
  if (!next) return;
  new Image().src = next.files.still;
  void fetchFilm(next.files.twist).catch(() => {});
}

// ---- the start and the path

function look(s: Stop) {
  // The small picture is there almost at once and holds the place of the big one.
  back.src = s.files.small;
  still.style.backgroundImage = `url(${s.files.small})`;
  still.src = s.files.still;
}
/** The picture of the driver comes before any film, so that a slow phone never looks at a dark screen. */
const drawn = () => still.decode().catch(() => {});
const nextStop = () => tour.find((s) => !stamps.has(s.id));
function open(s: Stop) {
  stop = s;
  look(s);
  still.alt = `${s.driver} in ${s.city}`;
  start();
}
function leave() {
  flow++;
  why = null;
  answer = null;
  mic.cancel();
  speaker.stop();
  film.stop();
  skip.hidden = sub.hidden = $("top").hidden = true;
  still.classList.remove("talks", "glad", "rages");
}
function start() {
  leave();
  const { files } = stop;
  dropFilms([files.twist, files.win, ...Object.values(files.clips), ...(stop.rage ? [stop.rage.ending, ...Object.values(stop.rage.openings)].map((f) => f.file) : [])]);
  void film.idle(files.clips.listen);
  const closed = shut && HAS_EAR ? "The live voice is used up for today. You play by tapping." : "";
  show("start", `<button class="map" data-act="path"><b>${stamps.size}</b> of ${tour.length} streets</button>
    <section class="hello"><small>${stop.city}, ${stop.language}</small>
    <h1>Bargain for ${stop.thing} in ${stop.language}</h1>
    <p>${closed || (HAS_EAR ? "One minute. You only talk." : "Play it by tapping.")}</p>
    <button class="main" data-act="start">Talk to ${stop.driver}</button>
    ${HAS_EAR && !shut ? `<nav class="links">${link("quiet", "I can't talk now")}<a href="/privacy/">Sarvam checks your voice</a></nav>` : ""}</section>`);
}
function path() {
  leave();
  const next = nextStop();
  const rows = tour.map((s, i) => {
    const stamp = stamps.get(s.id), voice = stamp?.steps?.filter((h) => h === "voice").length ?? 0;
    return `<li class="${stamp ? "done" : s === next ? "next" : ""}${i % 4 === 1 ? " west" : ""}" style="--x:${[0, 1, 0, -1][i % 4]}"><button data-act="open${i}">
      <span class="face"><img alt="" loading="lazy" src="${s.files.small}">${stamp ? `<i>${voice ? `${voice} of 4` : "Tapped"}</i>` : ""}</span>
      <span class="name"><b>${s.city}, ${s.language}</b><small>${s.kind}</small></span></button></li>`;
  }).join("");
  const y = (i: number) => 74 + i * 132, x = (i: number) => 50 + [0, 1, 0, -1][i % 4]! * 22;
  const road = tour.slice(1).reduce((d, _, i) => `${d} C ${x(i)} ${y(i) + 66}, ${x(i + 1)} ${y(i + 1) - 66}, ${x(i + 1)} ${y(i + 1)}`, `M ${x(0)} ${y(0)}`);
  show("path", `<header class="route"><div><h1>12 streets</h1><p>${stamps.size ? `${stamps.size} done. ${next ? `${next.city} is next.` : "You know them all."}` : "10 languages, one street at a time."}</p></div><button class="x" data-act="close" aria-label="Close"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></header>
    <ol class="road" style="height:${tour.length * 132 + 40}px"><svg viewBox="0 0 100 ${tour.length * 132 + 40}" preserveAspectRatio="none" aria-hidden="true"><path d="${road}"/><path class="line" d="${road}"/></svg>${rows}</ol>`);
  panel.scrollTop = 0;
  panel.querySelector<HTMLElement>(".next")?.scrollIntoView({ block: "center" });
}

// ---- taps

const acts: Record<string, () => void> = {
  start: () => void lesson(HAS_EAR && !shut),
  quiet: () => void lesson(false),
  restart: () => void lesson(!tapping),
  path: () => { if (stage.dataset.view !== "path") history.pushState({ path: true }, "", "?streets"); path(); },
  close: () => { history.pushState(null, "", `?scene=${stop.scene}`); start(); },
  next: () => { const next = nextStop() ?? tour[0]!; history.pushState(null, "", `?scene=${next.scene}`); open(next); },
  again() { why = "again"; replay = true; speaker.stop(); mic.cancel(); },
  tap() { if (answer) return answer("tap"); why = "tap"; tapping = true; speaker.stop(); mic.cancel(); },
  say0: () => void speaker.play(stop.files.line),
  say1: () => void (stop.files.clips.say2 && speaker.play(stop.files.clips.say2)),
  say2: () => void speaker.play(stop.files.good),
};
let tappedAt = -1000;
stage.addEventListener("click", (e) => {
  const target = (e.target as Element).closest<HTMLElement>("[data-act], a");
  // The second tap of two quick ones was meant for the screen before. A keyboard and a script have detail 0.
  // The first screen can come without a tap, so there only a tap just before counts: the very first tap is never lost.
  const since = performance.now() - (stage.dataset.view === "start" ? tappedAt : shownAt);
  tappedAt = performance.now();
  if (e.detail > 0 && since < 350) return e.preventDefault();
  const act = target?.dataset.act;
  if (!act) return;
  if (act.startsWith("open")) {
    const s = tour[Number(act.slice(4))]!;
    history.pushState(null, "", `?scene=${s.scene}`);
    return open(s);
  }
  if (acts[act]) return acts[act]();
  answer?.(act);
});
skip.onclick = () => {
  if (performance.now() - shownAt < 350) return;
  film.skip();
  onSkip?.();
};
$("close").onclick = () => acts.path!();
addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !$("top").hidden) acts.path!();
});
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) return;
  // A locked phone or another tab: let go of the microphone.
  why = "away";
  speaker.stop();
  mic.cancel();
});
/** The address says what is open. A lesson that was left starts again from its first screen. */
function route() {
  const q = new URLSearchParams(location.search);
  if (q.has("streets")) {
    stop = nextStop() ?? tour[0]!;
    look(stop);
    return path();
  }
  open(tour.find((s) => s.scene === q.get("scene")) ?? nextStop() ?? tour[0]!);
}
addEventListener("popstate", route);
route();
if (HAS_EAR) void openNow().then((o) => {
  if (o.open) return;
  shut = o;
  if (stage.dataset.view === "start") start();
});
void drawn().then(() => fetchFilm(stop.files.twist)).catch(() => {});
