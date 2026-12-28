// The first ten seconds: one line, one street. Say it, and the word that the street heard becomes real.
import type { EarReport, EarWord } from "../../contract";
import { decide, inDoubt } from "../../ear/doubt";
import { tongueOf } from "../../phone/tongues";
import { dareCount, evidence } from "../../ear/listens";
import { isThisLine } from "../../ear/other-line";
import { openWay } from "../../net/near";
import { ask, EarError, openNow } from "../ear";
import { calm, makeScene, type Mood } from "./scene";
import { meansFor, topMenus } from "./first";
import { keep, lastScene, micWorks } from "../../game/first";
import { take } from "./floor";
import { restLine, restReason, resting, setRest, whenResting } from "./rest";
import { ADDRESS, roll, spoken, type Reel } from "./clip";
import { hush, openSound, play, warmUp } from "./voice";
import { lines, PAGE, words as copy, type Line } from "./words";

const tongue = (l: Line) => (l.lang === "od-IN" ? "or" : l.lang.slice(0, 2));

const hero = document.querySelector<HTMLElement>(".hero")!;
const $ = <T extends HTMLElement = HTMLElement>(what: string) => hero.querySelector<T>(what)!;
const words = $("[data-words]"), means = $("[data-means]"), note = $("[data-note]"), bubble = $("[data-bubble]"), caption = $("[data-caption]"), stage = $("[data-contrast]");
const mic = $<HTMLButtonElement>("[data-mic]");
const scene = makeScene($(".hero-street"));
const doubt = $<HTMLDetailsElement>("[data-doubt]");
const micLabel = mic.getAttribute("aria-label")!;

const startNote = () => (resting() ? restLine() : copy.tapMic);

const linked = new URLSearchParams(location.search).get("line"), last = lastScene()?.split("-")[0];
// A link to one line wins. After that comes the city that the visitor picked before.
let at = Math.max(0, linked ? lines.findIndex((l) => l.id === linked) : lines.findIndex((l) => l.scene.split("-")[0] === last));
let line = lines[at]!;
let next = at; // where "Back to the line" goes after a result
let turn = 0; // a newer tap ends everything that an older one started

/**
 * How sure we are of the word that did not land. "fact": the ear says it at once, or the word said once more said it again.
 * "alone": only the word cut out alone sounded like it. "sounded": the same question in a gentle language. The ride counts
 * only a fact, and it asks for the word once more for the other two (`counts` and `gentle` in crates/engine/src/game.rs).
 */
type Proof = "fact" | "alone" | "sounded";
const HEARD: Record<Proof, string> = copy.heard;
let proof: Proof = "fact";
const tone = () => (proof === "fact" ? "slip" : "ask");
/** A recording never asks for the word once more: nobody spoke. */
const ofRecording = (l: Line): Proof => (l.gentle ? "sounded" : "fact");

/** After a right line the visitor can say the other word on purpose. The same mic and the same ear: the thing lands only when it is heard. */
let dare = false;

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const clip = (l: Line, mood: Mood) => `/literal/${l.id}-${mood}.mp3`;
const el = (tag: string, text: string, lang?: string) => Object.assign(document.createElement(tag), { textContent: text, ...(lang ? { lang } : {}) });

const showMenus = topMenus(hero, { now: () => line, changed: () => write(), go: (l) => { take(leave); choose(lines.indexOf(l)); } });

// ---- what the sheet shows

function face(name: "say" | "out" | "miss" | "clip") {
  const held = document.activeElement?.closest<HTMLElement>("[data-face-of]");
  hero.dataset.face = name;
  if (name !== "out") $<HTMLDetailsElement>("[data-face-of=out] details").open = false;
  // Every step comes through here first, so the numbers of the last try never stand next to a new one.
  doubt.hidden = true;
  doubt.open = false;
  chosen(null);
  for (const f of hero.querySelectorAll<HTMLElement>("[data-face-of]")) f.inert = f.dataset.faceOf !== name;
  // The button that had the focus is gone. The keyboard and the screen reader go on at the new title, or at the mic.
  if (held && held.dataset.faceOf !== name) {
    const target = name === "say" ? mic : name === "clip" ? $("[data-step-of]:not([hidden]) h2") : $(`[data-face-of=${name}] h2`);
    target.focus({ preventScroll: true });
  }
}

