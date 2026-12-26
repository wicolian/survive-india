// The first ten seconds: one line, one street. Say it, and the word that the street heard becomes real.
import type { EarReport, StreetOpen } from "../../contract";
import { ask, EarError, openNow } from "../ear";
import all from "./lines.json";
import { calm, makeScene, type Mood } from "./scene";
import { ADDRESS, roll, spoken, type Reel } from "./clip";
import { hush, openSound, play, warmUp } from "./voice";

type Line = (typeof all)[number];
const lines: readonly Line[] = all;
const LANGUAGE: Record<string, string> = { "kn-IN": "Kannada", "ta-IN": "Tamil", "ml-IN": "Malayalam", "pa-IN": "Punjabi", "hi-IN": "Hindi", "bn-IN": "Bengali", "mr-IN": "Marathi", "gu-IN": "Gujarati", "te-IN": "Telugu", "od-IN": "Odia" };
const tongue = (l: Line) => (l.lang === "od-IN" ? "or" : l.lang.slice(0, 2));

const hero = document.querySelector<HTMLElement>(".hero")!;
const $ = <T extends HTMLElement = HTMLElement>(what: string) => hero.querySelector<T>(what)!;
const words = $("[data-words]"), means = $("[data-means]"), note = $("[data-note]"), bubble = $("[data-bubble]"), said = $("[data-said]");
const mic = $<HTMLButtonElement>("[data-mic]"), sheet = $(".hero-sheet"), quiet = $<HTMLButtonElement>("[data-quiet]");
const scene = makeScene($(".hero-street"));
const START_NOTE = note.textContent!;

// Live voice can rest until midnight, or be used up for good. The recordings need no money, so the page goes on with them.
let rest: StreetOpen | null = null, restAt = 0;
function resting(r: StreetOpen) {
  rest = r;
  restAt = Date.now();
  hero.dataset.rest = "";
  document.querySelector("[data-now]")!.textContent = "See it on the street";
  if (hero.dataset.state === "idle") note.textContent = restLine();
}
function restLine() {
  if (rest!.reason === "used_up" || rest!.full === "ever") return "Live voice is used up. The recordings still play.";
  const back = rest!.retryAfter ? ` until ${new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit" }).format(new Date(Math.round((restAt + rest!.retryAfter * 1000) / 60_000) * 60_000)).replace(/\s/, "\u00a0")}` : "";
  return `Live voice is resting${back}. The recordings still play.`;
}
const startNote = () => (rest ? restLine() : START_NOTE);

let at = Math.max(0, lines.findIndex((l) => l.id === new URLSearchParams(location.search).get("line")));
let line = lines[at]!;
let turn = 0; // a newer tap ends everything that an older one started
let touched = false, muted = false;

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const clip = (l: Line, mood: Mood) => `/literal/${l.id}-${mood}.mp3`;
const el = (tag: string, text: string, lang?: string) => Object.assign(document.createElement(tag), { textContent: text, ...(lang ? { lang } : {}) });

// ---- what the sheet shows

function face(name: "say" | "out" | "clip") {
  hero.dataset.face = name;
  for (const f of hero.querySelectorAll<HTMLElement>("[data-face-of]")) f.inert = f.dataset.faceOf !== name;
}

/** The line in its own script, in Roman letters, and in English. It is always the line to say: with `heard`, what he heard
 *  stands under it, so nobody learns the wrong word from "Say this". */
function write(heard: { own: string; roman: string; en: string } | null = null) {
  words.lang = tongue(line);
  words.replaceChildren(...line.words.map((w, i) => {
    const li = document.createElement("li");
    if (i === line.at) li.dataset.key = "";
    li.append(el("b", w.own), el("i", w.roman, "en"));
    return li;
  }));
  said.replaceChildren(...meaning(heard?.en ?? null));
  if (!heard) return means.replaceChildren(...meaning(null));
  const now = el("strong", `${heard.roman}, ${heard.en}`);
  now.dataset.flip = line.gentle ? "ask" : "slip";
  means.replaceChildren(line.gentle ? "It sounded like " : `${line.driver} heard `, now);
}
function meaning(heard: string | null): (Node | string)[] {
  const [before, word, after] = line.en as [string, string, string];
  if (heard === null) return [before, word, after];
  const now = el("strong", heard);
  now.dataset.flip = line.gentle ? "ask" : "slip";
  return [before, el("s", word), " ", now, after];
}

