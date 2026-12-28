import { FILE_SECONDS, lastQuiet, speechIn } from "../audio/file";
import type { Clip } from "../audio/recorder";
import { EAR_RATE, encodeWav } from "../audio/wav";
import type { Said } from "./line";
import type { Tongue } from "./tongues";

export type Help = Tongue["lines"][number];
export interface Take {
  line: Help;
  text: string;
  clip: Clip;
}

const clean = (s: string) => s.normalize("NFC").replace(/[\p{P}\s]+/gu, " ").trim();

/** Only known phrases. A right turn, a question about the temple or a request to repeat
 *  must never be compared against the instruction to turn left. */
export function match(text: string, tongue: Tongue) {
  // Common spellings of the same instruction. Do not guess from a single keyword.
  const said = clean(text).replace("बाएं", "बाएँ").replace("मन्दिर", "मंदिर").replace("मुड़िये", "मुड़िए")
    .replace("हूं", "हूँ").replace("கோவில்", "கோயில்");
  const place = tongue.lines[0]!;
  const turn = tongue.lines[1]!;
  const left = tongue.ways.left;
  const short = turn.own.slice(turn.own.indexOf(left));
  if (said === clean(turn.own) || said === clean(short) || said === left) return { line: turn, text: said };
  // In the Kannada call the passenger says the longer form of "near".
  if (tongue.lang === "kn-IN" && said === turn.own.replace("ಹತ್ರ", "ಹತ್ತಿರ")) return { line: turn, text: said };
  if (said === clean(place.own) || said === tongue.boards.bakery) return { line: place, text: said };
  return null;
}

const MAX = EAR_RATE * FILE_SECONDS.line;
/** People answer before he is quite done. This much from before their turn can hold the first sound of their line. */
const EARLY = EAR_RATE * 0.8;
const join = (blocks: Uint8Array[]) => {
  const bytes = new Uint8Array(blocks.reduce((n, b) => n + b.length, 0));
  blocks.reduce((at, b) => (bytes.set(b, at), at + b.length), 0);
  return bytes;
};
const samplesOf = (bytes: Uint8Array) => Float32Array.from(new Int16Array(bytes.buffer), (s) => s / 32768);

/** One call, in memory. Only microphone PCM while Manju is listening. His next
 *  audio can start before the passenger's transcript arrives, so keep the last
 *  window until that transcript or the start of the next listening window. */
export class CallTurns {
  private recent: (Take | null)[] = [];
  private listening = false;
  private blocks: Uint8Array[] = [];
  private size = 0;
  private before: Uint8Array[] = [];

  clear() {
    this.recent = [];
    this.before = [];
    this.listening = false;
    this.reset();
  }

  private reset() {
    this.blocks = [];
    this.size = 0;
  }

  turn(who: Said["who"]) {
    if (who === "you" && !this.listening) this.early();
    if (who !== "you" && this.listening) this.before = [];
    this.listening = who === "you";
  }

  /** Begins the turn with what was said just before it. Only from a quiet moment on: a sound that runs through can be Manju himself. */
  private early() {
    this.reset();
    const whole = join(this.before);
    const from = lastQuiet(samplesOf(whole));
    if (from !== null) {
      this.blocks = [whole.slice(2 * from)];
      this.size = whole.length - 2 * from;
    }
    this.before = [];
  }

  input(bytes: Uint8Array) {
    if (!this.listening) {
      this.before.push(bytes.slice(-2 * EARLY));
      let size = this.before.reduce((n, b) => n + b.length, 0);
      while (size - this.before[0]!.length >= 2 * EARLY) size -= this.before.shift()!.length;
      return;
    }
    // Keep the tail when someone waits a long time before answering.
    const part = bytes.slice(-2 * MAX);
    this.blocks.push(part);
    this.size += part.length;
    while (this.size > 2 * MAX) this.size -= this.blocks.shift()!.length;
  }

  said(text: string, tongue: Tongue) {
    const phrase = match(text, tongue);
    const clip = phrase && this.clip();
    this.reset();
    this.recent.unshift(phrase && clip ? { ...phrase, clip } : null);
    this.recent.length = Math.min(this.recent.length, 6);
  }

  private clip(): Clip | null {
    const samples = samplesOf(join(this.blocks));
    const speech = speechIn(samples);
    if (!speech) return null;
    const voice = samples.subarray(...speech);
    if (voice.length < EAR_RATE * 0.2) return null;
    return { wav: encodeWav(voice), seconds: voice.length / EAR_RATE, spoke: true, live: true };
  }

  /** A direction first, then the bakery. On a tie use the latest try. */
  best(): Take | null {
    return this.recent.find((take) => take?.line.means === "manju.line2") ?? this.recent.find(Boolean) ?? null;
  }
}
