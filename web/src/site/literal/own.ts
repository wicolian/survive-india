// "What do you need to say?" The visitor's own sentence: said in a language they know, given back in the language of the street, and
// then checked by the ear when they say it. The app has the same in screens/Say.tsx. Before the visitor speaks, a kept example stands here.
import type { EarReport, EarWord, Lang, SayOut } from "../../contract";
import { LINE, WORD } from "../../audio/endpoint";
import type { MicProblem, Recorder } from "../../audio/recorder";
import { askOnly, decide, inDoubt } from "../../ear/doubt";
import { choice } from "../../ear/choice";
import { isThisLine } from "../../ear/other-line";
import { ask, askLine, EarError } from "../ear";
import { languageNow, onLanguage } from "./hero";
import { languageList } from "./language";
import { holds, take } from "./floor";
import { resting, restLine, restReason, setRest, whenResting } from "./rest";
import { comeTomorrow, keepLines, lines } from "../../talk/lines";
import { calm } from "./scene";
import { firstToTell, toneOf } from "./tone";
import { hush, openSound, play } from "./voice";
import { PAGE, words as copy } from "./words";

/** What the mic is open for: the wish, the whole line, or the one word that the ear asks for once more. */
type Job = "wish" | "line" | "word";
type State = "idle" | "opening" | "listening" | "checking";

const text = copy.own;
const root = document.querySelector<HTMLElement>(".own")!;
const $ = <T extends HTMLElement = HTMLElement>(what: string) => root.querySelector<T>(what)!;
const mic = $<HTMLButtonElement>("[data-say]"), note = $("[data-tell]"), says = $("[data-says]"), tiles = $("[data-line]"), yours = $("[data-yours]");
const street = $<HTMLButtonElement>("#own-street"), sound = $<HTMLInputElement>("[data-sound]");
const example = $("[data-own-line]"), hear = $<HTMLButtonElement>("[data-hear]"), slow = $<HTMLButtonElement>("[data-slow]");
/** As in the hero: the longest wait for an answer, and when we say that it takes long. */
const PATIENCE = 20_000, LONG = 4000;

let line: SayOut | null = null;
let answer: { report: EarReport; words: EarWord[]; asks: EarWord | null } | null = null;
/** The recording waits here for a second try, on this device. */
let kept: { wav: Blob; job: Job } | null = null;
let recorder: Recorder | null = null, turn = 0;

// Start on the same street. Never change the target under a recording or a translated line.
const choices = Object.entries(copy.languages);
function followStreet() {
  if (street.disabled || line || kept) return;
  street.value = languageNow();
  street.textContent = copy.languages[languageNow()];
}
followStreet();
onLanguage(followStreet);
languageList(street, choices.map(([, name]) => name), () => choices.findIndex(([key]) => key === street.value), (i) => {
  const [key, name] = choices[i]!;
  street.value = key;
  street.textContent = name;
  kept = null;
  set("idle", start());
});
const lang = () => street.value as Lang;
const language = () => copy.languages[lang() as keyof typeof copy.languages];
const tag = (l: string) => (l === "od-IN" ? "or" : l.split("-")[0]!);
const el = (name: string, content: string, l?: string) => Object.assign(document.createElement(name), { textContent: content, ...(l ? { lang: l } : {}) });

/** The visitor saved this line, now or on another day. It stays in this browser. */
const isSaved = () => line !== null && lines().some((l) => l.lang === lang() && l.text === line!.text);

