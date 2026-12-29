import { warmWay } from "../net/near";
import workletUrl from "./capture.worklet.ts?worker&url";
import { createEndpoint, LINE, PAUSE_MS, type EndpointOptions } from "./endpoint";
import { audioRole } from "./session";
import { EAR_RATE, encodeWav, toEarRate } from "./wav";

export interface Clip {
  wav: Blob;
  seconds: number;
  /** False when nothing above the noise of the room was heard. Do not send such a clip. */
  spoke: boolean;
  /** The player talked before the microphone was open. */
  early?: true;
  /** With `onPause`: it was loud from the first moment, so the end can still show that the line began too early. */
  headstrong?: true;
  /** Milliseconds with a voice, or with a noise as loud as one. */
  voiced?: number;
  /** From the microphone of this app. A file or a computer voice can be anybody. */
  live?: true;
  /** The app let a computer voice say it. It moves the ride on, and it is never the progress of the player. */
  computer?: true;
}

export type MicProblem = "denied" | "nomic" | "micbusy" | "unsupported";

export class MicError extends Error {
  constructor(readonly problem: MicProblem) {
    super(problem);
  }
}

export interface RecordOptions {
  endpoint?: EndpointOptions;
  /** Keep going through silence, until `maxMs` or `finish()`. For the voice sample. */
  steady?: boolean;
  /** The microphone is open and samples arrive: now the player may talk. */
  onOpen?: () => void;
  /** The player stopped for a moment, and it can be the end: all that was said until now. The recording goes on. */
  onPause?: (clip: Promise<Clip>) => void;
  /** It was not the end: the player talks again. */
  onMore?: () => void;
  /** 0..1, shaped for the eye. Many times a second: do not put it in React state. */
  onLevel?: (level: number, ms: number) => void;
}

export interface Recorder {
  /** Resolves with the clip. Rejects with a MicError, or with an AbortError after `cancel()`. */
  record(o?: RecordOptions): Promise<Clip>;
  finish(): void;
  cancel(): void;
  /** For the start of a ride: then the first line does not wait for the network while the player already talks. */
  warm?(): void;
}

const problemOf = (e: unknown): MicProblem => {
  const name = e instanceof DOMException ? e.name : "";
  if (name === "NotAllowedError" || name === "SecurityError") return "denied";
  if (name === "NotSupportedError") return "unsupported";
  if (name === "NotFoundError" || name === "OverconstrainedError") return "nomic";
  return "micbusy";
};

/** A person reads the question of the browser, and an iPhone can ask it again before any line. */
const ASK_MS = 60_000;
/** The microphone was given. From here a start is quick, or it is broken. */
const START_MS = 10_000;
/** The samples stopped in the middle of a line: this much after its hard stop the line ends without them. */
const STALL_MS = 2500;
const free = (stream: MediaStream | null) => stream?.getTracks().forEach((t) => t.stop());

/** The question that the browser has no answer for yet. It stays open when the one who asked has left. */
let question: Promise<void> | null = null;
export const micAsked = () => question !== null;
const getMic = (audio: MediaStreamConstraints["audio"]) => {
  const asked = navigator.mediaDevices.getUserMedia({ audio });
  const mine = asked.then(() => {});
  const answered = () => {
    if (question === mine) question = null;
  };
  question = mine;
  mine.then(answered, answered);
  return asked;
};
let asks = 0;

/** Asks for the microphone and closes it again, before a line that costs money or counts.
 *  iOS refuses the microphone to a page that only plays sound, so the role comes first. It stays: the caller speaks next, or changes it.
 *  `join`: an open question is not asked a second time. Its answer counts here too. */
export async function askMic(join = false): Promise<void> {
  if (!navigator.mediaDevices?.getUserMedia) throw new MicError("unsupported");
  audioRole("play-and-record");
  const mine = ++asks;
  let clock: ReturnType<typeof setTimeout> | undefined;
  try {
    // Also a stream that comes too late is closed.
    const asked = (join && question) || getMic(true).then(free);
    await Promise.race([asked, new Promise((_, no) => (clock = setTimeout(() => no(new Error("late")), ASK_MS)))]);
  } catch (e) {
    if (mine === asks) audioRole("playback");
    throw new MicError(problemOf(e));
  } finally {
    clearTimeout(clock);
  }
}

