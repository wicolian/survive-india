// The first ten seconds: one line, one street. Say it, and the word that the street heard becomes real.
import type { EarReport, EarWord, StreetOpen } from "../../contract";
import { decide, inDoubt } from "../../ear/doubt";
import { evidence } from "../../ear/listens";
import { isThisLine } from "../../ear/other-line";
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
const usedUp = () => rest!.reason === "used_up" || rest!.full === "ever";
const backAt = () => (rest!.retryAfter ? new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit" }).format(new Date(Math.round((restAt + rest!.retryAfter * 1000) / 60_000) * 60_000)).replace(/\s/, "\u00a0") : "");
function restLine() {
  if (usedUp()) return "Live voice is used up. The recordings still play.";
  return `Live voice is resting${backAt() && ` until ${backAt()}`}. The recordings still play.`;
}
/** The same for somebody who spoke, or wanted to: whose limit it is, and when it ends. */
function restReason() {
  if (usedUp()) return "The money for live voice is used up.";
  const why = rest!.full === "you" ? "You used your live voice of today." : rest!.full === "street" ? "Today's money for live voice is used up." : "Live voice is closed now.";
  return backAt() ? `${why} It is back at ${backAt()}.` : why;
}
const startNote = () => (rest ? restLine() : START_NOTE);

let at = Math.max(0, lines.findIndex((l) => l.id === new URLSearchParams(location.search).get("line")));
let line = lines[at]!;
let turn = 0; // a newer tap ends everything that an older one started
let touched = false, muted = false;

/**
 * How sure we are of the word that did not land. "fact": the ear says it at once, or the word said once more said it again.
 * "alone": only the word cut out alone sounded like it. "sounded": the same question in a gentle language. The ride counts
 * only a fact, and it asks for the word once more for the other two (`counts` and `gentle` in crates/engine/src/game.rs).
 */
type Proof = "fact" | "alone" | "sounded";
const HEARD: Record<Proof, string> = { fact: "The street heard", alone: "Alone, the street heard", sounded: "It sounded like" };
let proof: Proof = "fact";
const tone = () => (proof === "fact" ? "slip" : "ask");
/** A recording never asks for the word once more: nobody spoke. */
const ofRecording = (l: Line): Proof => (l.gentle ? "sounded" : "fact");

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const clip = (l: Line, mood: Mood) => `/literal/${l.id}-${mood}.mp3`;
const el = (tag: string, text: string, lang?: string) => Object.assign(document.createElement(tag), { textContent: text, ...(lang ? { lang } : {}) });

// ---- what the sheet shows

function face(name: "say" | "out" | "miss" | "clip") {
  const held = document.activeElement?.closest<HTMLElement>("[data-face-of]");
  hero.dataset.face = name;
  for (const f of hero.querySelectorAll<HTMLElement>("[data-face-of]")) f.inert = f.dataset.faceOf !== name;
  // The button that had the focus is gone. The keyboard and the screen reader go on at the new title, or at the mic.
  if (held && held.dataset.faceOf !== name) (name === "say" ? mic : $(`[data-face-of=${name}] h2`)).focus({ preventScroll: true });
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
  now.dataset.flip = tone();
  means.replaceChildren(proof === "fact" ? `${line.driver} heard ` : `${HEARD[proof]} `, now);
}
function meaning(heard: string | null): (Node | string)[] {
  const [before, word, after] = line.en as [string, string, string];
  if (heard === null) return [before, word, after];
  const now = el("strong", heard);
  now.dataset.flip = tone();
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
  else if (proof === "alone") heardTile.querySelector("span")!.textContent = "Alone, heard";
}
function showHeard(w: Word, mood: Mood) {
  fill(heardTile, mood === "slip" ? HEARD[proof] : HEARD.fact, w);
  heardTile.dataset.tone = mood === "right" ? "ok" : tone();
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
  proof = ofRecording(line);
  asked = kept = null;
  hero.dataset.state = "idle";
  delete hero.dataset.told;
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
  const puzzled = proof === "fact" ? "annoyed" : "confused";
  if (heard) scene.npc(puzzled);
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
  if (mine === turn) scene.npc(!heard ? "happy" : puzzled);
}

/** A recorded voice says the line, and the street runs from the answer that the ear gave for this same clip. No request is sent. */
async function recorded(mood: Mood, aloud: boolean, why = "", ready: Promise<unknown> = Promise.resolve()) {
  const mine = ++turn;
  hush();
  proof = ofRecording(line);
  asked = null;
  split.hidden = true;
  speak(null);
  scene.drop(null);
  write();
  face("say");
  hero.dataset.state = "playing";
  delete hero.dataset.told;
  scene.npc("listening");
  note.textContent = why || (aloud ? "A computer voice says it." : "A recording, without sound.");
  const each = (t: number) => light(words, wordAt(mood, t));
  if (aloud && !(await play(clip(line, mood), { each }).catch(() => false)) && mine === turn) aloud = false;
  if (!aloud) for (const from = performance.now(); mine === turn;) { const t = (performance.now() - from) / 1000; each(t); if (t > line.clips[mood].seconds) break; await wait(33); }
  if (mine !== turn) return;
  light(words, -1);
  const shown = happen(mine, mood === "slip" ? line.heard : null, mood === "slip" ? line.wrong : line.right, aloud, keptPlain(mood), ready);
  if (touched) {
    shot = { mood, heard: mood === "slip" ? line.heard : null, thing: mood === "slip" ? line.wrong : line.right, plain: keptPlain(mood), proof, own: null };
    await wait(calm ? 300 : 1900);
    if (mine === turn) result(shot.heard, why ? why.replace("The recordings still play.", "This is a recording.") : "A computer voice, and the answer that the ear gave for it.");
  }
  await shown;
  if (mine !== turn || touched) return;
  note.textContent = rest ? restLine() : "That was a recording. Now you say it.";
  await wait(1600);
  if (mine === turn) write();
}

// ---- the answer

/** `asked`: the word is a question now, and the way on is to say it once more. */
function result(heard: Line["heard"] | null, from: string) {
  hero.toggleAttribute("data-asks", asked !== null);
  $("[data-one]").classList.toggle("main", asked !== null);
  $(".out-go [data-ride]").classList.toggle("main", asked === null);
  $("[data-title]").textContent = asked ? `Say ${line.meant.roman} once more` : heard ? "Tap to hear the two words" : "Tap to hear the word";
  const other = $<HTMLButtonElement>("[data-word=heard]");
  tile($<HTMLButtonElement>("[data-word=meant]"), line.meant);
  other.closest<HTMLElement>("div")!.hidden = !heard;
  if (heard) { tile(other, heard); other.dataset.tone = tone(); }
  $("[data-cue]").textContent = asked ? `${proof === "alone" ? "Alone, this" : "This"} sounded like ${heard!.roman}, ${heard!.en}. Say ${line.meant.roman} once more to be sure.` : heard ? line.tip : `${line.driver} understood you. Now the fare to ${line.ride.to}: newcomers are asked up to ₹${line.ride.newcomer}, and ₹${line.ride.fair} is fair.`;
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
/**
 * How long we wait for an answer. The server gives the first listen 6 s and the close listens of a line 4 s (crates/edge/src/desk.rs),
 * and a line of 4 s is 125 KB: 10 s more at 100 kbit/s, a very slow phone. Most answers take 1 to 5 s in all.
 */
const PATIENCE = 20_000, SLOW = 4000;
/** The recording waits here for a second try, on this device. The next line and the next recording put it away. */
let kept: { wav: Blob; only: boolean } | null = null;
/** What the ear heard for the word that is a question now. */
let asked: string | null = null;

async function listen(only: boolean) {
  if (stop) return stop();
  if (hero.dataset.state === "checking") return;
  if (rest) return missed("I cannot check your voice now.", restReason());
  const mine = ++turn, question = only ? asked : null;
  kept = null;
  hush();
  openSound();
  const { createRecorder, MicError } = await import("../../audio/recorder");
  const recorder = createRecorder();
  face("say");
  proof = ofRecording(line);
  write();
  speak(null);
  // The thing of a question stays until the word is said once more: it goes when the word is right.
  if (!question) scene.drop(null);
  scene.sound(false);
  scene.npc("listening");
  split.hidden = true;
  hero.dataset.state = "opening";
  delete hero.dataset.told;
  note.textContent = "Open the mic.";
  const mineToStop = (stop = () => recorder.finish());
  try {
    const got = await recorder.record({
      onOpen: () => { hero.dataset.state = "listening"; note.textContent = only ? `Now say "${line.meant.roman}".` : "Now say the line."; if (only) light(words, line.at); },
      onLevel: (l) => mic.style.setProperty("--level", l.toFixed(2)),
    });
    if (mine !== turn) return;
    light(words, -1);
    if (!got.spoke) return idle("I heard nothing. Come closer and say it once more.");
    kept = { wav: got.wav, only };
  } catch (e) {
    if (mine === turn) idle(e instanceof MicError ? TROUBLE[e.problem] : startNote(), e instanceof MicError);
    return;
  } finally {
    if (stop === mineToStop) stop = null;
    mic.style.removeProperty("--level");
  }
  await send(mine);
}

/** Asks the ear about the recording that is kept: once after it was made, and again for each "Try again". */
async function send(mine: number) {
  const { wav, only } = kept!;
  hero.dataset.state = "checking";
  note.textContent = "The street listens to each word.";
  const slow = setTimeout(() => { if (mine === turn) note.textContent = "Still listening. A slow network takes a little longer."; }, SLOW);
  try {
    const report = await ask({ lang: line.lang, text: only ? line.meant.own : line.words.map((w) => w.own).join(" ") }, wav, AbortSignal.timeout(PATIENCE));
    clearTimeout(slow); // the answer is here: it must not be written over while he speaks
    const own = only ? null : await openSound().decodeAudioData(await wav.arrayBuffer()).catch(() => null);
    if (mine === turn) await answer(mine, report, only, own);
  } catch (e) {
    if (mine !== turn) return;
    if (e instanceof EarError && e.rest) resting(e.rest);
    // The server got the recording and cannot use it: the same one again does not help.
    if (e instanceof EarError && (e.reason === "audio" || e.reason === "input")) return idle("I could not use that recording. Say it once more.");
    const why = rest ? restReason() : !navigator.onLine ? "There is no internet." : e instanceof DOMException && e.name === "TimeoutError" ? "The ear took too long." : e instanceof EarError && e.reason === "busy" ? "Too many people speak now. Wait a few seconds." : "The ear did not answer.";
    missed("I could not check your voice.", rest ? why : `${why} Your recording is still here, so you do not have to say it again.`);
  } finally {
    clearTimeout(slow);
  }
}
/** No answer about this voice. So nothing is said about it, and nothing lands on the street: the example comes only after a tap. */
function missed(title: string, why: string) {
  turn++;
  hush();
  split.hidden = true;
  speak(null);
  scene.drop(null);
  if (!muted) scene.sound(true);
  idle("", false);
  $("[data-missed]").textContent = title;
  $("[data-why]").textContent = why;
  $("[data-retry]").hidden = rest !== null;
  face("miss");
}
/** `told`: this is about the visitor's own try, so it stands larger than the small print. */
function idle(text: string, told = true) {
  hero.dataset.state = "idle";
  hero.toggleAttribute("data-told", told);
  scene.npc("idle");
  note.textContent = text;
}

/** What this one answer used at Sarvam stands next to it. */
const checked = ({ sarvam }: EarReport, twice = false) => `Your own voice, ${twice ? "heard twice" : "checked just now"}.${sarvam?.rupees ? ` About ₹${sarvam.rupees.toFixed(2)} at Sarvam.` : ""}`;

async function answer(mine: number, report: EarReport, only: boolean, own: AudioBuffer | null) {
  const question = only ? asked : null;
  asked = null;
  if (!muted) scene.sound(true);
  note.textContent = "Your own voice, checked just now.";
  if (!only && !isThisLine(report)) return again(report.heard ? `That was not this line. Say it in ${LANGUAGE[line.lang]}: the small letters show how.` : "I heard no words. Come closer and say it once more.");
  const w = report.words[only ? 0 : line.at]!, other = report.words.find((x) => x !== w && x.verdict === "slip");
  const text = w.plain ?? "";
  const plain: Word = text === line.meant.own ? line.meant : text === line.heard.own ? line.heard : { own: text || report.heard, roman: w.plainRoman ?? "", en: "" };
  if (w.verdict === "ok" && !other) {
    shot = { mood: "right", heard: null, thing: line.right, plain, proof, own };
    const shown = happen(mine, null, line.right, true, plain);
    await wait(calm ? 300 : 1500);
    if (mine === turn) result(null, checked(report));
    return shown;
  }
  // The second listen decides, as in the ride: a slip after all, or a word that nobody can tell. There is no third question.
  if (w.verdict === "slip" && (!only || decide(w).end === "slip")) {
    const known = w.heard === line.heard.own;
    const heard = known ? line.heard : { own: w.heard, roman: w.heardRoman, en: w.slip?.heardMeaning ?? "something else" };
    proof = !inDoubt(w) ? "fact" : report.state === "gentle" ? "sounded" : "alone";
    shot = { mood: "slip", heard, thing: known ? line.wrong : "?", plain, proof, own };
    const shown = happen(mine, heard, known ? line.wrong : "?", true, plain);
    await wait(calm ? 300 : 1900);
    if (mine === turn) {
      asked = proof === "fact" ? null : w.heard;
      result(heard, checked(report, question === w.heard));
    }
    return shown;
  }
  if (other) return again(inDoubt(other) ? `Alone, "${other.meantRoman}" sounded like "${other.heardRoman}". Say the line once more to be sure.` : `"${other.meantRoman}" sounded like "${other.heardRoman}". Say the line once more.`);
  const split = disagree(report, w);
  again(question ? `I cannot tell if that was "${line.meant.roman}". ${split || "It does not count as a slip."}` : split ? `Not sure. ${split} Say the line once more.` : `I am not sure about "${line.meant.roman}". Say it once more, a little slower.`);
}
/** Why the ear is not sure, when its listens to the word wrote both words. The numbers come from this one answer. */
function disagree(report: EarReport, w: EarWord): string {
  if (w.verdict !== "unsure" || w.heard === w.meant) return "";
  const said = evidence(report, w)?.shown.map((l) => l.says) ?? [];
  const meant = said.filter((s) => s === "meant").length, near = said.filter((s) => s === "near").length;
  return meant && near ? `${meant} of ${said.length} listens wrote ${w.meantRoman}, ${near} wrote ${w.heardRoman}.` : "";
}
/** Nothing is shown on the street, and the mic waits. */
function again(text: string) {
  scene.drop(null);
  idle(text);
  scene.npc("confused");
}

// ---- the clip to take away

interface Shot { mood: Mood; heard: Line["heard"] | null; thing: string | null; plain: Word; proof: Proof; own: AudioBuffer | null }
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
  proof = s.proof;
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
  return `Speech to text: ${wroteWord}. ${s.heard && s.proof !== "fact" ? HEARD[s.proof] : "The street"}: ${(s.heard ?? line.meant).en}.`;
}

// ---- hands

const touch = () => { touched = true; openSound(); if (!muted) scene.sound(true); quiet.hidden = false; };
for (const b of hero.querySelectorAll<HTMLButtonElement>("[data-play]")) b.onclick = () => { touch(); void recorded(b.dataset.play as Mood, true); };
mic.onclick = () => { touch(); void listen(false); };
$("[data-one]").onclick = () => { touch(); void listen(true); };
for (const b of hero.querySelectorAll<HTMLButtonElement>("[data-again]")) b.onclick = () => { touch(); choose(at); };
$("[data-retry]").onclick = () => { if (!kept) return; touch(); face("say"); scene.npc("listening"); void send(++turn); };
for (const b of hero.querySelectorAll<HTMLButtonElement>("[data-word]")) b.onclick = () => { touch(); void oneWord(b.dataset.word as "meant" | "heard", b); };
$("[data-back]").onclick = () => { touch(); choose(at - 1); };
$("[data-next]").onclick = () => { touch(); choose(at + 1); };
$("[data-clip]").onclick = () => { if (!shot) return; touch(); if (shot?.own) { turn++; clipStep("ask"); } else void makeClip(false); };
for (const b of hero.querySelectorAll<HTMLButtonElement>("[data-voice]")) b.onclick = () => { touch(); void makeClip(b.dataset.voice === "own"); };
$("[data-share]").onclick = () => { if (film) void navigator.share({ files: [film], text: `${shareText()} https://${ADDRESS}` }).catch(() => { /* the visitor closed the share sheet */ }); };
$("[data-clip-back]").onclick = () => done.close();
// Escape and the back gesture of Android close it too.
done.onclose = () => { shown.replaceChildren(); touch(); choose(at); mic.focus({ preventScroll: true }); };
quiet.onclick = () => { muted = !muted; quiet.setAttribute("aria-pressed", String(muted)); scene.sound(!muted); };
for (const a of hero.querySelectorAll<HTMLAnchorElement>("[data-ride]")) a.addEventListener("click", () => { try { localStorage.setItem("street.scene", JSON.stringify(line.scene)); localStorage.setItem("street.lesson", JSON.stringify({ scene: line.scene, word: line.meant.own, roman: line.meant.roman })); } catch { /* the game starts in Bengaluru */ } });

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