const pair = [...hero.querySelectorAll<HTMLButtonElement>(".pair [data-play]")];
/** The word whose thing stands on the street now. */
const chosen = (mood: Mood | null) => { for (const b of pair) b.toggleAttribute("data-now", b.dataset.play === mood); };

// Load only the call for a street Manju knows. No microphone or sound until pickup.
let pickUp: (() => void) | null = null;
let offerRide = false;
function offerCall() {
  const early = $("[data-early-call]");
  // Where Manju can call, the row has its place from the first paint. It shows when the call is ready, and nothing moves.
  early.hidden = !tongueOf(line.lang);
  early.toggleAttribute("data-wait", !pickUp);
  $("[data-call]").hidden = $("#call-terms").hidden = !offerRide || !pickUp;
}

function write() {
  const street = line;
  const phone = tongueOf(street.lang);
  pickUp = null;
  offerCall();
  if (phone) void import("./incoming").then((m) => m.prepare()).then((open) => {
    if (line !== street) return;
    pickUp = () => open(phone);
    offerCall();
  }).catch(() => { /* The mic and the ride still work without the call. */ });
  words.lang = tongue(line);
  words.replaceChildren(...line.words.map((w, i) => {
    const li = document.createElement("li");
    if (i === line.at) li.dataset.key = "";
    const said = dare && i === line.at ? line.heard : w;
    li.append(el("b", said.own), el("i", said.roman, "en"));
    // The letters of the hint are marked in the word that they belong to.
    if (i === line.at && !dare) {
      const { letters } = line.sound, from = w.roman.indexOf(letters);
      li.lastElementChild!.replaceChildren(w.roman.slice(0, from), el("u", letters), w.roman.slice(from + letters.length));
    }
    return li;
  }));
  $("[data-ask]").textContent = dare ? copy.dareAsk : line.ask;
  $("[data-hint]").replaceChildren(...(dare ? [copy.dareHow(line.dare, line.heard.roman)] : sound()));
  // The dare has its own words. The meaning keeps its room, so the mic stays where it was.
  hero.toggleAttribute("data-daring", dare);
  for (const [b, w] of [[pair[0]!, line.meant], [pair[1]!, line.heard]] as const) b.querySelector("span")!.replaceChildren(el("b", w.roman, "en"), `, ${w.en}`);
  $("[data-privacy]").hidden = micWorks.load(); // it is there before the first voice is sent
  const own = meansFor(line);
  means.textContent = own?.text ?? line.en.join("");
  $("[data-face-of=out] > [data-ride]").textContent = copy.rideDare(line.driver, line.ride.below);
  means.lang = own?.lang ?? "";
}

const sound = () => [el("u", line.sound.letters, "en"), `: ${line.sound.tip}`];

// Captions for the optional share clip. The page itself shows one result.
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
  fill(wrote, copy.wrote, w);
  wrote.toggleAttribute("data-ok", w.own === line.meant.own);
  heardTile.hidden = true;
  split.hidden = false;
}
/** Two words are enough once the thing is there. */
function slim() {
  wrote.querySelector("span")!.textContent = copy.machine;
  if (heardTile.dataset.tone !== "ask") heardTile.querySelector("span")!.textContent = copy.street;
  else if (proof === "alone") heardTile.querySelector("span")!.textContent = copy.aloneShort;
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
  dare = false;
  drop();
  stop = null;
  mic.style.removeProperty("--level");
  scene.mouth(0);
  if (reel) { reel.drop(); reel = null; }
  cover();
  hush();
  at = n;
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
  $("[data-tongue]").textContent = copy.languages[line.lang];
  showMenus();
  mic.setAttribute("aria-label", micLabel);
  note.textContent = startNote();
  write();
  face("say");
  ready();
  hero.dispatchEvent(new Event("street"));
}

function savesData() { return (navigator as { connection?: { saveData?: boolean } }).connection?.saveData; }
/** Both recordings are here before a tap, unless the visitor saves data. */
function ready() {
  if (savesData()) return;
  for (const mood of ["right", "slip"] as const) void warmUp(clip(line, mood)).catch(() => {});
}