// ---- the split: what speech to text wrote, next to what the street heard

type Word = { own: string; roman?: string; en: string };
/** The plain answer was asked for the same clip and is kept with it. It is one of the two words, or it is shown as it was written. */
function keptPlain(mood: Mood): Word {
  const text = line.clips[mood].plain;
  // Malayalam joins the word to the one before it: oru aaL is written oraaL.
  return text.includes(line.meant.own) || (line.lang === "ml-IN" && text.includes(line.meant.own.replace("ആ", "ാ"))) ? line.meant : text.includes(line.heard.own) ? line.heard : { own: text, en: "" };
}
const wrote = $("[data-wrote]"), heardTile = $("[data-heard]"), split = $("[data-split]");
function fill(box: HTMLElement, title: string, w: Word) {
  box.querySelector("span")!.textContent = title;
  const own = box.querySelector("b")!;
  own.textContent = w.own;
  own.lang = tongue(line);
  box.querySelector("i")!.textContent = w.en || w.roman || "";
}
function showWrote(w: Word) {
  fill(wrote, "Speech to text wrote", w);
  wrote.toggleAttribute("data-ok", w.own === line.meant.own);
  heardTile.hidden = true;
  split.hidden = false;
  delete split.dataset.slim;
}
/** Two words are enough once the thing is there. */
function slim() {
  split.dataset.slim = "";
  wrote.querySelector("span")!.textContent = "Speech to text";
  if (heardTile.dataset.tone !== "ask") heardTile.querySelector("span")!.textContent = "The street";
}
function showHeard(w: Word, mood: Mood) {
  fill(heardTile, mood === "slip" && line.gentle ? "It sounded like" : "The street heard", w);
  heardTile.dataset.tone = mood === "right" ? "ok" : line.gentle ? "ask" : "slip";
  heardTile.hidden = false;
}

const light = (list: HTMLElement, i: number) => { for (const [n, li] of [...list.children].entries()) (li as HTMLElement).toggleAttribute("data-now", n === i); };
/** The kept answer has the time of the one word. The words around it share the rest. */
function wordAt(mood: Mood, second: number): number {
  const c = line.clips[mood], [from, to] = c.word as [number, number], n = line.words.length;
  if (second < 0 || second > c.seconds) return -1;
  if (second < from) return Math.min(line.at - 1, Math.floor((second / from) * line.at));
  if (second <= to) return line.at;
  return Math.min(n - 1, line.at + 1 + Math.floor(((second - to) / (c.seconds - to)) * (n - 1 - line.at)));
}

function choose(n: number) {
  turn++;
  if (reel) { reel.drop(); reel = null; cover(); }
  hush();
  at = (n + lines.length) % lines.length;
  line = lines[at]!;
  hero.dataset.state = "idle";
  split.hidden = true;
  speak(null);
  scene.drop(null);
  scene.npc("idle");
  scene.city(line.scene, [line.wrong, line.right]);
  $("[data-driver]").textContent = line.driver;
  $("[data-language]").textContent = LANGUAGE[line.lang]!;
  $("[data-count]").textContent = `${at + 1} of ${lines.length}`;
  for (const b of hero.querySelectorAll("[data-ride-to]")) b.textContent = line.ride.to;
  note.textContent = startNote();
  write();
  face("say");
  if (n !== 0 || touched) for (const m of ["right", "slip"] as const) void warmUp(clip(line, m)).catch(() => {});
}

function speak(reply: { own: string; en: string } | null) {
  bubble.hidden = reply === null;
  if (reply) bubble.replaceChildren(...(reply.own ? [el("b", reply.own, tongue(line))] : []), el("span", reply.en));
}

// ---- what happens on the street

