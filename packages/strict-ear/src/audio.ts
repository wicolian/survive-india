import { EarError } from "./errors.js";

/** The ear works on 16 kHz mono. */
export const RATE = 16_000;

/** Raw sound: one channel, 16-bit whole numbers or floats from -1 to 1. */
export interface Pcm {
  samples: Int16Array | Float32Array;
  sampleRate: number;
}

/**
 * A recording: a WAV file (any rate, any number of channels), or raw sound. In a browser also anything that the
 * browser can play, for example the WebM or MP4 of a MediaRecorder.
 */
export type AudioInput = Blob | ArrayBuffer | Uint8Array | Pcm;

/** 16 kHz mono, floats from -1 to 1. */
export type Clip = Float32Array;

/** Turns a recording into a 16 kHz mono clip. */
export async function readAudio(audio: AudioInput): Promise<Clip> {
  if (audio && "samples" in audio) {
    const { samples, sampleRate } = audio;
    if (!(sampleRate >= 4_000 && sampleRate <= 384_000)) throw new EarError("audio", `a sample rate of ${sampleRate} Hz cannot be right`);
    return resample(samples instanceof Int16Array ? Float32Array.from(samples, (s) => s / 32_768) : samples, sampleRate);
  }
  let bytes: Uint8Array;
  if (audio instanceof Uint8Array) bytes = audio;
  else if (audio instanceof ArrayBuffer) bytes = new Uint8Array(audio);
  else if (audio instanceof Blob) bytes = new Uint8Array(await audio.arrayBuffer());
  else throw new EarError("audio", "audio must be a Blob, an ArrayBuffer, a Uint8Array, or { samples, sampleRate }");
  return isWav(bytes) ? readWav(bytes) : decode(bytes);
}

const tag = (b: Uint8Array, at: number) => String.fromCharCode(...b.subarray(at, at + 4));
const isWav = (b: Uint8Array) => b.length >= 12 && tag(b, 0) === "RIFF" && tag(b, 8) === "WAVE";

function readWav(b: Uint8Array): Clip {
  const view = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let format = 0, channels = 0, rate = 0, bits = 0;
  for (let at = 12; at + 8 <= b.length; ) {
    const [id, size, body] = [tag(b, at), view.getUint32(at + 4, true), at + 8];
    if (id === "fmt " && size >= 16 && body + size <= b.length) {
      format = view.getUint16(body, true);
      channels = view.getUint16(body + 2, true);
      rate = view.getUint32(body + 4, true);
      bits = view.getUint16(body + 14, true);
      // WAVE_FORMAT_EXTENSIBLE: the true format is in the sub-format id.
      if (format === 0xfffe && size >= 26) format = view.getUint16(body + 24, true);
    } else if (id === "data") {
      const read = sampleReader(view, format, bits);
      if (!read || !channels || !rate) throw new EarError("audio", `this kind of WAV cannot be read (format ${format}, ${bits} bits, ${channels} channels). Convert it first: ffmpeg -i in.wav -ac 1 -ar 16000 out.wav`);
      const frame = (bits / 8) * channels;
      // A streamed WAV writes its size before it knows it, so the end of the file wins.
      const frames = Math.floor(Math.min(size, b.length - body) / frame);
      const mono = new Float32Array(frames);
      for (let i = 0; i < frames; i++) {
        let sum = 0;
        for (let c = 0; c < channels; c++) sum += read(body + i * frame + (c * bits) / 8);
        mono[i] = sum / channels;
      }
      return resample(mono, rate);
    }
    at = body + size + (size % 2);
  }
  throw new EarError("audio", "the WAV file has no sound part");
}

function sampleReader(v: DataView, format: number, bits: number): ((at: number) => number) | undefined {
  if (format === 3 && bits === 32) return (at) => v.getFloat32(at, true);
  if (format !== 1) return undefined;
  if (bits === 16) return (at) => v.getInt16(at, true) / 32_768;
  if (bits === 24) return (at) => ((v.getInt8(at + 2) << 16) | v.getUint16(at, true)) / 8_388_608;
  if (bits === 32) return (at) => v.getInt32(at, true) / 2_147_483_648;
  if (bits === 8) return (at) => (v.getUint8(at) - 128) / 128;
  return undefined;
}