/** The language at the top of the page. `then` runs each time the visitor may have changed it. */
export const languageNow = () => line.lang;
export const onLanguage = (then: () => void) => hero.addEventListener("street", then);

/** What the driver says, in the language of the page: a film subtitle on the picture. It stays until the next try. The bubble is for the clip. */
function speak(reply: { own: string; en: string } | null) {
  bubble.hidden = caption.hidden = reply === null;
  stage.hidden = true;
  if (reply) caption.textContent = tongue(line) === PAGE ? reply.own : reply.en;
  // A Hindi driver on the Hindi page: his own words need no second line.
  if (reply) bubble.replaceChildren(...(tongue(line) === PAGE ? [el("span", reply.own)] : [el("b", reply.own, tongue(line)), el("span", reply.en)]));
}

// ---- what happens on the street

/** The word becomes a thing. `heard` is null when the line was right. `after` gets his answer when it begins, and the promise of its end.
 *  `voice`: a recording that still speaks. He answers when it is over. */
async function happen(mine: number, shot: Pick<Shot, "mood" | "heard" | "thing" | "plain">, after?: (said: Promise<unknown>) => void, voice?: Promise<unknown>) {
  const { mood, heard, thing, plain } = shot;
  if (reel) {
    showWrote(plain);
    await wait(calm ? 300 : 500);
    if (mine !== turn) return;
    showHeard(heard ?? line.meant, mood);
  }
  scene.drop(thing, mood);
  const puzzled = proof === "fact" ? "annoyed" : "confused";
  if (heard) scene.npc(puzzled);
  else { scene.warm(); }
  await wait(calm ? 200 : 560);
  if (mine !== turn) return;
  if (reel) slim();
  if (!heard) scene.win();
  await Promise.all([wait(calm ? 200 : 500), voice]);
  if (mine !== turn) return;
  // Right: he asks you in. A slip that he has no line for: he asks the word back.
  const known = !heard ? line.yes : heard === line.heard ? line.reply : null;
  const reply = known ?? { own: `${heard!.own}?`, en: `${heard!.en.charAt(0).toUpperCase()}${heard!.en.slice(1)}?` };
  speak(reply);
  scene.npc("talking");
  const said = say();
  after?.(said);
  await said;
  if (mine === turn) scene.npc(!heard ? "happy" : puzzled);

  async function say() {
    if ("audio" in reply && reply.audio) return void await play(reply.audio, { each: (_, l) => scene.mouth(l) }).catch(() => false);
    const until = performance.now() + Math.min(2600, 700 + reply.en.length * 34);
    while (mine === turn && performance.now() < until) { scene.mouth(Math.max(0, Math.sin(performance.now() / 62) * 0.55 + Math.sin(performance.now() / 107) * 0.4)); await wait(33); }
    scene.mouth(0);
  }
}

/** Lines whose slip this visit has seen next to the right word. */
const contrasted = new Set<string>();
/** The turn in which the contrast runs. -1: none. */
let contrasting = -1;
/** His answer stands this long at least (without sound, time to read it) and at most before the two words come.
 *  A longer voice ends in peace, and then the recording speaks. */
const ANSWER = [1700, 2500] as const;

/** After the first right line, by itself: a recorded voice says the same line with the one sound wrong, and that lands too.
 *  Without sound the words and the picture still come, at the same time. It takes less than 5 seconds. */