/** The word becomes a thing. `heard` is null when the line was right. */
async function happen(mine: number, heard: Line["heard"] | null, thing: string | null, aloud: boolean, plain: Word, ready: Promise<unknown> = Promise.resolve(), beat = 800) {
  const mood: Mood = heard ? "slip" : "right";
  hero.dataset.state = mood;
  // First the good news of the transcript. It must have time to be believed.
  showWrote(plain);
  await Promise.all([wait(calm ? 300 : beat), ready]);
  if (mine !== turn) return;
  showHeard(heard ?? line.meant, mood);
  write(heard);
  scene.drop(thing, mood);
  if (heard) scene.npc(line.gentle ? "confused" : "annoyed");
  else { scene.warm(); }
  await wait(calm ? 200 : 560);
  if (mine !== turn) return;
  slim();
  if (!heard) scene.win();
  await wait(calm ? 200 : beat);
  if (mine !== turn) return;
  // Right: he asks you in. A slip that he has no line for: he asks the word back.
  const known = !heard ? line.yes : heard === line.heard ? line.reply : null;
  const reply = known ?? { own: `${heard!.own}?`, en: `${heard!.en.charAt(0).toUpperCase()}${heard!.en.slice(1)}?` };
  speak(reply);
  scene.npc("talking");
  if (aloud && !muted && "audio" in reply && reply.audio) await play(reply.audio, { each: (_, l) => scene.mouth(l) });
  else {
    const until = performance.now() + Math.min(2600, 700 + reply.en.length * 34);
    while (mine === turn && performance.now() < until) { scene.mouth(Math.max(0, Math.sin(performance.now() / 62) * 0.55 + Math.sin(performance.now() / 107) * 0.4)); await wait(33); }
    scene.mouth(0);
  }
  if (mine === turn) scene.npc(!heard ? "happy" : line.gentle ? "confused" : "annoyed");
}

/** A recorded voice says the line, and the street runs from the answer that the ear gave for this same clip. No request is sent. */
async function recorded(mood: Mood, aloud: boolean, why = "", ready: Promise<unknown> = Promise.resolve()) {
  const mine = ++turn;
  hush();
  split.hidden = true;
  speak(null);
  scene.drop(null);
  write();
  face("say");
  hero.dataset.state = "playing";
  scene.npc("listening");
  note.textContent = why || (aloud ? "A computer voice says it." : "A recording, without sound.");
  const each = (t: number) => light(words, wordAt(mood, t));
  if (aloud && !(await play(clip(line, mood), { each }).catch(() => false)) && mine === turn) aloud = false;
  if (!aloud) for (const from = performance.now(); mine === turn;) { const t = (performance.now() - from) / 1000; each(t); if (t > line.clips[mood].seconds) break; await wait(33); }
  if (mine !== turn) return;
  light(words, -1);
  const shown = happen(mine, mood === "slip" ? line.heard : null, mood === "slip" ? line.wrong : line.right, aloud, keptPlain(mood), ready);
  if (touched) {
    shot = { mood, heard: mood === "slip" ? line.heard : null, thing: mood === "slip" ? line.wrong : line.right, plain: keptPlain(mood), own: null };
    await wait(calm ? 300 : 1900);
    // Somebody who just spoke must know that this was not their own voice.
    if (mine === turn) result(shot.heard, why ? why.replace("The recordings still play.", "This is a recording.") : "A computer voice, and the answer that the ear gave for it.");
  }
  await shown;
  if (mine !== turn || touched) return;
  note.textContent = rest ? restLine() : "That was a recording. Now you say it.";
  await wait(1600);
  if (mine === turn) write();
}

// ---- the answer

function result(heard: Line["heard"] | null, from: string) {
  $("[data-title]").textContent = heard ? "Tap to hear the two words" : "Tap to hear the word";
  const other = $<HTMLButtonElement>("[data-word=heard]");
  tile($<HTMLButtonElement>("[data-word=meant]"), line.meant);
  other.closest<HTMLElement>("div")!.hidden = !heard;
  if (heard) { tile(other, heard); other.dataset.tone = line.gentle ? "ask" : "slip"; }
  $("[data-cue]").textContent = heard ? line.tip : `${line.driver} understood you. Now the fare to ${line.ride.to}: newcomers are asked up to ₹${line.ride.newcomer}, and ₹${line.ride.fair} is fair.`;
  $("[data-from]").textContent = from;
  $("[data-one] span").textContent = `Say "${line.meant.roman}"`;
  face("out");
}
function tile(b: HTMLButtonElement, w: { own: string; roman: string; en: string }) {
  b.querySelector("b")!.textContent = w.own;
  b.querySelector("b")!.lang = tongue(line);
  b.querySelector("i")!.textContent = w.roman;
  b.querySelector("[data-en]")!.textContent = w.en;
}

