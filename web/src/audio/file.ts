import type { Clip } from "./recorder";
import { EAR_RATE, encodeWav, toEarRate } from "./wav";

/** What the edge takes: a line in the game, and a line or a passage at /v1/ear. */
export const FILE_SECONDS = { line: 12, ear: 30 };

/** 25 MB is more than an hour of a voice message. A film would only fill the memory of the phone. */
const MAX_BYTES = 25e6;
const BLOCK = EAR_RATE / 50;
/** The same whisper that the microphone lets through. */
const MIN_LEVEL = 0.012;

/** Where the talking starts and stops, with a little room on each side. Null when it is quiet all the way. */
const loud = (block: Float32Array) => {
  let sum = 0;
  for (const s of block) sum += s * s;
  return Math.sqrt(sum / block.length) >= MIN_LEVEL;
};

/** Where the last quiet before the end begins. Null: it is loud all the way, so nobody can say where a voice began. */
export function lastQuiet(samples: Float32Array): number | null {
  let from: number | null = null;
  for (let end = samples.length; end >= BLOCK; end -= BLOCK) {
    if (!loud(samples.subarray(end - BLOCK, end))) from = end - BLOCK;
    else if (from !== null) break;
  }
  return from;
}

export function speechIn(samples: Float32Array): [from: number, to: number] | null {
  let first = -1;
  let last = -1;
  for (let at = 0; at < samples.length; at += BLOCK) {
    const block = samples.subarray(at, at + BLOCK);
    if (!loud(block)) continue;
    if (first < 0) first = at;
    last = at + block.length;
  }
  return first < 0 ? null : [Math.max(0, first - EAR_RATE / 4), Math.min(samples.length, last + EAR_RATE / 3)];
}

/** Any sound file that the browser can open, as the microphone would give it: the quiet ends go, and what is too long
 *  is cut. Rejects when it is not a sound file. */
export async function clipFromFile(file: Blob, maxSeconds: number): Promise<Clip & { cut: boolean }> {
  if (file.size > MAX_BYTES) throw new Error("file too big");
  const audio = await new OfflineAudioContext(1, 1, 48_000).decodeAudioData(await file.arrayBuffer());
  const mixed = new Float32Array(audio.length);
  for (let c = 0; c < audio.numberOfChannels; c++) {
    const channel = audio.getChannelData(c);
    for (let i = 0; i < mixed.length; i++) mixed[i]! += channel[i]! / audio.numberOfChannels;
  }
  const all = await toEarRate(mixed, audio.sampleRate);
  const speech = speechIn(all);
  const [from, to] = speech ?? [0, all.length];
  const end = Math.min(to, from + maxSeconds * EAR_RATE);
  const samples = all.slice(from, end);
  return { wav: encodeWav(samples), seconds: samples.length / EAR_RATE, spoke: speech !== null, cut: end < to };
}