async function contrast(mine: number, said: Promise<unknown>) {
  await Promise.race([Promise.all([said, wait(ANSWER[0])]), wait(ANSWER[1])]);
  if (mine !== turn) return;
  contrasting = mine;
  twoWords(false);
  await Promise.all([Promise.race([said, wait(700)]), wait(500)]);
  if (mine !== turn) return;
  const { seconds, word } = line.clips.slip;
  scene.npc("listening");
  const spoken = Promise.race([play(clip(line, "slip")).catch(() => false), wait(seconds * 1000 + 300)]);
  await wait(word[1]! * 1000);
  if (mine !== turn) return;
  landed();
  await spoken;
  if (mine !== turn) return;
  // His first word about it. The rest of the joke is for a slip of the player.
  const cry = line.reply && "cry" in line.reply ? line.reply : null;
  if (cry) {
    scene.npc("talking");
    await Promise.race([play(cry.audio!, { to: cry.cry, each: (_, l) => scene.mouth(l) }).catch(() => false), wait(cry.cry! * 1000 + 300)]);
    if (mine !== turn) return;
  }
  endContrast();
}
/** The two words on the street, or only the right one. The label says whose voice it is before it speaks. */
function twoWords(both: boolean) {
  const [one, other, label] = [...stage.children] as HTMLElement[];
  const say = (p: HTMLElement, w: { roman: string; en: string }) => p.replaceChildren(el("b", w.roman, "en"), `, ${w.en}`);
  speak(null);
  say(one!, line.meant);
  say(other!, line.heard);
  other!.classList.toggle("yet", !both);
  const [what, whose] = copy.sameLine(line.how);
  label!.replaceChildren(el("span", what!), " ", el("span", whose!));
  stage.hidden = false;
}
function landed() {
  scene.drop(line.wrong, "slip");
  twoWords(true);
  scene.npc(ofRecording(line) === "fact" ? "annoyed" : "confused");
}
/** It is over, or a tap ended it: no voice any more, and both words stay on the street. */
function endContrast() {
  if (contrasting !== turn) return;
  const early = !!stage.querySelector(".yet");
  contrasting = -1;
  turn++;
  hush();
  scene.mouth(0);
  if (early) landed();
  else scene.npc(ofRecording(line) === "fact" ? "annoyed" : "confused");
}
// Before the button does its own work.
hero.addEventListener("click", (e) => { if ((e.target as Element).closest("button, a, summary")) endContrast(); }, true);

/** One of the two words: a recorded voice says the line, and its thing lands as soon as the word is out. The street runs from the
 *  answer that the ear gave for this same clip, and no request is sent. The sheet stays: the mic and the other word are where they were. */
async function example(mood: Mood) {
  const mine = recording(mood);
  if (mood === "right" && dare) { dare = false; write(); }
  chosen(mood);
  note.textContent = copy.computerSays;
  const heard = mood === "slip" ? line.heard : null, thing = heard ? line.wrong : line.right;
  let tell = () => {};
  const out = new Promise<void>((r) => (tell = r));
  const said = play(clip(line, mood), { each: (t) => { if (mine !== turn) return; light(words, wordAt(mood, t)); if (t >= line.clips[mood].word[1]!) tell(); } }).catch(() => false);
  // Without sound, or with a stalled download, the thing still comes, and no label says that a voice speaks.
  const voice = Promise.race([said, wait(line.clips[mood].seconds * 1000 + 4000).then(() => false)]);
  let after = startNote();
  void voice.then((spoke) => { if (!spoke && mine === turn) note.textContent = after = copy.own.noSound; });
  await Promise.race([out, voice]);
  if (mine !== turn) return;
  await happen(mine, { mood, heard, thing, plain: keptPlain(mood) }, undefined, voice);
  if (mine !== turn) return;
  hero.dataset.state = "idle";
  note.textContent = after;
}
/** Everything before it ends, and the sheet shows the line while a recording plays. */
function recording(mood: Mood) {
  const mine = ++turn;
  hush();
  scene.mouth(0);
  proof = ofRecording(line);
  asked = null;
  speak(null);
  scene.drop(null);
  write();
  face("say");
  hero.dataset.state = "playing";
  delete hero.dataset.told;
  scene.npc("listening");
  return mine;
}
/** The dare did not land. The recorded slip comes by itself, and then its result. */
async function recordedSlip(afterDare: string) {
  const mood = "slip", mine = recording(mood);
  mic.focus({ preventScroll: true });
  note.textContent = `${afterDare} ${copy.recordedSlip}`;
  const playing = play(clip(line, mood), { each: (t) => light(words, wordAt(mood, t)) }).catch(() => false);
  // Even a stalled download must not hold the scene. Cancel late audio before the driver's reply.
  const played = await Promise.race([playing, wait(line.clips[mood].seconds * 1000 + 1200).then(() => false)]);
  if (mine !== turn) return;
  light(words, -1);
  if (!played) hush();
  result(mine, { mood, heard: line.heard, thing: line.wrong, plain: keptPlain(mood), proof, own: null }, undefined, afterDare);
}