/** Taps on one word: at its own speed first, then slowly. */
let slow = "";
async function oneWord(which: "meant" | "heard", button: HTMLElement) {
  openSound();
  const mood: Mood = which === "meant" ? "right" : "slip", [from, to] = line.clips[mood].word as [number, number], key = `${line.id}${which}`;
  const rate = slow === key ? 0.6 : 1;
  slow = slow === key ? "" : key;
  button.dataset.now = "";
  await play(clip(line, mood), { from: from - 0.03, to: to + 0.04, rate }).catch(() => false);
  delete button.dataset.now;
}

// ---- your own voice

const TROUBLE = {
  denied: "The mic is blocked. Tap one of the two buttons: a recording says it.",
  nomic: "No mic here. Tap one of the two buttons: a recording says it.",
  micbusy: "Another app has the mic. Tap one of the two buttons: a recording says it.",
  unsupported: "This browser gives no mic. Tap one of the two buttons: a recording says it.",
};
let stop: (() => void) | null = null;

async function listen(only: boolean) {
  if (stop) return stop();
  if (rest) return recorded("slip", true, restLine());
  const mine = ++turn;
  hush();
  openSound();
  const { createRecorder, MicError } = await import("../../audio/recorder");
  const recorder = createRecorder();
  face("say");
  write();
  speak(null);
  scene.drop(null);
  scene.sound(false);
  scene.npc("listening");
  split.hidden = true;
  hero.dataset.state = "opening";
  note.textContent = "Open the mic.";
  stop = () => recorder.finish();
  try {
    const got = await recorder.record({
      onOpen: () => { hero.dataset.state = "listening"; note.textContent = only ? `Now say "${line.meant.roman}".` : "Now say the line."; if (only) light(words, line.at); },
      onLevel: (l) => mic.style.setProperty("--level", l.toFixed(2)),
    });
    if (mine !== turn) return;
    light(words, -1);
    if (!got.spoke) { idle("I heard nothing. Come closer and say it once more."); return; }
    hero.dataset.state = "checking";
    note.textContent = "The street listens to each word.";
    const report = await ask({ lang: line.lang, text: only ? line.meant.own : line.words.map((w) => w.own).join(" ") }, got.wav, AbortSignal.timeout(9000));
    const own = only ? null : await openSound().decodeAudioData(await got.wav.arrayBuffer()).catch(() => null);
    if (mine === turn) await answer(mine, report, only, own);
  } catch (e) {
    if (mine !== turn) return;
    if (e instanceof MicError) idle(TROUBLE[e.problem]);
    else if (e instanceof DOMException && e.name === "AbortError") idle(startNote());
    // The voice money of today is used up, or the ear is away: the recording takes over by itself.
    else {
      if (!muted) scene.sound(true);
      if (e instanceof EarError && e.rest) resting(e.rest);
      void recorded("slip", true, rest ? restLine() : "The ear did not answer. This is a recording.");
    }
  } finally {
    stop = null;
    mic.style.removeProperty("--level");
  }
}
function idle(text: string) {
  hero.dataset.state = "idle";
  scene.npc("idle");
  note.textContent = text;
}

/** What this one answer used at Sarvam stands next to it. */
const checked = ({ sarvam }: EarReport) => `Your own voice, checked just now.${sarvam?.rupees ? ` About ₹${sarvam.rupees.toFixed(2)} at Sarvam.` : ""}`;

async function answer(mine: number, report: EarReport, only: boolean, own: AudioBuffer | null) {
  const w = report.words[only ? 0 : line.at], other = report.words.find((x) => x.verdict === "slip");
  const text = w?.plain ?? "";
  const plain: Word = text === line.meant.own ? line.meant : text === line.heard.own ? line.heard : { own: text || report.heard, roman: w?.plainRoman ?? "", en: "" };
  if (!muted) scene.sound(true);
  if (w?.verdict === "ok" && !other) {
    shot = { mood: "right", heard: null, thing: line.right, plain, own };
    const shown = happen(mine, null, line.right, true, plain);
    await wait(calm ? 300 : 1500);
    if (mine === turn) result(null, checked(report));
    return shown;
  }
  if (w?.verdict === "slip") {
    const known = w.heard === line.heard.own;
    const heard = known ? line.heard : { own: w.heard, roman: w.heardRoman, en: w.slip?.heardMeaning ?? "something else" };
    shot = { mood: "slip", heard, thing: known ? line.wrong : "?", plain, own };
    const shown = happen(mine, heard, known ? line.wrong : "?", true, plain);
    await wait(calm ? 300 : 1900);
    if (mine === turn) result(heard, checked(report));
    return shown;
  }
  scene.npc("confused");
  hero.dataset.state = "idle";
  note.textContent = other ? `"${other.meantRoman}" sounded like "${other.heardRoman}". Say the line once more.` : `I am not sure about "${line.meant.roman}". Say it once more, a little slower.`;
}