/** Everything that is not a WAV: only a browser can read it. */
async function decode(bytes: Uint8Array): Promise<Clip> {
  const Context = (globalThis as { OfflineAudioContext?: typeof OfflineAudioContext }).OfflineAudioContext;
  if (!Context) {
    throw new EarError("audio", "this is not a WAV file. Outside a browser, convert it first: ffmpeg -i in.m4a -ac 1 -ar 16000 out.wav");
  }
  let sound: AudioBuffer;
  try {
    // The browser changes the rate to the rate of the context. It empties the buffer that it gets, so it gets a copy.
    sound = await new Context(1, 1, RATE).decodeAudioData(bytes.slice().buffer);
  } catch (cause) {
    throw new EarError("audio", "the browser cannot read this recording", { cause });
  }
  const mono = new Float32Array(sound.length);
  for (let c = 0; c < sound.numberOfChannels; c++) {
    sound.getChannelData(c).forEach((s, i) => (mono[i]! += s / sound.numberOfChannels));
  }
  return mono;
}

/** Windowed sinc. It keeps the hiss of ಸ and ಶ out of the lower tones when the rate goes down. */
function resample(from: Float32Array, rate: number): Clip {
  if (rate === RATE) return from;
  const step = rate / RATE;
  const cut = Math.min(1, 1 / step) * 0.95;
  const reach = Math.ceil(16 / cut);
  const out = new Float32Array(Math.floor(from.length / step));
  for (let i = 0; i < out.length; i++) {
    const middle = i * step;
    let sum = 0, weight = 0;
    for (let j = Math.max(0, Math.ceil(middle - reach)), end = Math.min(from.length - 1, middle + reach); j <= end; j++) {
      const x = j - middle;
      const sinc = x === 0 ? 1 : Math.sin(Math.PI * x * cut) / (Math.PI * x * cut);
      const w = sinc * (0.5 + 0.5 * Math.cos((Math.PI * x) / reach));
      sum += from[j]! * w;
      weight += w;
    }
    out[i] = weight ? sum / weight : 0;
  }
  return out;
}

/** The loudness of the loudest 50 ms, 0 to 1. */
export function peakLevel(clip: Clip): number {
  const size = RATE / 20;
  let most = 0;
  for (let at = 0; at < clip.length; at += size) {
    const part = clip.subarray(at, at + size);
    most = Math.max(most, part.reduce((sum, s) => sum + s * s, 0) / part.length);
  }
  return Math.sqrt(most);
}

/** The part of a clip from `from` to `to` in seconds, with silence at both ends. Undefined when nothing is left. */
export function cut(clip: Clip, from: number, to: number, silence: number): Clip | undefined {
  const index = (s: number) => Math.min(clip.length, Math.max(0, Math.round(s * RATE)));
  const part = clip.subarray(index(from), index(to));
  if (!part.length) return undefined;
  const pad = Math.round(silence * RATE);
  const out = new Float32Array(part.length + 2 * pad);
  out.set(part, pad);
  return out;
}

/** A clip as a WAV file: 16-bit, mono, 16 kHz. */
export function writeWav(clip: Clip): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(44 + clip.length * 2);
  const v = new DataView(out.buffer);
  const text = (at: number, s: string) => [...s].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)));
  text(0, "RIFF");
  v.setUint32(4, 36 + clip.length * 2, true);
  text(8, "WAVEfmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, RATE, true);
  v.setUint32(28, RATE * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  text(36, "data");
  v.setUint32(40, clip.length * 2, true);
  clip.forEach((s, i) => v.setInt16(44 + i * 2, Math.max(-32_768, Math.min(32_767, Math.round(s * 32_768))), true));
  return out;
}