function result(mine: number, answer: Shot, liveCheck?: string, afterDare?: string) {
  shot = answer;
  const { heard, plain } = answer;
  hero.dataset.state = answer.mood;
  // Only the word aligned to this clip counts. A whole transcript or a tentative hearing is not evidence.
  const keptWord = heard === line.heard && plain === line.meant && proof === "fact";
  const showEvidence = liveCheck && dare && keptWord;
  $("[data-title]").textContent = afterDare ?? (!heard ? copy.clear(line.driver, line.meant.en)
    : showEvidence ? copy.dareEvidence(line.meant.en, line.driver, heard.en)
    : dare && proof === "fact" ? copy.dared(copy.drove(line.driver), heard.en)
    : proof !== "fact" ? copy.tentative(heard.en)
    : copy.contrast(line.meant.en, line.driver, heard.en));
  const other = $<HTMLButtonElement>("[data-word=heard]");
  tile($<HTMLButtonElement>("[data-word=meant]"), line.meant);
  // A different slip has no matching audio. Never play the stock recording under its label.
  other.closest<HTMLElement>("div")!.hidden = heard !== line.heard;
  if (heard === line.heard) tile(other, heard);
  $("[data-sound]").hidden = !heard;
  // Keep the qualification and cost under More without repeating the headline.
  $("[data-cue]").replaceChildren(...sound());
  $("[data-stock]").hidden = !liveCheck; // the line above says it for a recording
  const reply = heard ? (heard === line.heard ? line.reply : null) : line.yes;
  const driver = reply && "audio" in reply && reply.audio ? ` ${copy.replyVoice}` : "";
  // The transcript is named only when it really did keep the intended word.
  const missed = !afterDare && !showEvidence && keptWord ? copy.transcript(line.meant.en) : "";
  $("[data-from]").textContent = afterDare ? copy.recordedSlip : "";
  $("[data-how]").textContent = [asked && copy.toBeSure(proof === "alone", heard!, line.meant), missed, liveCheck && liveCheck + driver].filter(Boolean).join(" ");
  // A completed live line can go straight to the fare or call. A pending word check still needs the mic.
  const on = dare || (!!liveCheck && !asked);
  // The next line of the same language stands under "More", when there is one.
  const sister = on ? lines.findIndex((l, i) => l.lang === line.lang && i !== at) : -1;
  next = sister < 0 ? at : sister;
  $("[data-face-of=out] [data-again]").textContent = sister < 0 ? copy.back : copy.another;
  $("[data-try]").textContent = asked ? copy.say(line.meant) : copy.tryAgain;
  const retry = $("[data-try]");
  retry.hidden = dare || !heard;
  retry.classList.toggle("main", !on);
  // The call opens the same language as the street, only where Manju speaks it.
  const ride = $("[data-face-of=out] > [data-ride]"), wrong = $("[data-dare]");
  ride.hidden = !on;
  wrong.hidden = dare || !!heard;
  offerRide = on;
  offerCall();
  $("[data-retry-dare]").hidden = !afterDare;
  // The example is ready before somebody asks for it.
  if (!heard) void warmUp(clip(line, "slip")).catch(() => {});
  face("out");
  // Who scrolled down to the button would miss the title, and with it whose voice this was.
  const street = $(".hero-street");
  if (street.getBoundingClientRect().top < 0) street.scrollIntoView({ block: "start", behavior: calm ? "auto" : "smooth" });
  const first = !!liveCheck && !heard && !contrasted.has(line.id);
  if (first) contrasted.add(line.id);
  void happen(mine, answer, first ? (said) => void contrast(mine, said) : undefined);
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
  ++turn; // A replay takes the place of any pending driver reply.
  scene.mouth(0);
  scene.npc("idle");
  openSound();
  const mood: Mood = which === "meant" ? "right" : "slip", [from, to] = line.clips[mood].word as [number, number], key = `${line.id}${which}`;
  const rate = slow === key ? 0.6 : 1;
  slow = slow === key ? "" : key;
  button.dataset.now = "";
  await play(clip(line, mood), { from: from - 0.03, to: to + 0.04, rate }).catch(() => false);
  delete button.dataset.now;
}