/** A button that goes away must not take the keyboard with it. */
function show(what: string, on: boolean) {
  const e = $(what), held = e.contains(document.activeElement);
  e.hidden = !on;
  if (held && !on) mic.focus({ preventScroll: true });
}
/** `told`: this is about what the visitor did, so it stands larger. */
function set(state: State, tell: string, told = false) {
  root.dataset.state = state;
  root.toggleAttribute("data-told", told);
  note.textContent = tell;
  mic.setAttribute("aria-label", state === "listening" ? text.micStop : answer?.asks ? copy.say({ roman: answer.asks.meantRoman, en: "" }) : line ? text.micLine : text.micWish);
  const busy = state !== "idle";
  street.disabled = busy;
  hear.disabled = slow.disabled = busy;
  show("[data-resend]", !busy && kept !== null && !resting());
  show("[data-other]", !busy && line !== null);
  show("[data-save-line]", !busy && line !== null);
  if (line) showSaved();
  show("[data-own-key]", !busy && resting());
  // The line stands above the mic, so it comes only when it is there: a mic that moves while it is open cannot be tapped.
  $("[data-example]").hidden = busy || line !== null;
  yours.hidden = line === null;
  show("[data-pick]", line === null);
  if (!line) blank();
}
const still = () => (line ? text.lineStill : text.exampleStill);
const start = () => (resting() ? (line ? `${restReason()} ${still()}` : restLine()) : line ? text.nowYou : "");

function showSaved() {
  const save = $<HTMLButtonElement>("[data-save-line]"), done = isSaved(), held = save === document.activeElement;
  save.disabled = done;
  save.textContent = done ? text.saved : text.save;
  if (held && done) mic.focus({ preventScroll: true });
}

/** No line yet, so there is nothing to hear. */
function blank() {
  show("[data-hear]", false);
  show("[data-slow]", false);
}

function showLine(l: SayOut) {
  const spoken = l.spoken as string | null, name = spoken === "en-IN" ? text.english : (copy.languages[spoken as keyof typeof copy.languages] ?? "");
  $("[data-spoken]").textContent = text.youSaid(name);
  const asked = $("[data-asked]");
  asked.textContent = l.heard;
  if (spoken) asked.lang = tag(spoken);
  $("[data-get]").textContent = text.sayThis(language());
  // The meaning comes from our line, so it can differ from what was asked. Somebody who asks in Hindi on the Hindi page, for a street that speaks Hindi, needs no translation.
  $("[data-meaning]").textContent = tag(lang()) === PAGE ? "" : text.back(l.meaning);
  const own = l.text.trim().split(/\s+/), roman = l.roman.trim().split(/\s+/);
  tiles.lang = tag(lang());
  tiles.replaceChildren(...(own.length === roman.length ? own.map((o, i) => tile(o, roman[i]!)) : [tile(l.text, l.roman)]));
  says.replaceChildren();
  show("[data-computer]", !!l.audio || !!l.slow);
  show("[data-hear]", !!l.audio);
  show("[data-slow]", !!l.slow);
}
function tile(own: string, roman: string) {
  const li = document.createElement("li");
  li.translate = false;
  li.append(el("b", own), el("i", roman, "en"));
  return li;
}

/** The same tiles, now with what the ear heard in each one, and one short answer under them. */
function showAnswer({ report, words, asks }: NonNullable<typeof answer>) {
  tiles.replaceChildren(...words.map((w) => {
    const li = tile(w.meant, w.meantRoman), tone = toneOf(w, report);
    const other = choice(report, w, text);
    li.dataset.tone = other ? "ask" : tone;
    const what = el("small", other?.said ?? text.tile[tone](w.heardRoman), PAGE);
    if (tone === "ok") what.className = "sr"; // the eye gets a check mark
    li.append(what);
    return li;
  }));
  const w = words[firstToTell(words, report)], tone = w && toneOf(w, report);
  const other = w && choice(report, w, text);
  const meaning = w?.slip?.heardMeaning ?? "", tip = w?.slip?.tip ?? "";
  const [title, cue] = !w ? [text.allClear(words.length), ""]
    : other ? [text.saidWord(other.said, other.heardMeaning), text.needWord(other.need, other.meantMeaning)]
    : tone === "slip" ? [text.heard(w.heardRoman, meaning), text.heardCue(w.meantRoman, tip)]
    : tone === "ask" ? [text.sounded(w.meantRoman, w.heardRoman, meaning), asks ? text.askCue(w.meantRoman) : text.soundedCue(tip)]
    : [tone === "missing" ? text.missing(w.meantRoman) : text.unsure(w.meantRoman), text.againCue];
  says.replaceChildren(el("strong", title), ...(cue ? [el("p", cue)] : []));
}

