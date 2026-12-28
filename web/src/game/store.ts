import { account, AccountError, type SlipKey } from "../account/api";
import { asSlip } from "./diary";
import type { RideDay, DrillOut, EarReport, EarWord, Lang, Line, Money, SceneInfo, SlipKind, TurnOut } from "../contract";
import { MicError, type Clip, type MicProblem, type Recorder, type RecordOptions } from "../audio/recorder";
import type { Speaker } from "../audio/speaker";
import { LINE, WORD } from "../audio/endpoint";
import { choice } from "../ear/choice";
import { nextAim, type Aim } from "../ear/aim";
import { askOnly, decide, doubtful, firstOpen, inDoubt, canMishear, leftOpen } from "../ear/doubt";
import { judgeFresh, type FreshEnd } from "../ear/fresh";
import { NetError, type Failure, type Transport } from "../net/transport";
import { loudness } from "../audio/loud";
import { PAD } from "../audio/wav";
import type { Kept } from "../takes/box";
import type { Takes } from "../takes/takes";
import { isAngry, owesSorry, wasRude, type Feel } from "./tone";

/** What the ear made of the last line. It stays on the screen in the player's turn. */
export interface Said {
  report: EarReport;
  fixed: number[];
  /** The word that came back, said right with a gap in its place. */
  remembered?: string | undefined;
}

/** Where a new player starts. */
const FIRST_SCENE = "bengaluru-auto";

/** Where the player is. One at a time, no router. */
export type Screen = "start" | "mic" | "lend" | "street" | "receipt" | "practice";

/** What the street is doing.
 *  boarding: the scene loads. npc: the character talks. yours: your turn.
 *  settling: the tiles of your line turn green or red. review: a red word is open. over: the scene ended. */
export type Mode = "boarding" | "npc" | "yours" | "settling" | "review" | "over";

/** What the microphone is doing. */
export type Mic = "off" | "opening" | "listening" | "sending";

export type Trouble = {
  code: Failure | MicProblem;
  said?: string | undefined;
  retryAfter?: number | undefined;
  full?: "street" | "you" | "ever" | undefined;
  /** Runs the same step again. A recorded line is kept, so nobody has to say it twice. */
  again: () => void;
};

export interface Ear {
  report: EarReport;
  clip: Clip;
  /** The offered line that this is. */
  line?: Line | undefined;
  /** The word that is open. */
  open: number;
  /** Clips of single words, from the drill. */
  takes: Record<number, Clip>;
  /** Where each word sits in `clip`, in seconds. */
  spans: [start: number, end: number][];
  /** For each word that had a slip: the one part to change now, and how. */
  aims?: Record<number, Aim | undefined>;
  /** Words that were red and are now green. */
  fixed: number[];
  /** Tries on the open word. */
  tries: number;
  /** The player said a word in doubt once more, and the ear still cannot tell. It does not count. */
  dropped?: boolean;
  /** A practice check, separate from the ride and its fare. */
  phrase?: { at: number; end?: FreshEnd } | undefined;
}

export const canRetryPhrase = (ear: Ear) =>
  ear.report.words.length > 1 && !!ear.takes[ear.open] && ear.report.words[ear.open]?.verdict === "unsure";

/** Sounds that the player can ask for. "before" is the word in the first take of the line. */
export type Heard = "npc" | "hint" | "before" | "yours" | "right" | "own";

/** A word of this ride that sounded like another word. Its sound stays in the memory of this tab, for the end. */
export interface RideSlip {
  word: EarWord;
  report: EarReport;
  lang: Lang;
  before: Piece;
  /** The try that was right. `line`: the whole line, when the word was right in one. */
  now?: Piece & { line?: string };
  /** The last try at the end of the ride that did not pass, and what was heard. */
  miss?: Piece & { word: EarWord };
  /** How many tries at the end of the ride did not pass. */
  misses?: number;
  fixed: boolean;
  /** Nobody could tell this word. It is no slip, and no text may call it one. */
  open?: true;
  /** The line of the ride that it was in. */
  line?: Line | undefined;
}
/** What to say an open word in: a sentence that was not in the ride, or else the line that it was in. */
const lineOf = (slip: RideSlip) => slip.word.again ?? (slip.open && slip.line);
/** The name of a sound at the end of the ride: two words can be on that card. */
export const pieceName = (slip: RideSlip, what: "before" | "now" | "right" | "miss") => `${what} ${slip.word.meant}`;
export type Piece = { clip: Clip; span?: [start: number, end: number] | undefined };
/** The words of a whole line, as the player reads them. One word alone is no line. */
const lineIn = ({ words }: EarReport) => (words.length > 1 ? { line: words.map((w) => w.meantRoman).join(" ") } : {});

/** After the ride: the word that slipped, in a sentence that was not in the ride. */
export interface Fresh {
  /** A saved word has no recording of its ride. `then` can have one. */
  slip: RideSlip | { lang: Lang; word: Pick<EarWord, "meant" | "meantRoman" | "heard">; meaning?: string | undefined };
  days?: number;
  unsaved?: boolean;
  line: Line;
  /** The player asked to see the word. Until then the sentence has a gap, and only the meaning says which word goes there. */
  shown?: true;
  /** The step is on the screen. The tries stay when the player goes back and comes again. */
  open: boolean;
  /** Tries that were heard and did not pass. */
  tries: number;
  /** The last try. */
  end: FreshEnd | null;
  /** The near word again: what was heard, and the line that it is from. */
  near?: { word: EarWord; report: EarReport } | undefined;
  /** The word, cut from the sentence that passed. */
  now?: Piece;
  /** A saved word: how it sounded on the day that it slipped, when the player kept that. */
  then?: Kept;
  /** The two were played one after the other already. */
  both?: true;
}
const meaningOf = ({ slip }: Fresh) => ("before" in slip ? slip.word.slip?.meantMeaning : slip.meaning);
/** The meaning to ask with, when the word can wait: it stands in the sentence, and its meaning is not the word itself. */
export function recallOf(f: Fresh): string | null {
  // The player was not sure to have it wrong, so there is no riddle: the button named the word.
  if ("before" in f.slip && f.slip.open) return null;
  const meaning = meaningOf(f), { meant } = f.slip.word;
  return meaning && meaning !== meant && f.line.text.split(" ").includes(meant) ? meaning : null;
}
/** Is the word still hidden? After the first try that was heard it is not: then the player needs the sound, not a riddle. */
export const hidden = (f: Fresh) => !f.shown && !f.tries && !f.end && recallOf(f) !== null;
/** As many tries as one word has at the end of a ride. */
export const freshMost = ({ slip }: Fresh) => (canMishear(slip) ? OPEN_TRIES : LATER_TRIES);
export const freshOver = (f: Fresh) => f.end === "right" || f.tries >= freshMost(f);

/** The word to offer a new sentence for: one that is not fixed yet, then the last one. With no slip, a word that nobody could
 *  tell. A word that only sounded wrong alone was never a slip, and it can be practised too. Null: no word, no sentence for it,
 *  or the offer was used. */
export function freshOffer(s: Tries & Pick<State, "fresh" | "doubts" | "unsure" | "turn">): RideSlip | null {
  if (s.fresh) return freshOver(s.fresh) || !("before" in s.fresh.slip) ? null : s.fresh.slip;
  const has = (w: RideSlip) => !!w.word.again;
  const open = s.slips.length ? [] : notSure(s).map((w) => w.word);
  const doubt = s.doubts.findLast((w) => open.includes(w.word.meant) && lineOf(w));
  return s.slips.find((w) => !w.fixed && has(w)) ?? s.slips.findLast(has) ?? doubt ?? s.cleared.findLast(has) ?? null;
}

/** A word that did not land the first time, or that the player had to find alone. `right`: the last time it was said, it was.
 *  `missed`: it did not land once, so there was something to win back. */
export interface Back {
  word: string; roman: string; right: boolean; missed?: boolean;
  /** What was heard in its place, and the later line that had it right. Words only, so they are there after a reload too. */
  was?: string; line?: string;
}
/** The words of this ride to win back: slips, words that nobody could tell, and words that had a gap. */
export function wordsBack(s: Pick<State, "back" | "slips" | "cleared" | "unsure" | "turn">): Back[] {
  const slip = ({ word, fixed, before, now }: RideSlip): Back => ({ word: word.meant, roman: word.meantRoman, right: fixed, missed: true, ...(before.clip.live && { was: word.heardRoman }), ...(now?.clip.live && now.line && { line: now.line }) });
  const all: Back[] = [...s.back, ...s.slips.map(slip), ...s.cleared.map(slip), ...notSure(s).map((w) => ({ ...w, right: false, missed: true }))];
  return all.filter((w, i) => all.findIndex((o) => o.word === w.word) === i)
    .map((w) => ({ ...all.find((o) => o.word === w.word && o.was), ...w, missed: all.some((o) => o.word === w.word && o.missed) }));
}

/**
 * Did the character understand the line? The one rule for "Manju understood you" over the words and for the lines on the receipt.
 * "clear": every word was right. "unsure": he answered the line, and only our ear is not sure of a word. Null: he did not, a word
 * slipped, his answer asks for the price, or a word was another one with a clear meaning, as "more" for "less".
 */
export function heUnderstood(report: EarReport, { heard, mood, misheard, askPrice }: Pick<TurnOut, "heard" | "mood" | "misheard" | "askPrice">): "clear" | "unsure" | null {
  const { words } = report;
  if (!words.length || misheard || heard?.wrong || askPrice || mood === "confused") return null;
  if (words.every((w) => w.verdict === "ok" && !w.disputed)) return "clear";
  return heard && firstOpen(words) < 0 && !words.some((w) => choice(report, w, { more: "more", less: "less" })) ? "unsure" : null;
}
/** The lines on the receipt: the ones that he understood in this ride, the last one first, and then the clear ones of earlier rides. */
export const understoodLines = ({ got, understood }: Pick<State, "got" | "understood">): Line[] =>
  [...got, ...understood.filter((l) => !got.some((g) => sameLine(g.text, l.text)))];

/** One line that the player said into the microphone in this ride. Words only: no recording. */
export interface Spoken {
  /** The offered line, or the player's own words when he understood them. */
  line: Line;
  /** By the rule of `heUnderstood`. */
  understood: boolean;
  /** What he heard in its place. Empty: nothing. */
  heard?: string;
  /** The words that were not clear, when nothing else was wrong. */
  unclear?: string[];
}
/** The list on the receipt: the lines of this ride in the order in which they were said. When he understood all of them, the clear
 *  ones of earlier rides come after them. */