// ---- your own voice

let stop: (() => void) | null = null;
/** Closes the mic, and what it has goes away. */
let drop = () => {};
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
  if (hero.dataset.state === "opening") return choose(at);
  if (hero.dataset.state === "checking") return;
  if (resting()) return missed(copy.cannotNow, restReason());
  const mine = ++turn, question = only ? asked : null;
  face("say");
  hero.dataset.state = "opening";
  delete hero.dataset.told;
  note.textContent = copy.openMic;
  kept = null;
  hush();
  openSound();
  const audio = await import("../../audio/recorder").catch(() => null);
  if (mine !== turn) return;
  if (!audio) return idle(navigator.onLine ? copy.noAnswer : copy.offline);
  const { createRecorder, MicError } = audio;
  const recorder = createRecorder();
  proof = ofRecording(line);
  write();
  speak(null);
  // The thing of a question stays until the word is said once more: it goes when the word is right.
  if (!question) scene.drop(null);
  scene.sound(false);
  scene.npc("listening");
  split.hidden = true;
  const mineToStop = (stop = () => recorder.finish());
  drop = () => recorder.cancel();
  try {
    const got = await recorder.record({
      onOpen: () => {
        if (mine !== turn) return;
        mic.setAttribute("aria-label", copy.own.micStop);
        hero.dataset.state = "listening";
        note.textContent = only ? copy.sayWord(line.meant) : copy.sayLine;
        if (only) light(words, line.at);
      },
      onLevel: (l) => mic.style.setProperty("--level", l.toFixed(2)),
    });
    if (mine !== turn) return;
    light(words, -1);
    if (!got.spoke) return idle(copy.nothing);
    micWorks.save();
    kept = { wav: got.wav, only };
  } catch (e) {
    if (mine === turn) idle(e instanceof MicError ? copy[e.problem] : startNote(), e instanceof MicError);
    return;
  } finally {
    if (stop === mineToStop) {
      stop = null;
      mic.setAttribute("aria-label", micLabel);
      mic.style.removeProperty("--level");
    }
  }
  await send(mine);
}