/** On a phone the answer can stand under the end of the screen. */
const inSight = (e: HTMLElement) => e.scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "nearest" });

// ---- sound

async function sing(url: string, button: HTMLElement): Promise<boolean> {
  take(leave);
  openSound();
  button.dataset.on = "";
  // A playback interrupted by another tap needs no error message.
  const came = await play(url).then(() => true, () => false);
  delete button.dataset.on;
  return came;
}
const sayIt = async (url: string, button: HTMLElement) => { if (!(await sing(url, button)) && root.dataset.state === "idle") note.textContent = text.noSound; };

/** Another part of the page starts to talk or to listen. The mic closes. A line and an answer stay. */
function leave() {
  hush();
  if (root.dataset.state !== "opening" && root.dataset.state !== "listening") return;
  turn++;
  recorder?.cancel();
  set("idle", start());
}

// ---- the mic

const job = (): Job => (!line ? "wish" : answer?.asks ? "word" : "line");

function tap() {
  if (root.dataset.state === "listening") return recorder?.finish();
  if (root.dataset.state === "opening") return leave();
  if (root.dataset.state === "checking") return;
  if (resting()) return set("idle", `${restReason()} ${still()}`, true);
  void listen(job());
}

function begin(state: State, tell: string): number {
  take(leave);
  hush();
  openSound();
  kept = null;
  // The whole line comes once more: what the ear said about the last try goes away.
  if (line && answer && !answer.asks) { answer = null; showLine(line); }
  set(state, tell);
  return ++turn;
}

async function listen(what: Job) {
  const mine = begin("opening", copy.openMic), asked = answer?.asks;
  try {
    const { createRecorder } = await import("../../audio/recorder");
    if (mine !== turn) return;
    recorder = createRecorder();
    const got = await recorder.record({
      endpoint: what === "word" ? WORD : LINE,
      onOpen: () => { if (mine === turn) set("listening", what === "word" ? copy.sayWord({ roman: asked!.meantRoman, en: "" }) : text.listening); },
      onLevel: (l) => mic.style.setProperty("--level", l.toFixed(2)),
    });
    if (mine !== turn) return;
    if (!got.spoke) return set("idle", copy.nothing, true);
    kept = { wav: got.wav, job: what };
  } catch (e) {
    if (mine !== turn) return;
    // The recorder comes with the first tap, and without a network it does not come.
    const problem = (e as { problem?: MicProblem }).problem;
    if (problem) show("[data-file]", true);
    return set("idle", problem ? `${text.trouble[problem]} ${still()}` : navigator.onLine ? copy.noAnswer : copy.offline, true);
  } finally {
    if (mine === turn) mic.style.removeProperty("--level");
  }
  await send(mine);
}

/** A recording of the visitor in the place of the mic. */
async function fromFile(file: File) {
  const what = job(), mine = begin("checking", what === "wish" ? text.finding(language()) : text.checking);
  const { clipFromFile, FILE_SECONDS } = await import("../../audio/file");
  const clip = await clipFromFile(file, FILE_SECONDS.line).catch(() => null);
  if (mine !== turn) return;
  if (!clip) return set("idle", text.badFile, true);
  if (!clip.spoke) return set("idle", copy.noWords, true);
  kept = { wav: clip.wav, job: what };
  await send(mine, clip.cut ? text.fileCut(FILE_SECONDS.line) : "");
}

/** Asks about the recording that is kept: once after it was made, and again for each "Try again". */
async function send(mine: number, also = "") {
  const { wav, job: what } = kept!;
  set("checking", what === "wish" ? text.finding(language()) : text.checking);
  const long = setTimeout(() => { if (mine === turn) note.textContent = copy.slow; }, LONG);
  try {
    if (what === "wish") {
      const found = await askLine(lang(), wav, AbortSignal.timeout(PATIENCE));
      clearTimeout(long);
      if (mine === turn) await gotLine(found);
    } else {
      const report = await ask({ lang: lang(), text: what === "word" ? answer!.asks!.meant : line!.text }, wav, AbortSignal.timeout(PATIENCE));
      if (mine === turn) gotAnswer(report, what, also);
    }
  } catch (e) {
    if (mine === turn) failed(e, what);
  } finally {
    clearTimeout(long);
  }
}