export function spokenLines({ spoken, understood }: Pick<State, "spoken" | "understood">): Spoken[] {
  if (spoken.some((s) => !s.understood)) return spoken;
  return [...spoken, ...understood.filter((l) => !spoken.some((s) => sameLine(s.line.text, l.text))).map((line) => ({ line, understood: true }))];
}
/** Why he did not understand it, for the list. */
function whyNot(line: Line, report: EarReport | undefined, { heard }: TurnOut): Pick<Spoken, "heard" | "unclear"> {
  const words = report?.words ?? [];
  const certain = !report || words.some((w) => w.verdict === "missing" || (w.verdict === "slip" && !inDoubt(w)) || choice(report, w, { more: "more", less: "less" }));
  const unclear = words.filter((w) => doubtful(w) || inDoubt(w)).map((w) => w.meantRoman);
  if (!certain && unclear.length) return { unclear };
  const said = heard ? (heard.english && heard.meaning) || heard.roman : words.filter((w) => w.verdict !== "missing").map((w) => w.heardRoman).join(" ");
  // The same words again would explain nothing.
  return heard && sameLine(heard.text, line.text) ? {} : { heard: said };
}

export interface FixedSound {
  kind: SlipKind;
  meant: string;
  roman: string;
  lang: Lang;
}

export interface State {
  screen: Screen;
  ui: Lang;
  scenes: SceneInfo[] | null;
  scene: SceneInfo | null;
  turn: TurnOut | null;
  mode: Mode;
  mic: Mic;
  /** The line of the character that is on screen. */
  saying: Line | null;
  /** Which of `turn.say` is on screen. */
  hint: number;
  /** The word that the player tried on the front page. The ride offers the line that has it, until he heard the word once. */
  lesson: Lesson | null;
  ear: Ear | null;
  /** The last line, word for word, until the next one is heard. Null: he answered something else, so there is nothing to say about words. */
  said: Said | null;
  /** Words of this ride that the player has seen or heard. They are not asked from memory any more. */
  seen: string[];
  /** What the player got of the word in the gap: so many taps on it, and if that was as good as the word itself. */
  cue: { taps: number; given: boolean };
  /** See `wordsBack`. A slip has its own list. */
  back: Back[];
  /** The biggest reduction on a clear line. Without a reduction, keep the longest clear line. */
  best: Line | null;
  bestDrop: number;
  /** In memory for this ride only. Never put a recording in LeftRide or the diary. */
  bestVoice: Blob | null;
  /** Offered lines that the player said clearly, in this scene and UI language, over all rides. No recordings. */
  understood: Line[];
  /** Lines of this ride that he understood, said into the microphone. The last one first. See `heUnderstood`. */
  got: Line[];
  /** Every line of this ride that was said into the microphone, in order, without the rude ones: they have a card. See `spokenLines`. */
  spoken: Spoken[];
  /** The price in the words that he said last. A fixed word can make the meter lower than that. */
  quoted: number;
  /** The number of the dare of this city: "below ₹200". Null: it has none. See `goalOf`. */
  goal: number | null;
  /** The turn in which the player heard that the goal is reached. Null: not yet. */
  reached: number | null;
  /** A thing on the street that was heard by mistake. */
  prop: string | null;
  /** What the last line did to the price. Below zero is good. */
  saved: number;
  /** First positive price the character quoted, before the deal. */
  firstQuote: number;
  trouble: Trouble | null;
  /** Nothing was heard. A note, not an error. */
  quiet: boolean;
  /** The last line began before the microphone was open, and its first word got lost. */
  early: boolean;
  /** The network takes long. */
  slow: boolean;
  /** Which sound plays now: "npc", "hint", "yours", "right", "own". */
  playing: string | null;
  /** The browser refused to play before a tap. */
  tapToHear: boolean;
  /** The voice sample. It lives in the memory of this tab only. */
  voice: "unasked" | "no" | "yes";
  sample: Clip | null;
  /** The voice check on the start: did the microphone hear anything? */
  hello: "idle" | "heard" | "quiet";
  /** The last try at the end of the ride. */
  again: "right" | "not yet" | "later" | "compare" | "open" | null;
  sounds: FixedSound[];
  /** The slips of this ride, in order. */
  slips: RideSlip[];
  /** Words of this ride that the ear could not tell. A word leaves the list when it is clear in a later line. */
  unsure: { word: string; roman: string }[];
  /** What this tab still has of words that nobody could tell, to say one of them once more at the end. `notSure` says which count. */
  doubts: RideSlip[];
  /** Words that only sounded wrong alone, and were right when they were said once more. Not slips: the end shows them on their own. */
  cleared: RideSlip[];
  /** The new sentence after the ride. Null until the player takes the offer. */
  fresh: Fresh | null;
  /** What a line of the player's own says, and the text that it belongs to. It comes a moment after the turn. */
  means: { text: string; meaning: string } | null;
  /** No microphone: the player brings recordings, or lets a computer voice say the line. */
  byFile: boolean;
  /** A computer voice said something in this ride. Then the ride does not count as the player's own: see diary.ts. */
  computer: boolean;
  /** Did the player ask to see the letters of the street, or to hide them? Null: not asked yet. See `showsScript`. */
  script: boolean | null;
  /** Came back to the first screen from a ride. */
  rode: boolean;
  /** The last file was not a sound. */
  badFile: boolean;
  /** A ride that was left in the middle, by a reload or by "back". The start offers to go on with it. */
  left: LeftRide | null;
  /** This ride was left and taken up again, and a word had slipped before. Its sound is gone, so the end does not say "no slips". */
  slipLost: boolean;
}

/** What a ride needs to go on. No sound of the player is in it: that stays in the memory of the page. */
export interface LeftRide extends Pick<State, "turn" | "firstQuote" | "byFile" | "computer" | "unsure" | "slipLost" | "ui"> {
  back?: Back[];
  best?: Line | null;
  bestDrop?: number;
  understood?: Line[];
  got?: Line[];
  spoken?: Spoken[];
  seen?: string[];
  quoted?: number;
  reached?: number | null;
  scene: string;
  began: number;
}
/** The server lets go of a ride after 15 minutes. The offer ends earlier, so that there is time for a few lines. */
const LEFT_MS = 12 * 60_000;

/** A line that is on its way before the microphone is closed. Null: it did not get through. */
interface Ahead {
  answer: Promise<{ turn: TurnOut; clip: Clip } | null>;
  stop(): void;
}

export interface Deps {
  net: Transport;
  recorder: Recorder;
  speaker: Speaker;
  wait(ms: number): Promise<void>;
  onLevel(level: number, ms: number): void;
  onMouth(level: number): void;
  onStreet(npc: Feel): void;
  buzz(kind: "start" | "stop" | "good" | "slip"): void;
  /** A sound file, or the address of one, as the microphone would give it. */
  clipOf(sound: Blob | string): Promise<Clip>;
  /** Loads the words of the app in this language. */
  loadUi(lang: Lang): Promise<void>;
  save(key: string, value: unknown): void;
  load<T>(key: string): T | null;
  /** For this tab only: a ride that a reload would lose. */
  ride?: { save(ride: LeftRide | null): void; load(): LeftRide | null };
  /** For this tab only: the microphone heard a voice, on the front page or in a ride. */
  micWorks?: { save(): void; load(): boolean };
  /** The recordings that the player kept on this device. */
  takes?: Pick<Takes, "find" | "right" | "slipped">;
  /** The dare of each scene that has one. Not in a ride that plays by itself. */
  goals?: Record<string, number>;
  /** What he does while his answer is on its way. Not in a ride that plays by itself: that one is a recording. */
  react?: {
    nod(kind: "nod" | "tilt"): void;
    /** Short sounds in his voice that say nothing: "hmm", "haa". */
    hums(scene: string): string[];
  };
  /** Where the words that come back are kept: the account, or a demo that brings its own. */
  practice?: Pick<typeof account, "practise" | "practiseResult">;
}

/** Where the ear can mishear one word, two tries are enough: then the word stays open. */
const OPEN_TRIES = 2;
/** Where one word is proven, the way on becomes the main button after this many. */
export const LATER_TRIES = 3;
const SLOW_MS = 5000;
/** The ear hears a line up to seven times. That is work and not a bad network. */
const EAR_MS = 9000;
/** Time to see what the one more try of a word made of its tiles. */
const DECIDED_MS = 1100;
/** Time for the driver to get out and come close, when no tiles fill it. */
const ANGRY_MS = 900;
/** Between the try of an earlier day and the one of today. */
const THEN_NOW_MS = 350;
/** The smile for a polite word stays at least so long. It mostly stays longer: until his voice comes. */
const WARM_MS = 200;
/** His words wait for his voice, but not longer than this. */
const VOICE_MS = 2500;
/** His "hmm" waits so long for the answer. With the answer in hand it is sure that the line was not rude. */
const HUM_MS = 250;
const VOICE_IN_HAND_MS = 60;
/** One line is sent before its end so many times at most: each time costs money. */
const AHEAD = 2;
/** Time to see that the street heard the hello, before the driver comes. */
const HELLO_MS = 1100;
export const firstRed = firstOpen;

/** How long the tiles need to settle. The CSS uses the same numbers. The driver waits for a red word, so a long line is painted
 *  faster and not longer. */
export const SETTLE = { base: 350, tile: 70, most: 600, flip: 650 };
export const tileMs = (tiles: number) => Math.min(SETTLE.tile, SETTLE.most / Math.max(1, tiles));
export const tilesOf = (report: EarReport) => report.words.reduce((n, w) => n + Math.max(1, w.aksharas.length), 0);
export function settleMs(report: EarReport): number {
  const tiles = tilesOf(report);
  return SETTLE.base + tiles * tileMs(tiles) + (firstOpen(report.words) >= 0 ? SETTLE.flip : 250);
}

/** Languages with the same letters. Every other one has letters of its own. */
const LETTERS: Partial<Record<Lang, string>> = { "hi-IN": "Devanagari", "mr-IN": "Devanagari" };
const lettersOf = (lang: Lang) => LETTERS[lang] ?? lang;
/** The letters of the street are for who can read them: the player asked for them, or the app is in the same letters. */
export const showsScript = ({ script, ui }: Pick<State, "script" | "ui">, lang: Lang) => script ?? lettersOf(ui) === lettersOf(lang);

type Tries = Pick<State, "back" | "slips" | "cleared">;
/** Was the word lost or hidden in this ride, and right the last time that anybody could tell? A later "not sure" is about our ear, so
 *  it takes nothing back. Only another slip does. */
const isWon = ({ back, slips, cleared }: Tries, word: string) => {
  const found = back.find((w) => w.word === word), slip = slips.find((w) => w.word.meant === word);
  return found?.right !== false && slip?.fixed !== false && !!(found || slip || cleared.some((w) => w.word.meant === word));
};

/** For the end card: what the server could not tell, and what the ear of the app was told. */
export const notSure = (s: Tries & Pick<State, "unsure" | "turn">) => {
  const all = [...(s.turn?.notSure ?? []), ...s.unsure].filter((w) => !isWon(s, w.word));
  return all.filter((w, i) => all.findIndex((o) => o.word === w.word) === i);
};