/** Asks the ear about the recording that is kept: once after it was made, and again for each "Try again". */
async function send(mine: number) {
  const { wav, only } = kept!;
  hero.dataset.state = "checking";
  note.textContent = copy.listens;
  const slow = setTimeout(() => { if (mine === turn) note.textContent = copy.slow; }, SLOW);
  try {
    const report = await ask({ lang: line.lang, text: only ? line.meant.own : line.words.map((w) => w.own).join(" ") }, wav, AbortSignal.timeout(PATIENCE));
    clearTimeout(slow); // the answer is here: it must not be written over while he speaks
    const own = only ? null : await openSound().decodeAudioData(await wav.arrayBuffer()).catch(() => null);
    if (mine === turn) answer(mine, report, only, own);
  } catch (e) {
    if (mine !== turn) return;
    if (e instanceof EarError && e.rest) setRest(e.rest);
    // The server got the recording and cannot use it: the same one again does not help.
    if (e instanceof EarError && (e.reason === "audio" || e.reason === "input")) return idle(copy.badSound);
    const why = resting() ? restReason() : !navigator.onLine ? copy.offline : e instanceof DOMException && e.name === "TimeoutError" ? copy.tooLong : e instanceof EarError && e.reason === "busy" ? copy.busy : copy.noAnswer;
    missed(copy.couldNot, resting() ? why : copy.stillHere(why));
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
  idle("", false);
  $("[data-missed]").textContent = title;
  $("[data-why]").textContent = why;
  $("[data-retry]").hidden = resting();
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
const checked = ({ sarvam }: EarReport, twice = false) => copy.checked(twice, sarvam?.rupees ? sarvam.rupees.toFixed(2) : "");

function answer(mine: number, report: EarReport, only: boolean, own: AudioBuffer | null) {
  const question = only ? asked : null;
  asked = null;
  note.textContent = copy.checkedNow;
  if (!dare && !only && !isThisLine(report)) return again(report.heard ? copy.otherLine(copy.languages[line.lang]) : copy.noWords);
  const w = report.words[only ? 0 : line.at];
  if (!w) return dare ? void recordedSlip(copy.dareUnsure) : again(copy.noWords);
  const other = report.words.find((x) => x !== w && x.verdict === "slip");
  const text = w.plain ?? "";
  const plain: Word = text === line.meant.own ? line.meant : text === line.heard.own ? line.heard : { own: text || report.heard, roman: w.plainRoman ?? "", en: "" };
  if (dare && (w.verdict !== "slip" || inDoubt(w) || w.heard !== line.heard.own)) {
    const count = dareCount(report, w, line.heard.own);
    if (count) {
      proof = "sounded";
      const how = copy.dareListens(count.hits, count.all, line.heard.roman);
      return result(mine, { mood: "slip", heard: line.heard, thing: line.wrong, plain, proof, own }, `${how} ${checked(report)}`);
    }
    kept = null;
    return void recordedSlip(w.verdict === "ok" ? copy.held(line.driver, line.meant.en) : copy.dareUnsure);
  }
  if (w.verdict === "ok" && !other) {
    return result(mine, { mood: "right", heard: null, thing: line.right, plain, proof, own }, checked(report));
  }
  // The second listen decides, as in the ride: a slip after all, or a word that nobody can tell. There is no third question.
  if (w.verdict === "slip" && (!only || decide(w).end === "slip")) {
    const known = w.heard === line.heard.own;
    const heard = known ? line.heard : { own: w.heard, roman: w.heardRoman, en: w.slip?.heardMeaning ?? copy.somethingElse };
    proof = !inDoubt(w) ? "fact" : report.state === "gentle" ? "sounded" : "alone";
    asked = dare || proof === "fact" ? null : w.heard;
    return result(mine, { mood: "slip", heard, thing: known ? line.wrong : "?", plain, proof, own }, checked(report, question === w.heard));
  }
  if (other) return again(inDoubt(other) ? copy.otherWordAsk(other.meantRoman, other.heardRoman) : copy.otherWord(other.meantRoman, other.heardRoman));
  const split = disagree(report, w);
  again(question ? copy.cannotTell(line.meant) : split ? copy.split(w.meantRoman, w.heardRoman) : copy.notSureOf(line.meant), split);
}
/** Why the ear is not sure, when its listens to the word wrote both words. The numbers come from this one answer. */
function disagree(report: EarReport, w: EarWord): string {
  if (w.verdict !== "unsure" || w.heard === w.meant) return "";
  const said = evidence(report, w)?.shown.map((l) => l.says) ?? [];
  const meant = said.filter((s) => s === "meant").length, near = said.filter((s) => s === "near").length;
  return meant && near ? copy.disagree(meant, said.length, near, w.meantRoman, w.heardRoman) : "";
}
/** Nothing is shown on the street, and the mic waits. `why`: the numbers, for who asks. */
function again(text: string, why = "") {
  scene.drop(null);
  idle(text);
  doubt.querySelector("p")!.textContent = why;
  doubt.hidden = !why;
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
  const spare = !s.heard || s.heard === line.heard ? clip(line, s.mood) : null;
  const source = voice ? copy.ownVoice + ". " + copy.replyVoice : spare ? copy.computerSays : "";
  $("[data-clip-source]").textContent = source;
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
  reel = roll(hero, scene, voice ? copy.ownVoice : spare ? copy.computerVoice : "");
  const n = line.words.length;
  if (voice) { const part = spoken(voice); await play(voice, { ...part, each: (t) => light(words, t < 0 ? -1 : Math.min(n - 1, Math.floor(((t - part.from) / (part.to - part.from)) * n))) }).catch(() => false); }
  else if (spare) await play(spare, { each: (t) => light(words, wordAt(s.mood, t)) }).catch(() => false);
  else await wait(1800);
  light(words, -1);
  if (mine === turn) await happen(mine, s);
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
  $("[data-clip-title]").textContent = video ? copy.clipReady : copy.pictureReady;
  $("[data-clip-cue]").textContent = [video && source, copy.clipCue(video)].filter(Boolean).join(" ");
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
  return copy.shareText(wroteWord, s.heard && s.proof !== "fact" ? HEARD[s.proof] : copy.street, (s.heard ?? line.meant).en);
}

// ---- hands

/** Another part of the page starts to talk or to listen. A result stays where it is, and anything that still runs starts again from its line. */
function leave() {
  endContrast();
  if (hero.dataset.face === "out") { turn++; hush(); scene.mouth(0); scene.npc("idle"); }
  else if (hero.dataset.state !== "idle") choose(at);
  scene.sound(false);
}
take(leave);
whenResting(() => {
  hero.dataset.rest = "";
  offerCall();
  document.querySelector(".fool [data-now]")!.textContent = copy.seeIt;
  if (hero.dataset.state === "idle") note.textContent = restLine();
});
const touch = () => { take(leave); openSound(); };
for (const b of hero.querySelectorAll<HTMLButtonElement>("[data-play]")) b.onclick = () => { touch(); void example(b.dataset.play as Mood); };
$("[data-early-call]").onclick = $("[data-call]").onclick = () => {
  take(leave);
  leave();
  pickUp?.();
};
mic.onclick = () => { touch(); void listen(false); };
$("[data-retry-dare]").onclick = $("[data-dare]").onclick = () => { touch(); dare = true; void listen(false); };
$("[data-try]").onclick = () => { touch(); void listen(asked !== null); };
for (const b of hero.querySelectorAll<HTMLButtonElement>("[data-again]")) b.onclick = () => { touch(); choose(hero.dataset.face === "out" ? next : at); };
// The words under the mic are a part of it.
note.onclick = () => { if (hero.dataset.state === "idle" && !resting()) mic.click(); };
$("[data-retry]").onclick = () => { if (!kept) return; touch(); face("say"); scene.npc("listening"); void send(++turn); };
for (const b of hero.querySelectorAll<HTMLButtonElement>("[data-word]")) b.onclick = () => { touch(); void oneWord(b.dataset.word as "meant" | "heard", b); };
$("[data-clip]").onclick = () => { if (!shot) return; touch(); if (shot?.own) { turn++; hush(); $("[data-clip-source]").textContent = ""; clipStep("ask"); } else void makeClip(false); };
for (const b of hero.querySelectorAll<HTMLButtonElement>("[data-voice]")) b.onclick = () => { touch(); void makeClip(b.dataset.voice === "own"); };
$("[data-share]").onclick = () => { if (film) void navigator.share({ files: [film], text: `${shareText()} https://${ADDRESS}` }).catch(() => { /* the visitor closed the share sheet */ }); };
$("[data-clip-back]").onclick = () => done.close();
// Escape and the back gesture of Android close it too.
done.onclose = () => {
  URL.revokeObjectURL($<HTMLAnchorElement>("[data-save]").href);
  shown.replaceChildren();
  touch();
  choose(at);
  mic.focus({ preventScroll: true });
};
for (const a of document.querySelectorAll<HTMLAnchorElement>("[data-ride]")) a.addEventListener("click", () => {
  keep("scene", line.scene);
  // Only the link after saying the line gives the driver a word to practise.
  if (!hero.contains(a)) return;
  try {
    localStorage.setItem("street.lesson", JSON.stringify({ scene: line.scene, word: line.meant.own, roman: line.meant.roman }));
  } catch { /* The ride still works without a saved word. */ }
});

// Let the entire picture frame the driver. No panel overlaps the scene.
function cover() { scene.cover({ bottom: 0 }); }
choose(at);
void openNow().then((r) => { if (!r.open) setRest(r); });
openWay();
if (!savesData()) void scene.open();
/** From another part of the page: this line, on this street, ready for the mic. */
export function say(id: string) {
  touch();
  choose(Math.max(0, lines.findIndex((l) => l.id === id)));
  hero.scrollIntoView({ behavior: calm ? "auto" : "smooth" });
  mic.focus({ preventScroll: true });
}
// A tap before this script was there (a slow phone): index.html kept it. The browser opens the mic only while the tap still counts.
const early = $<HTMLButtonElement>("[data-early]") as HTMLButtonElement | null;
if (early) {
  delete early.dataset.early;
  if (early !== mic || navigator.userActivation?.isActive) early.click();
}