async function gotLine(found: SayOut) {
  kept = null;
  if (!found.sure || !found.text) return set("idle", found.advice ?? text.notUnderstood, true);
  line = found;
  answer = null;
  set("idle", start());
  showLine(found);
  inSight($(".own-more"));
  // The visitor can be at the driver by now. Then the line waits, without a sound.
  if (found.audio && holds(leave)) await sayIt(found.audio, hear);
}

function gotAnswer(report: EarReport, what: Job, also: string) {
  kept = null;
  const checked = copy.checked(what === "word", report.sarvam?.rupees ? report.sarvam.rupees.toFixed(2) : "");
  if (what === "word") {
    const before = answer!, asked = before.asks!;
    const { word } = decide(report.words[0]!);
    answer = { ...before, asks: null, words: before.words.map((w) => (w === asked ? { ...word, start: w.start, end: w.end } : w)) };
  } else {
    // Another line, or another language: then no word of the answer says anything about the visitor.
    if (!isThisLine(report)) {
      answer = null;
      showLine(line!);
      return set("idle", report.heard ? copy.otherLine(language()) : copy.noWords, true);
    }
    // One word is asked for once more, and only one.
    const first = report.words[firstToTell(report.words, report)];
    const asks = first && inDoubt(first) ? first : null;
    answer = { report, asks, words: askOnly(report.words, asks?.meant) };
  }
  showAnswer(answer);
  set("idle", also ? `${checked} ${also}` : checked);
  inSight($(".own-more"));
}

/** No answer about this voice, so nothing is said about it. */
function failed(e: unknown, what: Job) {
  const no = e instanceof EarError ? e : null;
  if (no?.rest) { setRest(no.rest); kept = null; return set("idle", `${restReason()} ${still()}`, true); }
  // The server got the recording and cannot use it: the same one again does not help.
  if (no && (no.code === "audio" || no.code === "input")) { kept = null; return set("idle", no.advice || copy.badSound, true); }
  const why = !navigator.onLine ? copy.offline : e instanceof DOMException && e.name === "TimeoutError" ? copy.tooLong
    : no && (no.code === "busy" || no.reason === "busy") ? copy.busy
    : no?.code === "sarvam_key" || no?.code === "sarvam_wallet" ? no.advice || copy.noAnswer
    : what === "wish" ? text.noLine : copy.noAnswer;
  set("idle", copy.stillHere(why), true);
}

// ---- hands

mic.onclick = tap;
$("[data-save-line]").onclick = () => {
  if (!line) return;
  keepLines(lang(), [line]);
  showSaved();
  note.textContent = !isSaved() ? text.notSaved : comeTomorrow(lang(), [line.text]) ? text.tomorrow : text.saved;
};
example.onclick = () => void sayIt("/site/own-line.mp3", example);
const sample = $<HTMLDetailsElement>("[data-example]");
sample.ontoggle = () => { if (!sample.open && holds(leave) && example.hasAttribute("data-on")) hush(); };
hear.onclick = () => void sayIt(line!.audio!, hear);
slow.onclick = () => void sayIt(line!.slow!, slow);
$("[data-resend]").onclick = () => { if (!kept) return; take(leave); openSound(); void send(++turn); };
$("[data-file]").onclick = () => sound.click();
sound.onchange = () => { const file = sound.files?.[0]; sound.value = ""; if (file) void fromFile(file); };
$("[data-other]").onclick = () => {
  hush();
  turn++;
  line = answer = kept = null;
  set("idle", start());
  mic.focus({ preventScroll: true });
};
// A film with sound on this page takes the floor too, and the mic never opens over it.
document.addEventListener("play", (e) => { const film = e.target as HTMLMediaElement; if (!film.muted) take(() => film.pause()); }, true);
whenResting(() => { root.dataset.rest = ""; if (root.dataset.state === "idle") set("idle", start()); });