/** The dare is for the first ride in a city. A later one is about its day and the words that come back. */
export const goalOf = ({ goal, turn }: Pick<State, "goal" | "turn">) => (turn && !turn.day ? goal : null);
/** His price is below the goal. Rust made the price, and this only compares it. */
export const goalDone = (s: Pick<State, "goal" | "turn">) => {
  const goal = goalOf(s), asked = s.turn?.money.asked ?? 0;
  return goal !== null && asked > 0 && asked < goal;
};
/** The goal is reached and it is the player's turn: take his price, or bid once more? */
export const justReached = ({ reached, turn }: Pick<State, "reached" | "turn">) => reached !== null && reached === turn?.turn;
/** The places of these two in `say`: the line that takes the price, and the next bid. Without one of them, every line is a choice. */
export function takeOrBid(say: Line[]): number[] {
  const two = ["yes-", "offer-"].map((id) => say.findIndex((l) => l.id.startsWith(id)));
  return two.includes(-1) ? [...say.keys()] : two;
}

/** The words of this ride that are not right yet, in the order in which they come back in the next one. */
export const openWords = (s: Tries & Pick<State, "unsure" | "turn">) =>
  [...s.slips.filter((w) => !w.fixed).map(({ word }) => ({ word: word.meant, roman: word.meantRoman, ...(word.slip?.meantMeaning && { meaning: word.slip.meantMeaning }) })), ...notSure(s)]
    .filter((w, i, all) => all.findIndex((o) => o.word === w.word) === i).slice(0, 12);
/** The word that the next ride brings back first. Only a word of an offered line comes back, and nothing that a computer voice said
 *  is the player's. */
export function nextBack(s: Tries & Pick<State, "doubts" | "unsure" | "turn" | "computer">): string | null {
  const [first] = openWords(s);
  return !s.computer && first && [...s.slips, ...s.doubts].some((w) => w.word.meant === first.word && w.line) ? first.roman : null;
}

/** Time to read a line, or what it means when that takes longer. */
const readMs = ({ text, meaning }: Line) => 900 + Math.max(text.length * 45, (meaning?.length ?? 0) * 65);
/** With more letters than this a line needs smaller type on a phone. */
export const LONG_LINE = 60;

/** A word from the front page, and the street where it belongs. */
export interface Lesson { scene: string; word: string; roman: string; returning?: boolean; meaning?: string | undefined }
interface History { recentDays: RideDay[]; words: Lesson[]; lines?: Partial<Record<Lang, Line[]>> }
const wordsOf = (text: string) => text.split(/[\s,.?!।]+/).filter(Boolean);
const sameLine = (a: string, b: string) => wordsOf(a).join(" ") === wordsOf(b).join(" ");
/** Where the word to remember stands in the line, when both scripts have the same words. -1: there is none, or nobody can hide it. */
export function gapAt({ text, roman, recall }: Line): number {
  const words = text.split(" ");
  return recall && words.length === roman.split(" ").length ? words.findIndex((w) => wordsOf(w)[0] === recall) : -1;
}
/** What a tap on the gap shows, one more sound each time: "k", "ko", "koDtii". The next tap shows the word. */
export function cuesOf(line: Line): string[] {
  const word = wordsOf(line.roman.split(" ")[gapAt(line)] ?? "")[0] ?? "";
  const sounds = word.match(/[^aeiou]*(?:aa|ii|uu|ee|oo|ai|au|[aeiou])(?:[^aeiou]+$)?/gi) ?? [];
  const first = /^(?:aa|ii|uu|ee|oo|ai|au|[a-z])/i.exec(word)?.[0] ?? "";
  return [...new Set([first, ...sounds.map((_, i) => sounds.slice(0, i + 1).join(""))])].filter((cue) => cue !== word);
}
/** In a first ride a word that was said comes back, so having seen it does not close its gap. */
const stillAsked = (turn: TurnOut, seen: string[]) => (turn.day ? seen : seen.filter((w) => !turn.say.some((l) => l.recall === w)));
/** A price that is said in English: "one fifty". The server writes it in English letters. */
const ENGLISH = /\b(?:one|two|three|four|five|six|seven|eight|nine|ten|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred)\b/i;
/** Does the line name a price, and in which words? The meaning has it in digits. */
const priceIn = ({ roman, meaning }: Line) => (!/\d/.test(meaning) ? null : ENGLISH.test(roman) ? "english" : "street");
/** The line still has its gap. */
export const recalls = (line: Line, seen: string[]) => gapAt(line) >= 0 && !seen.includes(line.recall!);
/** More words than this are a lot for the first line after the hello. */
const SHORT_LINE = 5;
export const holds = (text: string, lesson: Lesson | null) => !!lesson && wordsOf(text).includes(lesson.word);

const NO_CUE = { taps: 0, given: false };