/** `join`: a line waits for an open question, and the browser never has two of them. */
export function createRecorder({ join = false } = {}): Recorder {
  let end: ((how: "finish" | "cancel") => void) | null = null;

  async function record(o: RecordOptions = {}): Promise<Clip> {
    end?.("cancel");
    if (!navigator.mediaDevices?.getUserMedia) throw new MicError("unsupported");
    warmWay();

    let ended: "finish" | "cancel" | null = null;
    /** It did not start in time. */
    let stuck = false;
    let stream: MediaStream | null = null;
    let ctx: AudioContext | null = null;
    let wake: () => void = () => {};
    const over = new Promise<void>((r) => (wake = r));
    const mine = (how: "finish" | "cancel") => {
      ended ??= how;
      // At once, and not after a start that may never end.
      if (ended === "cancel") free(stream);
      wake();
    };
    end = mine;
    const late = () => {
      stuck = true;
      mine("cancel");
    };
    let clock = setTimeout(late, ASK_MS);
    const within = (ms: number, then: () => void) => {
      clearTimeout(clock);
      clock = setTimeout(then, ms);
    };

    const blocks: Float32Array[] = [];
    let ms = 0;
    let open = false;
    const limits = o.endpoint ?? LINE;
    const endpoint = createEndpoint(limits);
    let paused = false;

    const clip = async (rate: number, pause = false): Promise<Clip> => {
      const all = new Float32Array(blocks.reduce((n, b) => n + b.length, 0));
      let at = 0;
      for (const b of blocks) {
        all.set(b, at);
        at += b.length;
      }
      const { spoke, early, headstrong, voiced } = endpoint;
      return { wav: encodeWav(await toEarRate(all, rate)), seconds: all.length / rate, spoke, voiced, live: true, ...(early ? { early: true } : {}), ...(pause && headstrong ? { headstrong: true } : {}) };
    };

    const take = (block: Float32Array, rate: number) => {
      if (ended) return;
      if (!open) {
        open = true;
        within(limits.maxMs + STALL_MS, () => mine("finish"));
        o.onOpen?.();
      }
      blocks.push(block);
      let sum = 0;
      for (const s of block) sum += s * s;
      const rms = Math.sqrt(sum / block.length);
      const step = (block.length / rate) * 1000;
      ms += step;
      // -50 dB is empty, -14 dB is full.
      const db = 20 * Math.log10(rms + 1e-6);
      o.onLevel?.(Math.max(0, Math.min(1, (db + 50) / 36)), ms);
      const state = endpoint.push(rms, step);
      if (paused && state === "talking" && !endpoint.resting) {
        paused = false;
        o.onMore?.();
      } else if (!paused && o.onPause && endpoint.resting >= PAUSE_MS) {
        paused = true;
        o.onPause(clip(rate, true));
      }
      if (ms >= limits.maxMs || (!o.steady && (state === "done" || state === "nothing"))) mine("finish");
    };

    const setUp = async (stream: MediaStream, ctx: AudioContext) => {
      const source = ctx.createMediaStreamSource(stream);
      const mute = ctx.createGain();
      mute.gain.value = 0;
      mute.connect(ctx.destination);
      await ctx.resume();
      try {
        if (!ctx.audioWorklet) throw new Error("no worklet");
        await ctx.audioWorklet.addModule(workletUrl);
        if (ended) return;
        const node = new AudioWorkletNode(ctx, "capture", { numberOfOutputs: 1 });
        node.port.onmessage = (e: MessageEvent<Float32Array>) => take(e.data, ctx.sampleRate);
        source.connect(node).connect(mute);
      } catch {
        if (ended) return;
        const node = ctx.createScriptProcessor(2048, 1, 1);
        node.onaudioprocess = (e) => take(new Float32Array(e.inputBuffer.getChannelData(0)), ctx.sampleRate);
        source.connect(node).connect(mute);
      }
    };

    try {
      audioRole("play-and-record");
      // Noise removal and echo removal are made for calls. They smear the short bursts that tell L from LL.
      const ask = () => getMic({ channelCount: 1, echoCancellation: false, noiseSuppression: false, autoGainControl: true });
      const next = () => {
        if (ended) throw new DOMException("cancelled", "AbortError");
        within(ASK_MS, late);
        audioRole("play-and-record");
        return ask();
      };
      const asked = (join && question ? question.then(next) : ask()).then((got) => {
        stream = got;
        // It came after the end: nobody else would close it.
        if (ended) free(got);
        return got;
      });
      const got = await Promise.race([asked, over]).catch((e: unknown) => {
        throw ended ? e : new MicError(problemOf(e));
      });
      if (got && !ended) {
        within(START_MS, late);
        // A new context for each line: iOS changes the hardware rate when the microphone opens, and an old context
        // would then play and record at the wrong speed.
        ctx = new AudioContext();
        // A call or another app can take the microphone away.
        got.getAudioTracks()[0]?.addEventListener("ended", () => mine(blocks.length ? "finish" : "cancel"));
        await Promise.race([setUp(got, ctx), over]);
        await over;
      }
    } finally {
      ended ??= "cancel";
      clearTimeout(clock);
      free(stream);
      // A newer line has the microphone already.
      if (end === mine) {
        end = null;
        audioRole("playback");
      }
      void ctx?.close().catch(() => {});
    }
    if (stuck) throw new MicError("micbusy");
    if ((ended as string | null) === "cancel") throw new DOMException("cancelled", "AbortError");
    return clip(ctx?.sampleRate ?? EAR_RATE);
  }

  return { record, finish: () => end?.("finish"), cancel: () => end?.("cancel"), warm: () => void fetch(workletUrl).catch(() => {}) };
}