// ---- the clip to take away

interface Shot { mood: Mood; heard: Line["heard"] | null; thing: string | null; plain: Word; own: AudioBuffer | null }
let shot: Shot | null = null, reel: Reel | null = null, film: File | null = null;
const clipFace = $("[data-face-of=clip]"), shown = $("[data-film]"), done = $<HTMLDialogElement>(".film-done");

function clipStep(step: "ask" | "make") {
  clipFace.dataset.step = step;
  for (const f of clipFace.querySelectorAll<HTMLElement>("[data-step-of]")) f.hidden = f.dataset.stepOf !== step;
  face("clip");
}
/** The same scene once more, and this time it is recorded. `own`: the visitor said yes to the own voice. */
async function makeClip(own: boolean) {
  const s = shot!, voice = own ? s.own : null;
  const mine = ++turn;
  hush();
  clipStep("make");
  split.hidden = true;
  speak(null);
  scene.drop(null);
  write();
  hero.dataset.state = "playing";
  scene.npc("listening");
  scene.cover({ top: 0.2, bottom: 0.3 });
  await wait(calm ? 50 : 700);
  if (mine !== turn) return;
  // A word that only the visitor said has no recording. Then the line is shown without a voice.
  const spare = !s.heard || s.heard === line.heard ? clip(line, s.mood) : null;
  reel = roll(hero, scene, voice ? "My own voice" : spare ? "Computer voice" : "");
  const n = line.words.length;
  if (voice) { const part = spoken(voice); await play(voice, { ...part, each: (t) => light(words, t < 0 ? -1 : Math.min(n - 1, Math.floor(((t - part.from) / (part.to - part.from)) * n))) }).catch(() => false); }
  else if (spare) await play(spare, { each: (t) => light(words, wordAt(s.mood, t)) }).catch(() => false);
  else await wait(1800);
  light(words, -1);
  if (mine === turn) await happen(mine, s.heard, s.thing, true, s.plain, undefined, 500);
  if (mine !== turn) return;
  reel.close();
  await wait(900);
  if (mine !== turn) return;
  film = await reel.stop();
  reel = null;
  cover();
  if (mine !== turn) return;
  const url = URL.createObjectURL(film), video = film.type.startsWith("video");
  shown.replaceChildren(video ? moving(url) : Object.assign(new Image(), { src: url, alt: shareText() }));
  $("[data-clip-title]").textContent = video ? "Your clip is ready" : "Your picture is ready";
  $("[data-clip-cue]").textContent = `${video ? "Tap the clip for sound. " : ""}Made on this device, nothing is uploaded.`;
  const save = $<HTMLAnchorElement>("[data-save]");
  save.href = url;
  save.download = film.name;
  $("[data-share]").hidden = !navigator.canShare?.({ files: [film] });
  done.showModal();
}
/** It runs without sound. A tap starts it again with sound. */
function moving(src: string) {
  const v = Object.assign(document.createElement("video"), { src, muted: true, autoplay: !calm, loop: true, playsInline: true });
  v.onclick = () => { v.muted = !v.muted; v.currentTime = 0; void v.play(); };
  return v;
}
function shareText() {
  const s = shot!, wroteWord = s.plain.en || s.plain.own;
  return `Speech to text: ${wroteWord}. ${s.heard && line.gentle ? "It sounded like" : "The street"}: ${(s.heard ?? line.meant).en}.`;
}

// ---- hands