export function createGame(d: Deps, ui: Lang) {
  const practice = d.practice ?? account;
  let state: State = {
    screen: "start",
    ui,
    scenes: null,
    scene: null,
    turn: null,
    mode: "boarding",
    mic: "off",
    saying: null,
    hint: 0,
    lesson: null,
    ear: null,
    said: null,
    seen: [], cue: NO_CUE, back: [],
    best: null, bestDrop: 0, bestVoice: null, understood: [], got: [], spoken: [],
    quoted: 0,
    goal: null, reached: null,
    prop: null,
    saved: 0,
    firstQuote: 0,
    trouble: null,
    quiet: false,
    early: false,
    slow: false,
    playing: null,
    tapToHear: false,
    voice: "unasked",
    sample: null,
    hello: d.micWorks?.load() ? "heard" : "idle",
    again: null,
    sounds: d.load<FixedSound[]>("sounds") ?? [],
    slips: [],
    unsure: [],
    doubts: [],
    cleared: [],
    fresh: null,
    means: null,
    byFile: false,
    computer: false,
    script: d.load<boolean>("script"),
    rode: false,
    badFile: false,
    left: null,
    slipLost: false,
  };
  let began = 0;
  /** Keep the ride in the tab while the player looks at other scenes. */
  const leftRide = (scene = state.scene) => {
    const ride = d.ride?.load() ?? null;
    return ride?.turn?.stage === "talk" && ride.scene === scene?.id && ride.turn.turn > 0 && Date.now() - ride.began < LEFT_MS && ride.ui === state.ui ? ride : null;
  };
  const keepRide = () => {
    const { turn, scene, firstQuote, byFile, computer, unsure, ui, slips, cleared, slipLost, best, bestDrop, understood, got, spoken, seen, quoted, reached } = state;
    if (scene && turn?.stage === "talk") d.ride?.save({ turn, scene: scene.id, firstQuote, byFile, computer, unsure, ui, began, best, bestDrop, understood, got: got.filter((l) => l.audio || l.slow), spoken, seen, back: wordsBack(state), quoted, reached, slipLost: slipLost || slips.length + cleared.length > 0 });
  };
  const watchers = new Set<() => void>();
  const set = (next: Partial<State>) => {
    state = { ...state, ...next };
    for (const w of watchers) w();
  };

  /** Each new flow gets a number. An older flow that wakes up late sees a newer number and stops. */
  let flow = 0;
  let abort: AbortController | null = null;
  /** The line of the player, sent at the first pause. When it was the end of the line, the answer is on its way already. */
  let ahead: Ahead | null = null;
  const begin = () => {
    ahead?.stop();
    ahead = null;
    abort?.abort();
    abort = new AbortController();
    d.recorder.cancel();
    d.speaker.stop();
    return ++flow;
  };

  let nods = 0, lines = 0, hums = 0;
  /** He heard that the player is done: a small sign, and no word yet. */
  const nod = () => {
    if (!isAngry(state.turn)) d.react?.nod(nods++ % 3 === 2 ? "tilt" : "nod");
  };
  /** "Hmm", while his answer or his voice is still on its way. The voice takes over when it is there: `Speaker.hum`. Not after each
   *  line, never the same one twice in a row, and nothing for a rude line. `answer` resolves when we know how he took the line. */
  async function hum(id: number, answer: Promise<TurnOut | null>): Promise<void> {
    const sounds = d.react?.hums(state.scene?.id ?? "") ?? [];
    if (!sounds.length || isAngry(state.turn) || lines++ % 3 === 2) return;
    const known = answer.catch(() => null);
    const turn = await Promise.race([known, d.wait(HUM_MS).then(() => null)]);
    // When his voice is here too, it speaks now, and there is no wait to fill.
    if (turn) await d.wait(VOICE_IN_HAND_MS);
    if (id !== flow || isAngry(turn)) return;
    void d.speaker.hum?.(sounds[hums++ % sounds.length]!, d.onMouth);
    if (isAngry(await known) && id === flow) d.speaker.hush?.();
  }

  const trouble = (e: unknown, again: () => void) => {
    if (e instanceof NetError && e.failure === "gone") d.ride?.save(null);
    if (e instanceof MicError) set({ mic: "off", slow: false, trouble: { code: e.problem, again } });
    else if (e instanceof NetError)
      set({ mic: "off", slow: false, trouble: { code: e.failure, said: e.said, retryAfter: e.retryAfter, full: e.full, again } });
    else if (e instanceof DOMException && e.name === "AbortError") set({ mic: "off", slow: false });
    else {
      console.error(e);
      set({ mic: "off", slow: false, trouble: { code: "server", again } });
    }
  };

  /** An angry driver stays out until the sorry comes: "idle" and "happy" would send him back to his seat. */
  const act = (npc: Feel) => {
    const out = isAngry(state.turn);
    d.onStreet(out && npc === "idle" ? "angry" : out && npc === "happy" ? "warm" : npc);
  };

  /** Runs a request and says so when it is slow. */
  async function patient<T>(id: number, work: Promise<T>, ms = EAR_MS): Promise<T> {
    const timer = setTimeout(() => id === flow && set({ slow: true }), ms);
    try {
      return await work;
    } finally {
      clearTimeout(timer);
      if (id === flow) set({ slow: false });
    }
  }

  async function listen(id: number, o: RecordOptions = {}): Promise<Clip | null> {
    set({ mic: "opening", quiet: false, early: false, badFile: false, trouble: null, playing: null });
    const clip = await d.recorder.record({
      onLevel: d.onLevel,
      onOpen: () => {
        if (id !== flow) return;
        d.buzz("start");
        act("listening");
        set({ mic: "listening" });
      },
      ...o,
    });
    d.onLevel(0, 0);
    if (clip.spoke) d.micWorks?.save();
    return id === flow ? clip : null;
  }

  async function sound(id: number, name: string, src: string | Blob, o: Parameters<Speaker["play"]>[1] = {}) {
    set({ playing: name });
    const how = await d.speaker.play(src, o);
    if (id === flow && state.playing === name) set({ playing: null });
    return how;
  }

  /** The character says the line, and his words come with his voice. Without sound the mouth still moves for the time it takes to
   *  read. Gives the time at which his words were there. */
  async function speak(id: number, line: Line, as: Feel = "talking"): Promise<number> {
    let since = 0;
    const show = () => {
      if (since || id !== flow) return;
      since = Date.now();
      set({ saying: line });
      act(as);
    };
    set({ tapToHear: false });
    if (line.audio) {
      void d.wait(VOICE_MS).then(show);
      const how = await sound(id, "npc", line.audio, { onLevel: d.onMouth, onStart: show });
      show();
      if (id !== flow) return since;
      if (how === "blocked") set({ tapToHear: true });
      if (how === "played") return since;
    }
    show();
    const until = readMs(line);
    for (let ms = 0; ms < until && id === flow; ms += 90) {
      d.onMouth(0.25 + 0.55 * Math.abs(Math.sin(ms / 130)));
      await d.wait(90);
    }
    d.onMouth(0);
    return since;
  }

  /** His words go away after this. A voice can be faster than the eye, so they stay until they can be read. */
  async function readable(line: Line, since: number): Promise<void> {
    const left = readMs(line) - (Date.now() - since);
    if (left > 0) await d.wait(left);
  }

  /** Puts the line on the receipt. After a word was said once more only "unsure" does it: then the line stands there with the tick,
   *  and a line that needed a second try for its word is on the receipt as that word. */
  function credit() {
    const { ear, turn, got, spoken } = state;
    if (!ear?.clip.live || ear.clip.computer || !turn) return;
    const own = turn.heard;
    // In the player's own words there is no line of ours, and nobody says it again.
    const line = ear.line ?? (own && { id: "own", text: own.text, roman: own.roman, meaning: own.meaning ?? "" });
    // The last one that was spoken is this one.
    if (line) set({ got: [line, ...got.filter((l) => !sameLine(l.text, line.text))], spoken: [...spoken.slice(0, -1), { line, understood: true }] });
  }
  const creditTick = () => {
    if (state.ear && state.turn && heUnderstood(state.ear.report, state.turn) === "unsure") credit();
  };

  /** He is below the goal for the first time, and he waits for an answer to his price and to nothing else. */
  const reach = () => {
    const { turn, reached } = state;
    if (reached !== null || !turn || !goalDone(state) || owesSorry(turn) || turn.askPrice || (turn.misheard && !turn.misheard.answered)) return;
    set({ reached: turn.turn });
    d.buzz("good");
  };

  /** `cut`: the player talks already, so there is no time for news and no sound. The next turn has it. */
  const yourTurn = (cut = false) => {
    creditTick();
    if (!cut) reach();
    keepRide();
    act("idle");
    const back = (state.turn?.day && previous(state.turn.scene.id)?.words) || [], say = state.turn?.say ?? [];
    const next = back.find((word) => say.some((line) => line.recall === word.word)) ?? back.find((word) => say.some((line) => holds(line.text, word)));
    if (next) set({ lesson: next });
    const { ear, said } = state;
    set({ mode: "yours", hint: hintAt(state.turn), cue: NO_CUE, said: ear && { report: ear.report, fixed: ear.fixed, remembered: said?.remembered }, ear: null, prop: null, saved: 0, quiet: false, badFile: false });
  };

  /** The driver comes while the player still says hello, so nobody waits for him. */
  let early: { scene: string; ui: Lang; turn: Promise<TurnOut | null> } | null = null;
  // Keep replays working within the tab even when private storage is unavailable.
  const rides = new Map<string, History>();
  const previous = (scene: string) => rides.get(scene) ?? d.load<History>(`days.${scene}`);
  const understoodIn = (scene: string) => {
    const saved = previous(scene)?.lines?.[state.ui];
    return Array.isArray(saved) ? saved.filter((l) => l && typeof l.text === "string" && typeof l.roman === "string"
      && typeof l.meaning === "string" && /^\/api\/audio\/[\w.-]+$|^blob:/.test(l.audio ?? l.slow ?? "")) : [];
  };
  const saveRide = (scene: string, row: History) => {
    rides.set(scene, row);
    d.save(`days.${scene}`, row);
  };
  const comingBack = (scene: string): Lesson[] => openWords(state).map((w) => ({ ...w, scene, returning: true }));
  /** On the receipt a word can still get right, and then the next ride does not ask for it. */
  const keepOpen = () => {
    const scene = state.turn?.scene.id, row = scene && state.screen === "receipt" && previous(scene);
    if (row) saveRide(scene, { ...row, words: comingBack(scene) });
  };
  const call = (scene: SceneInfo) => {
    const row = previous(scene.id);
    const replay = row && Array.isArray(row.recentDays) && Array.isArray(row.words)
      ? { recentDays: row.recentDays, practice: row.words.map((w) => w.word) } : {};
    return d.net.start({ city: scene.city, scene: scene.id, ui: state.ui, ...replay });
  };
  const callEarly = () => {
    const { scene, ui } = state;
    if (scene) early = { scene: scene.id, ui, turn: call(scene).catch(() => null) };
  };
  async function arrive(scene: SceneInfo): Promise<TurnOut> {
    const ready = early?.scene === scene.id && early.ui === state.ui ? early.turn : null;
    early = null;
    return (await ready) ?? call(scene);
  }

  async function board(replay?: { turn: TurnOut; clip: Clip }): Promise<void> {
    const scene = state.scene;
    if (!scene) return;
    const id = begin();
    d.recorder.warm?.();
    set({
      screen: "street",
      mode: "boarding",
      turn: null,
      saying: null,
      ear: null,
      said: null,
      seen: [], cue: NO_CUE, back: [],
      best: null, bestDrop: 0, bestVoice: null, understood: [], got: [], spoken: [],
      quoted: 0,
      goal: d.goals?.[scene.id] ?? null, reached: null,
      prop: null,
      saved: 0,
      firstQuote: 0,
      playing: null,
      trouble: null,
      mic: "off",
      early: false,
      slips: [],
      unsure: [],
      doubts: [],
      cleared: [],
      computer: false,
      fresh: null,
      means: null,
      lesson: lessonFor(scene.id),
      slipLost: false,
    });
    voice = 0;
    began = Date.now();
    for (const src of d.react?.hums(scene.id) ?? []) d.speaker.fetch?.(src);
    d.ride?.save(null);
    try {
      if (replay) return await answer(id, replay.turn, replay.turn, replay.clip);
      const turn = await patient(id, arrive(scene), SLOW_MS);
      if (id !== flow) return;
      if (turn.day) {
        const row = previous(scene.id);
        saveRide(scene.id, { ...row, recentDays: [...(row?.recentDays ?? []), turn.day].slice(-4), words: row?.words ?? [] });
      }
      set({ turn, mode: "npc", understood: understoodIn(scene.id), firstQuote: turn.money.asked, quoted: turn.money.asked });
      await speak(id, turn.npc);
      if (id === flow) yourTurn();
    } catch (e) {
      if (id === flow) trouble(e, () => void board());
    }
  }

  /** The level of the player's first line of this ride. The next ones are compared with it. */
  let voice = 0;
  async function louder(clip: Clip): Promise<number | undefined> {
    const now = await loudness(clip.wav).catch(() => 0);
    if (!now) return undefined;
    voice ||= now;
    return Math.round((now / voice) * 100) / 100;
  }

  const turnFor = (before: TurnOut, clip: Clip, line: string | undefined, loud: number | undefined, signal: AbortSignal) =>
    d.net.turn({ session: before.session, audio: clip.wav, at: before.turn, ...(line ? { line } : {}), ...(loud ? { loud } : {}) }, signal);

  /** Sends what was said until now. A line that goes on after it is sent once more, and the server takes this one back. */
  function sendAhead(said: Promise<Clip>, line: string | undefined): Ahead {
    const before = state.turn!;
    const stop = new AbortController();
    nod();
    const answer = (async () => {
      const clip = await said;
      const loud = await louder(clip);
      stop.signal.throwIfAborted();
      const turn = await turnFor(before, clip, line, loud, stop.signal);
      if (turn.npc.audio && !stop.signal.aborted) d.speaker.fetch?.(turn.npc.audio);
      return { turn, clip };
    })();
    // A failure is no trouble: the whole line goes the normal way.
    return { answer: answer.catch(() => null), stop: () => stop.abort() };
  }

  async function sendLine(whole: Clip, line: string | undefined, loud?: number, sent?: Ahead | null): Promise<void> {
    const id = begin();
    const before = state.turn;
    if (!before) return;
    let clip = whole;
    set({ mic: "sending", trouble: null });
    try {
      const { signal } = abort!;
      signal.addEventListener("abort", () => sent?.stop());
      if (!sent) nod();
      const work = (async () => {
        const early = await sent?.answer;
        if (!early) return turnFor(before, whole, line, loud, signal);
        // The ear gave the places of the words in this clip.
        clip = { ...early.clip, ...(whole.early ? { early: true as const } : {}) };
        return early.turn;
      })();
      if (whole.spoke) void hum(id, work);
      const turn = await patient(id, work);
      if (id !== flow) return;
      await answer(id, before, turn, clip, line);
    } catch (e) {
      if (id !== flow) return;
      act("idle");
      if (e instanceof NetError && e.failure === "audio") set({ mic: "off", quiet: true });
      else trouble(e, () => void sendLine(clip, line, loud));
    }
  }

  /** He heard something else than our line. What it says is for the eyes, so nothing waits for it and a failure is no trouble. */
  async function tellMeaning({ session, heard, scene }: TurnOut): Promise<void> {
    if (!heard || heard.meaning || heard.wrong || state.ui === scene.lang) return;
    const { text } = heard;
    const { meaning } = await d.net.means({ session, text }).catch(() => ({ meaning: null }));
    if (meaning && state.turn?.heard?.text === text) set({ means: { text, meaning } });
  }

  async function answer(id: number, before: TurnOut, turn: TurnOut, clip: Clip, said?: string): Promise<void> {
    void tellMeaning(turn);
    const report = turn.ear && { ...turn.ear, words: askOnly(turn.ear.words, turn.ask?.word) };
    const offered = report && before.say.find((l) => sameLine(l.text, report.meant));
    const red = report ? firstRed(report.words) : -1;
    const asks = !!report && red >= 0 && inDoubt(report.words[red]!);
    const asked = before.say.find((l) => l.recall && recalls(l, state.seen) && sameLine(l.text, report?.meant ?? ""));
    const alone = asked && !clip.computer && !state.cue.given ? report?.words.find((w) => w.meant === asked.recall) : undefined;
    const found = alone?.verdict === "ok" && !alone.disputed ? alone : null;
    set({ seen: stillAsked(turn, [...state.seen, ...(report?.words.map((w) => w.meant) ?? [])]) });
    set({
      turn,
      // The next lines can be fewer, and the old place would show none.
      hint: hintAt(turn),
      said: found && report ? { report, fixed: [], remembered: found.meantRoman } : null,
      mic: "off",
      mode: "settling",
      saying: null,
      prop: turn.misheard?.prop ?? null,
      ear: report
        ? { report, clip, line: offered, open: red, takes: {}, spans: report.words.map((w) => [w.start, w.end]), fixed: [], tries: 0 }
        : null,
    });
    const own = turn.heard && { id: "own", text: turn.heard.text, roman: turn.heard.roman, meaning: turn.heard.meaning ?? "" };
    const line = offered ?? before.say.find((l) => l.id === said) ?? own;
    if (clip.live && !clip.computer && line && !wasRude(turn)) {
      set({ spoken: [...state.spoken, { line, understood: false, ...whyNot(line, report, turn) }] });
    }
    if (report) {
      const line = offered;
      remember(report, clip, line);
      if (alone && !(doubtful(alone) && isWon(state, alone.meant))) setBack({ word: alone.meant, roman: alone.meantRoman, right: !!found });
      // He understood it. That is all we know, and it is enough for the receipt.
      const how = heUnderstood(report, turn);
      const right = line && !clip.computer && how === "clear";
      const long = (l: Line | null | undefined) => (l ? wordsOf(l.text).length : 0);
      const price = turn.money.paid ?? turn.money.asked;
      const drop = price > 0 ? Math.max(0, before.money.asked - price) : 0;
      // Only a microphone can add a line. Keep the offered wording and model audio link, never the transcript.
      const understood = right && clip.live && line.meaning && (line.audio || line.slow)
        ? [line, ...state.understood.filter((l) => !sameLine(l.text, line.text))]
        : state.understood;
      const best = state.best && priceIn(state.best), now = line && priceIn(line);
      // "One fifty" is half English: a price in the words of the street is the line to keep, whatever each of them did to the fare.
      const leads = best === "english" && now === "street" ? true
        : best === "street" && now === "english" ? false
        : drop > state.bestDrop || (drop === state.bestDrop && long(line) >= long(state.best));
      set({
        understood,
        ...(right && leads ? { best: line, bestDrop: drop, bestVoice: drop && clip.live ? clip.wav : null } : {}),
      });
      if (how) credit();
    }
    // His voice comes from the server while the tiles are painted.
    if (turn.npc.audio) d.speaker.fetch?.(turn.npc.audio);
    const first = report?.words[0]?.verdict;
    if (clip.early && (first === "missing" || first === "unsure" || (!report && turn.mood === "confused"))) set({ early: true });
    if (turn.mood === "confused") act("confused");
    // He gets out at once, before the tiles are done. It takes him a moment to come close.
    if (isAngry(turn)) {
      act("angry");
      if (wasRude(turn)) d.buzz("slip");
      if (wasRude(turn) && !report) await d.wait(ANGRY_MS);
      if (id !== flow) return;
    }
    if (report && red >= 0) {
      // The player sees the word turn over, and he reacts to it.
      await d.wait(settleMs(report) - SETTLE.flip);
      if (id !== flow) return;
      if (!asks) d.buzz("slip");
    } else if (report?.words.every((w) => w.verdict === "ok" && !w.disputed)) {
      // Nothing to look at first, so he answers while the tiles are painted. "Good" is for a line where every word was clear.
      // A line with a word in the dark says nothing.
      void d.wait(settleMs(report)).then(() => id === flow && d.buzz("good"));
    }
    await reply(id, before, turn, red >= 0);
  }

  /** The character answers. Then the ride ends, or a word is open, or the player talks again. */
  async function reply(id: number, before: TurnOut, turn: TurnOut, review: boolean): Promise<void> {
    set({
      turn, mode: "npc", seen: stillAsked(turn, state.seen),
      quoted: turn.money.asked,
      firstQuote: state.firstQuote || (turn.stage === "talk" ? turn.money.asked : 0),
      saved: before.money.asked && turn.money.asked ? turn.money.asked - before.money.asked : 0,
    });
    creditTick();
    const as = isAngry(turn) ? "angry" : "talking";
    const calmed = turn.tone === "sorry" && owesSorry(before);
    if (calmed || turn.tone === "polite") {
      // He shows it first: a kind word landed.
      act(calmed ? "calmed" : "warm");
      await d.wait(WARM_MS);
      if (id !== flow) return;
    }
    const since = await speak(id, turn.npc, as);
    if (id === flow && (review || turn.stage !== "talk")) await readable(turn.npc, since);
    if (id !== flow) return;

    if (turn.stage !== "talk") {
      d.ride?.save(null);
      act(turn.stage === "won" ? "happy" : "leaving");
      set({ mode: "over" });
      await d.wait(turn.stage === "won" ? 900 : 1600);
      if (id !== flow) return;
      if (turn.stage === "won") d.buzz("good");
      const scene = turn.scene.id;
      const prior = previous(scene);
      const lines = { ...prior?.lines, [state.ui]: state.understood };
      saveRide(scene, { recentDays: turn.day ? prior?.recentDays ?? [turn.day] : [], words: comingBack(scene), lines });
      set({ screen: "receipt", again: null, quiet: false });
    } else if (review) {
      act(turn.mood === "confused" ? "confused" : "idle");
      set({ mode: "review" });
    } else {
      act(isAngry(turn) ? "angry" : (turn.mood ?? "idle"));
      await d.wait(500);
      if (id === flow) yourTurn();
    }
  }

  async function talkLine(): Promise<void> {
    const id = begin();
    const line = state.turn?.say[state.hint]?.id;
    let left = AHEAD;
    const more = () => {
      ahead?.stop();
      ahead = null;
    };
    try {
      const clip = await listen(id, {
        onPause: (said) => {
          if (id === flow && left-- > 0) ahead = sendAhead(said, line);
        },
        onMore: () => id === flow && more(),
      });
      if (!clip) return;
      d.buzz("stop");
      if (!clip.spoke) {
        act("idle");
        return set({ mic: "off", quiet: true });
      }
      const loud = await louder(clip);
      if (id !== flow) return;
      const sent = ahead;
      ahead = null;
      await sendLine(clip, line, loud, sent);
    } catch (e) {
      if (id === flow) trouble(e, () => void talkLine());
    }
  }

  /** Where the line with the word of the front page is. A sorry that is owed comes first. */
  const lessonAt = (turn: TurnOut | null) => (owesSorry(turn) ? 0 : Math.max(0, turn?.say.findIndex((l) => holds(l.text, state.lesson)) ?? 0));
  /** After the hello comes a short line. A long one with the word waits under "Choose a reply". */
  const hintAt = (turn: TurnOut | null) => {
    // He asks for the price and for nothing else, and that line is the first one.
    if (turn?.askPrice && !owesSorry(turn)) return 0;
    if (turn && justReached(state)) return takeOrBid(turn.say)[0] ?? 0;
    const back = owesSorry(turn) ? -1 : (turn?.say.findIndex((l) => recalls(l, state.seen)) ?? -1);
    if (back >= 0) return back;
    const at = lessonAt(turn), words = (i: number) => wordsOf(turn?.say[i]?.text ?? "").length;
    // The server puts a long bid at the end, after the three short answers.
    return !state.lesson?.returning && (turn?.turn === 1 || at > 2) && words(at) > SHORT_LINE && words(0) <= SHORT_LINE ? 0 : at;
  };
  const lessonFor = (scene: string) => {
    const lesson = d.load<Lesson>("lesson");
    return lesson?.scene === scene ? lesson : null;
  };

  /** Slips are kept for the end of the ride. A word that is right in a later line is fixed. */
  function remember(report: EarReport, clip: Clip, line: Line | undefined) {
    if (report.words.some((w) => w.meant === state.lesson?.word && w.verdict !== "missing")) {
      if (!state.lesson?.returning) d.save("lesson", null);
      set({ lesson: null });
    }
    if (state.turn?.day) {
      const row = previous(state.turn.scene.id);
      if (row) saveRide(state.turn.scene.id, {
        ...row, words: row.words.filter((w) => !report.words.some((r) => r.meant === w.word && r.verdict !== "missing")),
      });
    }
    const slips = [...state.slips];
    let { unsure, doubts, cleared } = state;
    for (const word of report.words) {
      if (doubtful(word) && isWon(state, word.meant)) continue;
      const was = state.back.some((w) => w.word === word.meant);
      if (doubtful(word) || (was && word.verdict !== "missing")) setBack({ word: word.meant, roman: word.meantRoman, right: word.verdict === "ok" && !word.disputed });
      if (word.verdict !== "missing") unsure = unsure.filter((w) => w.word !== word.meant);
      if (word.verdict === "unsure") unsure = [...unsure, { word: word.meant, roman: word.meantRoman }];
      const piece: Piece = { clip, span: [word.start, word.end] };
      if (word.verdict !== "missing") doubts = doubts.filter((s) => s.word.meant !== word.meant);
      if (word.verdict === "unsure" || inDoubt(word)) doubts = [...doubts, { word, report, lang: report.lang, before: piece, fixed: false, open: true, line }];
      const i = slips.findIndex((s) => s.word.meant === word.meant);
      if (word.verdict === "slip" && !inDoubt(word)) {
        cleared = cleared.filter((s) => s.word.meant !== word.meant);
        const slip = { word, report, lang: report.lang, before: piece, fixed: false, line };
        if (i < 0) slips.push(slip);
        // It was right, and now it slipped again: the last try counts.
        else if (slips[i]!.fixed) slips[i] = slip;
      }
      // A whole line that has it right says more than the word alone, so it takes that place. A computer voice wins nothing back.
      else if (word.verdict === "ok" && !word.disputed && slips[i] && !clip.computer && (!slips[i].fixed || (clip.live && !slips[i].now?.line)))
        slips[i] = { ...slips[i], now: { ...piece, ...lineIn(report) }, fixed: true };
    }
    set({ slips, unsure, doubts, cleared });
  }
  const setBack = (now: Back) => {
    const missed = !now.right || state.back.some((w) => w.word === now.word && w.missed);
    set({ back: [...state.back.filter((w) => w.word !== now.word), { ...now, missed }] });
  };
  /** The word was said once more, alone or in another sentence, and it was right. */
  const wonBack = (meant: string) => {
    const { back, unsure, turn } = state, lost = notSure(state).find((w) => w.word === meant);
    const others = <T extends { word: string }>(all: T[]) => all.filter((w) => w.word !== meant);
    set({
      back: back.some((w) => w.word === meant) ? back.map((w) => (w.word === meant ? { ...w, right: true } : w)) : lost ? [...back, { ...lost, right: true, missed: true }] : back,
      unsure: others(unsure), ...(turn?.notSure && { turn: { ...turn, notSure: others(turn.notSure) } }),
    });
  };
  const mend = (meant: string, clip: Clip) => {
    wonBack(meant);
    set({ slips: state.slips.map((s) => (s.word.meant === meant ? { ...s, now: { clip }, fixed: true } : s)) });
    keepOpen();
  };

  /** The first slip gives the aim, and each try after it can move it. */
  const aimed = (ear: Ear, at: number, heard: EarWord) => ({ ...ear.aims, [at]: nextAim(ear.aims?.[at] ?? nextAim(undefined, ear.report.words[at]!), heard) });
  const patchEar = (next: Partial<Ear>) => state.ear && set({ ear: { ...state.ear, ...next } });

  async function sendWord(clip: Clip, at: number): Promise<void> {
    const id = begin();
    const ear = state.ear;
    const word = ear?.report.words[at];
    if (!ear || !word || !state.turn) return;
    set({ mic: "sending", trouble: null });
    try {
      const heard = await patient(
        id,
        d.net.drill({ session: state.turn.session, word: word.meant, audio: clip.wav }, abort!.signal),
      );
      if (id !== flow) return;
      const { money, local, sarvam: _, asked: __, turn, ...rest } = heard;
      const answer: EarWord = { ...rest, listens: rest.listens ?? [] };
      // Keep the slow sound of the first answer, when the second one has none.
      const good = heard.verdict === "ok";
      const soft = canMishear(ear.report) && !good;
      const next: EarWord = { ...(!inDoubt(word) && (soft || inDoubt(answer)) ? leftOpen(answer) : answer), ...((heard.audio ?? word.audio) ? { audio: heard.audio ?? word.audio } : {}) };
      if (inDoubt(word)) return await decided(id, ear, at, next, clip, heard);
      const words = ear.report.words.map((w, i) => (i === at ? next : w));
      const fixed = good && !ear.fixed.includes(at) ? [...ear.fixed, at] : ear.fixed;
      set({ mic: "off" });
      patchEar({
        report: { ...ear.report, words },
        takes: { ...ear.takes, [at]: clip },
        aims: aimed(ear, at, next),
        fixed,
        tries: ear.tries + 1,
        phrase: undefined,
      });
      act(good ? "happy" : "idle");
      // Where the ear itself can be wrong, a try that does not pass has no buzz and no red. The second one closes the word.
      if (soft) return void (ear.tries + 1 >= OPEN_TRIES && closeWord());
      d.buzz(good ? "good" : "slip");
      if (!good) return;
      const slip = state.slips.find((s) => s.word.meant === word.meant)?.word ?? word;
      // The street heard the word, so the ride goes on. The player has not said it yet, so it stays open for the end.
      if (!clip.computer) {
        keep(slip, ear.report.lang);
        mend(word.meant, clip);
      }
      if (state.prop) set({ prop: null });
      // He hears the word now, so his line has it too.
      const { heard: his } = state.turn!, old = his?.wrong;
      if (his && old && (old.text === slip.heard || old.text === word.heard)) {
        const { wrong: _, ...line } = his;
        set({ turn: { ...state.turn!, heard: { ...line, text: line.text.replace(old.text, word.meant), roman: line.roman.replace(old.roman, word.meantRoman) } } });
      }
      // The word lands, and the price moves with it.
      charge(money, local);
      const more = firstRed(words);
      if (more < 0) return;
      await d.wait(1500);
      if (id === flow) patchEar({ open: more, tries: 0 });
    } catch (e) {
      if (id !== flow) return;
      if (e instanceof NetError && e.failure === "audio") set({ mic: "off", quiet: true });
      else trouble(e, () => void sendWord(clip, at));
    }
  }

  /** The word is on the list of words that nobody could tell, and not on the list of slips. */
  function setAside(word: EarWord) {
    const slip = state.slips.find((s) => s.word.meant === word.meant);
    set({
      ...(slip && { doubts: [...state.doubts.filter((s) => s.word.meant !== word.meant), { ...slip, open: true }] }),
      slips: state.slips.filter((s) => s.word.meant !== word.meant),
      unsure: [...state.unsure.filter((w) => w.word !== word.meant), { word: word.meant, roman: word.meantRoman }],
    });
  }
  /** The open word, when it had a try that did not pass and the ear can be the reason. */
  const triedInVain = () => {
    const { ear, mode } = state;
    const word = ear?.report.words[ear.open];
    return mode === "review" && ear && word?.verdict === "unsure" && ear.tries > 0 && canMishear(ear.report) ? word : null;
  };
  /** It stays open: not right, and no slip. */
  function closeWord() {
    const word = triedInVain();
    if (!word) return;
    setAside(word);
    set({ prop: null });
    patchEar({ dropped: true });
  }

  function charge(money: Money | undefined, local: number | undefined) {
    if (!money || !state.turn) return;
    const less = money.asked - state.turn.money.asked;
    set({ turn: { ...state.turn, money, local: local ?? state.turn.local }, ...(less ? { saved: less } : {}) });
  }

  /** The one more try of a word in doubt. Only a slip that comes back here is a slip, for the price and for the end card. */
  async function decided(id: number, ear: Ear, at: number, heard: EarWord, clip: Clip | null, { money, local, turn }: Partial<DrillOut>) {
    const before = state.turn!;
    const { word, end } = decide(heard);
    const report = { ...ear.report, words: ear.report.words.map((w, i) => (i === at ? word : w)) };
    // The character waited for this word: the tiles show what it was, and then comes the answer.
    set({ mic: "off", ...(turn ? { mode: "settling", saying: null } : {}) });
    patchEar({ report, ...(clip ? { takes: { ...ear.takes, [at]: clip }, aims: aimed(ear, at, word) } : {}), dropped: end === "open" });
    if (end === "slip") {
      const slip = { word, report, lang: report.lang, before: { clip: clip! }, fixed: false };
      set({ slips: [...state.slips.filter((s) => s.word.meant !== word.meant), slip] });
      act("confused");
      d.buzz("slip");
    } else {
      set({ prop: null });
      act(end === "right" ? "happy" : "idle");
      if (end === "right" && clip) d.buzz("good");
      if (end === "right" && clip && !clip.computer) {
        // The first take, as the street heard it, and the try that was right.
        const once = { word: ear.report.words[at]!, report: ear.report, lang: report.lang, before: { clip: ear.clip, span: ear.spans[at] }, now: { clip }, fixed: true };
        wonBack(word.meant);
        set({ cleared: [...state.cleared.filter((s) => s.word.meant !== word.meant), once] });
      }
    }
    if (!turn) return charge(money, local);
    // They said something new, and he answers that: the question about the word is over, so its tiles go.
    if (end === "open" && turn.heard) set({ ear: null });
    else await d.wait(DECIDED_MS);
    if (id === flow) await reply(id, before, turn, end === "slip");
  }

  /** No second try: the word does not count, and the character answers the line that waited. */
  async function skipWord(): Promise<void> {
    const id = begin();
    const { ear, turn } = state;
    const at = ear?.open ?? -1;
    const word = ear?.report.words[at];
    if (!ear || !turn || !word) return;
    set({ mic: "sending", trouble: null });
    try {
      const next = turn.misheard ? await patient(id, d.net.carryOn({ session: turn.session }, abort!.signal)) : undefined;
      if (id === flow) await decided(id, ear, at, word, null, next ? { turn: next } : {});
    } catch (e) {
      if (id === flow) trouble(e, () => void skipWord());
    }
  }
  const asking = () => !!state.ear && state.ear.report.words.some(inDoubt);

  function keep(word: EarWord, lang: Lang) {
    const sound: FixedSound = {
      kind: word.slip?.kind ?? "other",
      meant: word.meant,
      roman: word.meantRoman,
      lang,
    };
    const sounds = [sound, ...state.sounds.filter((s) => s.meant !== sound.meant || s.lang !== lang)].slice(0, 200);
    set({ sounds });
    d.save("sounds", sounds);
  }

  async function talkWord(): Promise<void> {
    const at = state.ear?.open ?? -1;
    if (at < 0) return;
    const id = begin();
    try {
      const clip = await listen(id, { endpoint: WORD });
      if (!clip) return;
      d.buzz("stop");
      if (!clip.spoke) {
        if (asking()) return void skipWord();
        act("idle");
        return set({ mic: "off", quiet: true });
      }
      await sendWord(clip, at);
    } catch (e) {
      if (id === flow) trouble(e, () => void talkWord());
    }
  }

  /** A whole phrase can give the ear context. It never repeats a bid or changes the verdict on the ride. */
  async function retryPhrase(file?: Blob) {
    const { ear, mic } = state;
    if (state.mode !== "review" || !ear || !canRetryPhrase(ear)) return;
    if (mic === "listening" && ear.phrase) return d.recorder.finish();
    if (mic !== "off" || (ear.phrase?.at === ear.open && ear.phrase.end)) return;
    const id = begin(), at = ear.open;
    const { meant: text, lang, words } = ear.report;
    d.speaker.unlock();
    patchEar({ phrase: { at } });
    try {
      if (file) set({ mic: "sending", badFile: false, quiet: false, trouble: null });
      const clip = file ? await d.clipOf(file).catch(() => null) : await listen(id, { endpoint: LINE });
      if (id !== flow) return;
      act("idle");
      if (!clip?.spoke) {
        patchEar({ phrase: undefined });
        return set({ mic: "off", quiet: !!clip, badFile: !clip });
      }
      set({ mic: "sending" });
      const report = await patient(id, d.net.ear({ audio: clip.wav, text, lang, ui: state.ui }, abort!.signal));
      if (id !== flow) return;
      const target = words[at]!.meant;
      const end = report.words[at]?.meant === target && report.words.every((w) => w.verdict === "ok")
        && report.words.length === words.length ? "right" : "unsure";
      patchEar({ phrase: { at, end } });
      set({ mic: "off" });
    } catch (e) {
      if (id !== flow) return;
      patchEar({ phrase: undefined });
      trouble(e, () => void retryPhrase(file));
    }
  }

  /** At the end of the ride, one slip once more. The ride is over, so the ear alone answers. */
  async function sendAgain(clip: Clip, meant: string): Promise<void> {
    const id = begin();
    const slip = state.slips.find((s) => s.word.meant === meant);
    if (!slip) return;
    set({ mic: "sending", trouble: null });
    try {
      const report = await patient(id, d.net.ear({ audio: clip.wav, text: meant, lang: slip.lang, ui: state.ui }, abort!.signal));
      if (id !== flow) return;
      const good = report.words.length > 0 && report.words.every((w) => w.verdict === "ok");
      const soft = canMishear(slip.report);
      act(good ? "happy" : "idle");
      if (!good) {
        const misses = (slip.misses ?? 0) + 1;
        // An empty answer gives us a recording but no word. Never label it with the previous try.
        const attempt = report.words.find((w) => w.meant === meant);
        const miss = { clip, word: attempt ?? leftOpen({ ...slip.word, heard: "", heardRoman: "" }) };
        if (!soft) d.buzz("slip");
        set({
          mic: "off",
          again: soft ? "compare" : misses >= LATER_TRIES ? "later" : "not yet",
          slips: state.slips.map((s) => (s.word.meant === meant ? { ...s, miss, misses } : s)),
        });
        return void (soft && misses >= OPEN_TRIES && closeSlip(meant));
      }
      d.buzz("good");
      set({ mic: "off", again: "right" });
      keep(slip.word, slip.lang);
      mend(meant, clip);
    } catch (e) {
      if (id !== flow) return;
      if (e instanceof NetError && e.failure === "audio") set({ mic: "off", quiet: true });
      else trouble(e, () => void sendAgain(clip, meant));
    }
  }

  /** At the end of the ride: the word stays open. */
  function closeSlip(meant: string) {
    const slip = state.slips.find((s) => s.word.meant === meant);
    if (!slip) return;
    setAside(slip.word);
    keepOpen();
    set({ again: "open" });
  }

  async function talkAgain(meant: string): Promise<void> {
    d.speaker.unlock();
    if (state.mic === "listening") return d.recorder.finish();
    if (state.mic !== "off") return;
    const id = begin();
    try {
      const clip = await listen(id, { endpoint: WORD });
      if (!clip) return;
      d.buzz("stop");
      if (!clip.spoke) return set({ mic: "off", quiet: true });
      await sendAgain(clip, meant);
    } catch (e) {
      if (id === flow) trouble(e, () => void talkAgain(meant));
    }
  }

  const patchFresh = (next: Partial<Fresh>) => {
    if (state.fresh) set({ fresh: { ...state.fresh, ...next } });
  };

  /** The new sentence. The ear hears all of it, and only the word that slipped counts. */
  async function sendFresh(clip: Clip): Promise<void> {
    const id = begin();
    const { fresh } = state;
    if (!fresh || freshOver(fresh)) return;
    const { slip, line } = fresh;
    set({ mic: "sending", trouble: null });
    try {
      const report = await patient(id, d.net.ear({ audio: clip.wav, text: line.text, lang: slip.lang, ui: state.ui }, abort!.signal));
      if (id !== flow) return;
      const { end, word } = judgeFresh(report, slip.word.meant);
      act(end === "right" ? "happy" : "idle");
      if (!("before" in slip) && word && (end === "right" || end === "near")) {
        // Only the guarded ear can make this decision. A failed save must not repeat a paid listen.
        const { lang } = slip;
        const { meant, heard } = slip.word;
        const saved = await practice.practiseResult(end === "right" ? { right: [{ lang, meant }] } : { slips: [asSlip(word, lang)] }).catch(() => null);
        if (id !== flow) return;
        const days = saved?.find((s) => s.lang === lang && s.meant === meant && s.heard === heard)?.days;
        patchFresh({ unsaved: days === undefined, ...(days !== undefined && { days }) });
      }
      if (end !== "right" || !word) {
        if (end === "near") d.buzz("slip");
        if (end === "near" && word && !("before" in slip)) void d.takes?.slipped({ word, lang: slip.lang, before: { clip, span: [word.start, word.end] } }, true);
        set({ mic: "off" });
        return patchFresh({ end, tries: fresh.tries + 1, near: end === "near" && word ? { word, report } : undefined });
      }
      d.buzz("good");
      const now: Piece = { clip, ...(word.end > word.start ? { span: [word.start, word.end] as [number, number] } : {}) };
      const doubt = "before" in slip && slip.open ? slip : null;
      wonBack(slip.word.meant);
      if (!doubt) keep("before" in slip ? slip.word : word, slip.lang);
      if (doubt) {
        // It is clear now, so the end does not say any more that nobody could tell: see `wonBack`.
        set({ mic: "off" });
      } else if ("before" in slip) {
        set({ mic: "off", slips: state.slips.map((s) => (s.word.meant === slip.word.meant && !s.fixed ? { ...s, now: { ...now, ...lineIn(report) }, fixed: true } : s)) });
      } else set({ mic: "off" });
      keepOpen();
      patchFresh({ end, now, near: undefined });
      if (!("before" in slip)) void d.takes?.right({ lang: slip.lang, meant: slip.word.meant }, now);
    } catch (e) {
      if (id !== flow) return;
      if (e instanceof NetError && e.failure === "audio") set({ mic: "off", quiet: true });
      else trouble(e, () => void sendFresh(clip));
    }
  }

  async function talkFresh(): Promise<void> {
    d.speaker.unlock();
    if (state.mic === "listening") return d.recorder.finish();
    if (state.mic !== "off" || !state.fresh || freshOver(state.fresh)) return;
    const id = begin();
    try {
      const clip = await listen(id);
      if (!clip) return;
      d.buzz("stop");
      if (!clip.spoke) return set({ mic: "off", quiet: true });
      await sendFresh(clip);
    } catch (e) {
      if (id === flow) trouble(e, () => void talkFresh());
    }
  }

  /** The sentence in the voice of the character, or the word as it was in the ride and as it is now. */
  async function playFresh(what: "line" | "before" | "now"): Promise<void> {
    const { fresh } = state;
    if (!fresh || state.mic !== "off") return;
    if (what === "before") return "before" in fresh.slip ? playSlip(fresh.slip, "before") : playThen(fresh);
    const name = `fresh ${what}`;
    if (state.playing === name) return d.speaker.stop();
    if (what === "line") {
      const src = fresh.line.audio ?? fresh.line.slow;
      if (src) await sound(flow, name, src, { onLevel: d.onMouth });
    } else if (fresh.now) await playPiece(name, fresh.now);
  }

  /** The try of an earlier day. The first time, the one of today comes right after it. */
  async function playThen({ then, now, both }: Fresh): Promise<void> {
    const name = "fresh then";
    if (state.playing === name) return d.speaker.stop();
    if (!then) return;
    const id = flow;
    const how = await sound(id, name, new Blob([then.missed.wav], { type: "audio/wav" }));
    if (both || !now || how !== "played" || id !== flow) return;
    patchFresh({ both: true });
    await d.wait(THEN_NOW_MS);
    if (id === flow && !state.playing) await playPiece("fresh now", now);
  }

  /** A recording does what the microphone does: it is the line, the red word, or the word at the end. */
  async function useFile(file: Blob, meant?: string): Promise<void> {
    if (state.mic !== "off") return;
    const { mode, screen } = state;
    const at = state.ear?.open ?? -1;
    if (screen === "street" && mode !== "yours" && mode !== "review") return;
    const line = state.turn?.say[state.hint]?.id;
    const id = begin();
    set({ mic: "sending", quiet: false, badFile: false, playing: null });
    const clip = await d.clipOf(file).catch(() => null);
    if (id !== flow) return;
    if (!clip) return set({ mic: "off", badFile: true });
    if (!clip.spoke) return set({ mic: "off", quiet: true });
    if (state.fresh?.open) return sendFresh(clip);
    if (screen === "receipt") return meant === undefined ? set({ mic: "off" }) : sendAgain(clip, meant);
    return mode === "review" ? sendWord(clip, at) : sendLine(clip, line);
  }

  /** A computer voice says the line on the sheet, out loud, and the street hears it like any other voice. */
  async function voiceLine(): Promise<void> {
    const line = state.turn?.say[state.hint];
    if (line && state.mode === "yours") await computerSays(line.audio ?? line.slow, (clip) => sendLine(clip, line.id));
  }
  /** The same for the one word that is open. */
  async function voiceWord(): Promise<void> {
    const at = state.ear?.open ?? -1;
    if (state.mode === "review") await computerSays(state.ear?.report.words[at]?.audio, (clip) => sendWord(clip, at));
  }
  async function computerSays(src: string | undefined, send: (clip: Clip) => Promise<void>): Promise<void> {
    if (!src || state.mic !== "off") return;
    d.speaker.unlock();
    const id = begin();
    set({ quiet: false, badFile: false });
    try {
      const clip = d.clipOf(src);
      clip.catch(() => {});
      await sound(id, "voice", src);
      const c = await clip;
      if (id !== flow) return;
      set({ computer: true });
      await send({ ...c, computer: true });
    } catch (e) {
      // A fetch that never got out is a TypeError: that is the network of the player and not our server.
      if (id === flow) trouble(new NetError(e instanceof TypeError ? "offline" : "server"), () => void computerSays(src, send));
    }
  }

  async function sayHello(): Promise<void> {
    const id = begin();
    set({ hello: "idle" });
    try {
      const clip = await listen(id, { endpoint: { silenceMs: 700, patienceMs: 5000, maxMs: 5000 } });
      if (!clip) return;
      if (clip.spoke) d.buzz("good");
      set({ mic: "off", hello: clip.spoke ? "heard" : "quiet" });
      if (!clip.spoke) return;
      await d.wait(HELLO_MS);
      if (id === flow) void board();
    } catch (e) {
      if (id === flow) trouble(e, () => void sayHello());
    }
  }

  async function lendVoice(): Promise<void> {
    const id = begin();
    try {
      const clip = await listen(id, { steady: true, endpoint: { silenceMs: 1e9, patienceMs: 1e9, maxMs: 12_000 } });
      if (!clip) return;
      if (!clip.spoke || clip.seconds < 8) return set({ mic: "off", quiet: true });
      d.buzz("good");
      set({ mic: "off", sample: clip, voice: "yes" });
    } catch (e) {
      if (id === flow) trouble(e, () => void lendVoice());
    }
  }

  /** The player gives up the riddle: the word is there, and it is not asked from memory again in this turn. */
  function showRecall(): void {
    const word = state.turn?.say[state.hint]?.recall;
    if (word && state.mic === "off") set({ seen: [...state.seen, word] });
  }

  const canInterrupt = () =>
    state.turn?.stage === "talk" && (!state.ear || firstRed(state.ear.report.words) < 0);

  /** One tap on the talk button. What it does depends on where the player is. */
  function talk(): void {
    d.speaker.unlock();
    if (state.mic === "listening") return d.recorder.finish();
    if (state.mic !== "off") return;
    if (state.screen === "mic") void sayHello();
    else if (state.screen === "lend") void lendVoice();
    else if (state.screen === "street") {
      if (state.mode === "review") void talkWord();
      // The player may answer before the character is done. Real people do.
      else if (state.mode === "yours" || (state.mode === "npc" && canInterrupt())) {
        if (state.mode === "npc") yourTurn(true);
        void talkLine();
      }
    }
  }

  /** Sound that the player asks for. It never moves the game. */
  async function listenTo(what: Heard): Promise<void> {
    if (state.mic !== "off" || state.mode === "npc" || state.mode === "settling") return;
    if (state.playing === what) return d.speaker.stop();
    const id = flow;
    const { turn, ear, saying } = state;
    if (what === "npc" && saying?.audio) {
      set({ tapToHear: false });
      act(isAngry(turn) ? "angry" : "talking");
      await sound(id, what, saying.audio, { onLevel: d.onMouth });
      if (id === flow && state.mic === "off") act("idle");
    }
    const line = turn?.say[state.hint];
    if (what === "hint" && line) {
      if (recalls(line, state.seen)) set({ cue: { ...state.cue, given: true } });
      if (line.slow ?? line.audio) await sound(id, what, (line.slow ?? line.audio)!);
    }
    const word = ear?.report.words[ear.open];
    if (!ear || !word || !turn) return;
    const take = ear.takes[ear.open];
    if (what === "yours" && take) await sound(id, what, take.wav);
    else if (what === "yours" || what === "before") {
      const [start, end] = ear.spans[ear.open] ?? [word.start, word.end];
      await sound(id, what, ear.clip.wav, { from: Math.max(0, start - PAD), to: end + PAD });
    }
    if (what === "right" && word.audio) await sound(id, what, word.audio);
    if (what === "own" && state.sample) {
      set({ playing: "own" });
      try {
        const blob = await d.net.voice({ session: turn.session, word: word.meant, sample: state.sample.wav });
        if (id === flow && state.playing === "own") await sound(id, what, blob);
      } catch {
        // The copy of the voice is an extra. The voice of the character is always there.
        if (id === flow && state.playing === "own") {
          set({ playing: null });
          if (word.audio) await sound(id, "right", word.audio);
        }
      }
    }
  }

  /** A slip at the end of the ride: as it was said, and as it is now. */
  async function playSlip(slip: RideSlip, what: "before" | "now" | "right" | "miss"): Promise<void> {
    if (state.mic !== "off") return;
    const name = pieceName(slip, what);
    if (state.playing === name) return d.speaker.stop();
    if (what === "right") {
      if (slip.word.audio) await sound(flow, name, slip.word.audio);
      return;
    }
    const piece = slip[what];
    if (piece) await playPiece(name, piece);
  }
  async function playPiece(name: string, piece: Piece): Promise<void> {
    const cut = piece.span && { from: Math.max(0, piece.span[0] - PAD), to: piece.span[1] + PAD };
    await sound(flow, name, piece.clip.wav, cut);
  }

  async function loadScenes(): Promise<void> {
    set({ trouble: null });
    try {
      // Asked with the scenes, so that nobody gives the microphone to a street that is closed.
      const [scenes, room] = await Promise.all([d.net.scenes(state.ui), d.net.open().catch(() => null)]);
      const id = state.scene?.id ?? d.load<string>("scene");
      const scene = scenes.find((s) => s.id === id) ?? scenes.find((s) => s.id === FIRST_SCENE) ?? scenes[0] ?? null;
      set({ scenes, scene, left: leftRide(scene) });
      if (room?.open === false && state.screen === "start")
        trouble(new NetError("budget", undefined, room.retryAfter, undefined, room.full), () => void loadScenes());
    } catch (e) {
      trouble(e, () => void loadScenes());
    }
  }

  /** Goes on where the ride was left: he says his last line once more, and the player answers. */
  async function takeUp(): Promise<void> {
    const ride = leftRide();
    const { scene } = state;
    if (!ride?.turn || !scene) return set({ left: null });
    d.speaker.unlock();
    leave("street", { ...ride, scene, mode: "npc", left: null, slips: [], doubts: [], cleared: [], hint: 0, saved: 0, lesson: lessonFor(scene.id), best: ride.best ?? null, bestDrop: ride.bestDrop ?? 0, bestVoice: null, understood: ride.understood ?? understoodIn(scene.id), got: ride.got ?? [], spoken: ride.spoken ?? (ride.got ?? []).map((line) => ({ line, understood: true })).reverse(), seen: ride.seen ?? [], back: ride.back ?? [], quoted: ride.quoted ?? ride.turn.money.asked, goal: d.goals?.[scene.id] ?? null, reached: ride.reached ?? null });
    began = ride.began;
    const id = flow;
    d.recorder.warm?.();
    await speak(id, ride.turn.npc, isAngry(ride.turn) ? "angry" : "talking");
    if (id === flow) yourTurn();
  }

  const leave = (screen: Screen, more: Partial<State> = {}) => {
    begin();
    d.onStreet("idle");
    set({
      screen,
      trouble: null,
      mic: "off",
      quiet: false,
      early: false,
      badFile: false,
      again: null,
      fresh: null,
      means: null,
      slow: false,
      playing: null,
      saying: null,
      ear: null,
      said: null,
      prop: null,
      turn: null,
      bestVoice: null,
      ...more,
    });
  };

  return {
    get: () => state,
    watch(w: () => void) {
      watchers.add(w);
      return () => void watchers.delete(w);
    },
    /** For the try-it box, which works outside a ride. */
    net: d.net,
    recorder: d.recorder,
    speaker: d.speaker,
    level: d.onLevel,
    loadScenes,
    takeUp,
    talk,
    listenTo,
    async setUi(lang: Lang) {
      d.save("ui", lang);
      await d.loadUi(lang);
      set({ ui: lang, left: null });
      void loadScenes();
    },
    pick(scene: SceneInfo) {
      d.save("scene", scene.id);
      set({ scene, left: leftRide(scene) });
    },
    /** From the first screen: check the microphone once, then go straight to the street. */
    go() {
      d.speaker.unlock();
      if (state.hello === "heard" || state.byFile) return void board();
      leave("mic", { hello: "idle" });
      callEarly();
      void sayHello();
    },
    /** From the ride link of the front page: no start page. A browser opens the microphone only in a tap, so a check waits for one. */
    comeIn() {
      if (state.screen !== "start" || !state.scene || state.trouble || state.left) return;
      if (state.hello === "heard") return void board();
      leave("mic", { hello: "idle" });
      callEarly();
    },
    /** No microphone, or no wish to talk here: the ride goes on with recordings. */
    withoutMic() {
      d.speaker.unlock();
      set({ byFile: true, trouble: null });
      if ((state.screen === "street" && state.turn) || state.fresh?.open) begin();
      else void board();
    },
    useFile,
    voiceLine,
    voiceWord,
    talkAgain,
    retryPhrase,
    /** "It sounds the same to me": the player's own ear decides, and the word stays open. */
    sameToMe(meant?: string) {
      if (state.mic !== "off") return;
      d.speaker.stop();
      if (meant === undefined) closeWord();
      else closeSlip(meant);
    },
    playSlip,
    async playUnderstood(index: number) {
      const line = spokenLines(state)[index]?.line;
      const src = line?.audio ?? line?.slow;
      if (!src || state.mic !== "off") return;
      const name = `understood ${index}`;
      if (state.playing === name) return d.speaker.stop();
      d.speaker.unlock();
      return sound(flow, name, src);
    },
    /** After a reload the recording is gone, so the street can say the line instead. */
    async playBest() {
      const src = state.bestVoice ?? state.best?.audio ?? state.best?.slow;
      if (!src || state.mic !== "off") return;
      if (state.playing === "best") return d.speaker.stop();
      await sound(flow, "best", src);
    },
    /** `key` holds the meaning when the player was asked for the word by it. The list of words shows the word itself. */
    async practise(key: SlipKey & { meantMeaning?: string | undefined }) {
      if (state.screen !== "start" || state.mic !== "off") return;
      d.speaker.unlock();
      const id = begin();
      set({ mic: "sending", trouble: null });
      try {
        const room = await d.net.open();
        if (id !== flow) return;
        if (!room.open) throw new NetError("budget", undefined, room.retryAfter, undefined, room.full);
        const { line, lang, meant, heard, meantRoman, meantMeaning } = await practice.practise(key, state.ui);
        if (id !== flow) return;
        if (!line) throw new NetError("gone");
        const slip = { lang, word: { meant, heard, meantRoman: meantRoman ?? meant }, meaning: meantMeaning };
        leave("practice", { fresh: { slip, line, open: true, tries: 0, end: null, ...(!key.meantMeaning && { shown: true as const }) } });
        // Nobody waits for this one.
        void d.takes?.find({ lang, meant }).then((then) => then && state.fresh?.slip === slip && patchFresh({ then }));
      } catch (e) {
        if (id !== flow) return;
        const gone = e instanceof AccountError && (e.reason === "not_found" || e.reason === "session");
        const failure = e instanceof NetError ? e : new NetError(gone ? "gone" : e instanceof AccountError && e.reason === "offline" ? "offline" : "server");
        trouble(failure, () => void loadScenes());
      }
    },
    /** The offer after the ride: say the word in a new sentence. */
    openFresh() {
      const slip = freshOffer(state);
      const line = slip && lineOf(slip);
      if (!slip || !line || state.mic !== "off") return;
      begin();
      set({
        fresh: state.fresh ? { ...state.fresh, open: true } : { slip, line, open: true, tries: 0, end: null },
        again: null, quiet: false, badFile: false, trouble: null, playing: null,
      });
    },
    showFresh: () => patchFresh({ shown: true }),
    closeFresh() {
      begin();
      d.onLevel(0, 0);
      act("idle");
      set({ mic: "off", slow: false, quiet: false, badFile: false, trouble: null, playing: null });
      patchFresh({ open: false });
    },
    talkFresh,
    playFresh,
    /** From a red word: the player can lend the voice, and comes back to the same word. */
    askVoice() {
      begin();
      set({ screen: "lend", mic: "off", quiet: false, playing: null, trouble: null });
    },
    /** Back to the word. With a voice, the word is said in it at once. */
    leaveVoice(keep = true) {
      begin();
      set({ screen: "street", mic: "off", quiet: false, playing: null, trouble: null });
      if (!keep) set({ voice: "no", sample: null });
      else if (state.sample) void listenTo("own");
    },
    /** The player takes the yes back, or never gave it. */
    forgetVoice: () => set({ voice: "no", sample: null }),
    board: () => void board(),
    replay: (turn: TurnOut, clip: Clip) => void board({ turn, clip }),
    /** A recorded ride goes on from another place of its tapes. What was running stops. */
    goOn(next: Partial<State>) {
      begin();
      set({ mic: "off", hint: 0, saved: 0, playing: null, quiet: false, trouble: null, ...next });
    },
    /** The letters of the street, on or off. It is kept for the next ride. */
    setScript(script: boolean) {
      d.save("script", script);
      set({ script });
    },
    nextHint() {
      const n = state.turn?.say.length ?? 0;
      if (n > 1 && state.mic === "off") {
        d.speaker.stop();
        const order = [...new Set([hintAt(state.turn), lessonAt(state.turn), ...state.turn!.say.keys()])];
        set({ hint: order[(order.indexOf(state.hint) + 1) % n]!, quiet: false });
      }
    },
    /** One of the lines on the screen, by its place in `turn.say`. */
    pickHint(i: number) {
      if (!state.turn?.say[i] || state.mic !== "off" || state.mode !== "yours") return;
      d.speaker.stop();
      set({ hint: i, quiet: false });
    },
    /** A tap on the gap: one more sound of the word. */
    nextSound() {
      const line = state.turn?.say[state.hint];
      if (!line || !recalls(line, state.seen) || state.mic !== "off" || state.mode !== "yours") return;
      const cues = cuesOf(line), taps = state.cue.taps + 1;
      if (taps >= cues.length) return showRecall();
      // With one sound to go, nobody finds the word alone any more.
      set({ cue: { taps, given: state.cue.given || taps === cues.length - 1 } });
    },
    showRecall,
    openWord(i: number) {
      if (!state.ear || state.mic !== "off" || state.mode !== "review") return;
      d.speaker.stop();
      const vain = triedInVain();
      if (vain) setAside(vain);
      set({ quiet: false });
      patchEar({ open: i, tries: 0, dropped: false, phrase: undefined });
    },
    carryOn() {
      // The character waits for the word that was asked for. It hears that there will be no second try.
      if (asking() && state.turn?.misheard) return void skipWord();
      begin();
      set({ mic: "off", trouble: null });
      const vain = triedInVain();
      if (vain) setAside(vain);
      // A word that was closed can stand next to a red one. That one is next.
      const more = vain && state.ear?.dropped ? firstRed(state.ear.report.words) : -1;
      if (more >= 0) return patchEar({ open: more, tries: 0, dropped: false });
      yourTurn();
    },
    cancelTalk() {
      begin();
      d.onLevel(0, 0);
      act("idle");
      if (state.ear?.phrase && !state.ear.phrase.end) patchEar({ phrase: undefined });
      set({ mic: "off", slow: false, quiet: false });
    },
    dropTrouble() {
      set({ trouble: null });
    },
    /** A new start tries the microphone again: it may be there now. */
    home: () => leave("start", { byFile: false, rode: state.rode || state.turn !== null, left: leftRide() }),
  };
}

export type Game = ReturnType<typeof createGame>;