const touch = () => { touched = true; openSound(); if (!muted) scene.sound(true); quiet.hidden = false; };
for (const b of hero.querySelectorAll<HTMLButtonElement>("[data-play]")) b.onclick = () => { touch(); void recorded(b.dataset.play as Mood, true); };
mic.onclick = () => { touch(); void listen(false); };
$("[data-one]").onclick = () => { touch(); void listen(true); };
$("[data-again]").onclick = () => { touch(); choose(at); };
for (const b of hero.querySelectorAll<HTMLButtonElement>("[data-word]")) b.onclick = () => { touch(); void oneWord(b.dataset.word as "meant" | "heard", b); };
$("[data-back]").onclick = () => { touch(); choose(at - 1); };
$("[data-next]").onclick = () => { touch(); choose(at + 1); };
$("[data-clip]").onclick = () => { if (!shot) return; touch(); if (shot?.own) { turn++; clipStep("ask"); } else void makeClip(false); };
for (const b of hero.querySelectorAll<HTMLButtonElement>("[data-voice]")) b.onclick = () => { touch(); void makeClip(b.dataset.voice === "own"); };
$("[data-share]").onclick = () => { if (film) void navigator.share({ files: [film], text: `${shareText()} https://${ADDRESS}` }).catch(() => { /* the visitor closed the share sheet */ }); };
$("[data-clip-back]").onclick = () => done.close();
// Escape and the back gesture of Android close it too.
done.onclose = () => { shown.replaceChildren(); touch(); choose(at); };
quiet.onclick = () => { muted = !muted; quiet.setAttribute("aria-pressed", String(muted)); scene.sound(!muted); };
for (const a of hero.querySelectorAll<HTMLAnchorElement>("[data-ride]")) a.addEventListener("click", () => { try { localStorage.setItem("street.scene", JSON.stringify(line.scene)); } catch { /* the game starts in Bengaluru */ } });

let from: { x: number; y: number } | null = null;
sheet.addEventListener("pointerdown", (e) => { from = e.pointerType === "mouse" ? null : { x: e.clientX, y: e.clientY }; });
sheet.addEventListener("pointerup", (e) => {
  const dx = from ? e.clientX - from.x : 0, dy = from ? e.clientY - from.y : 0;
  from = null;
  if (Math.abs(dx) < 56 || Math.abs(dx) < Math.abs(dy) * 1.6) return;
  touch();
  choose(at + (dx < 0 ? 1 : -1));
});
sheet.addEventListener("pointercancel", () => { from = null; });

// ---- the start. First the page paints, then the street comes, and then the joke plays once by itself, without sound.
function cover() {
  const box = $(".hero-street").getBoundingClientRect(), card = sheet.getBoundingClientRect();
  if (!box.height) return;
  const short = innerHeight < 720; // a short phone shows less of the auto, and shows it near
  scene.cover(innerWidth < 1024 ? { bottom: Math.min(0.75, (box.bottom - card.top + (short ? 20 : 70)) / box.height), top: (short ? 48 : 78) / box.height } : { bottom: 0.12, right: (box.right - card.left) / box.width });
}
new ResizeObserver(cover).observe(sheet);
choose(at);
cover();
// Not after "load": pictures and letters far down the page would hold the joke back on a slow phone.
const poster = $<HTMLImageElement>(".hero-street picture img");
const seen = (poster.complete ? Promise.resolve() : new Promise<void>((r) => { poster.onload = poster.onerror = () => r(); })).then(() => new Promise<void>((r) => { requestAnimationFrame(() => setTimeout(r, 0)); setTimeout(r, 400); }));
void seen.then(async () => {
  const saves = (navigator as { connection?: { saveData?: boolean } }).connection?.saveData;
  const open = saves ? Promise.resolve(false) : new Promise<void>((r) => ("requestIdleCallback" in window ? requestIdleCallback(() => r(), { timeout: 500 }) : setTimeout(r, 100))).then(() => scene.open());
  void openNow().then((r) => { if (!r.open) resting(r); });
  // The line is read first. The 3D street has until its end, and a little more: then the drawn lizard comes.
  const ready = Promise.race([open, wait(4000)]);
  await wait(500);
  for (const m of ["right", "slip"] as const) void warmUp(clip(line, m)).catch(() => {});
  if (!touched && !document.hidden && scrollY < innerHeight / 2) void recorded("slip", false, "", ready);
});
/** From another part of the page: this line, on this street, ready for the mic. */
export function say(id: string) {
  touch();
  choose(Math.max(0, lines.findIndex((l) => l.id === id)));
  hero.scrollIntoView({ behavior: calm ? "auto" : "smooth" });
  if (rest) void recorded("slip", true, restLine()); else mic.focus({ preventScroll: true });
}
