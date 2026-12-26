// The clips of the hero. One sound context for all of them, opened by a tap.
const cache = new Map<string, Promise<ArrayBuffer>>();
const decoded = new Map<string, Promise<AudioBuffer>>();
let ctx: AudioContext | null = null, out: GainNode, now: { stop(): void } | null = null;

/** Fetch a clip before the tap, so that the tap has no wait in it. */
export function warmUp(url: string) {
  if (!cache.has(url)) {
    const got = fetch(url).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`clip ${r.status}`))));
    got.catch(() => cache.delete(url));
    cache.set(url, got);
  }
  return cache.get(url)!;
}

/** Call this inside a tap: a browser gives no sound before one. */
export function openSound(): AudioContext {
  if (!ctx) {
    ctx = new AudioContext();
    out = ctx.createGain();
    out.connect(ctx.destination);
  }
  if (ctx.state !== "running") void ctx.resume();
  return ctx;
}
export const speaker = () => out;

export async function bufferOf(url: string): Promise<AudioBuffer> {
  if (!decoded.has(url)) {
    const got = warmUp(url).then((b) => openSound().decodeAudioData(b.slice(0)));
    got.catch(() => decoded.delete(url));
    decoded.set(url, got);
  }
  return decoded.get(url)!;
}

// A voice still downloading must also stop when its label goes away or the mic opens.
let request = 0;
export function hush() {
  request++;
  now?.stop();
}

export interface PlayOptions {
  /** Seconds in the clip. */
  from?: number;
  to?: number;
  rate?: number;
  /** Many times a second: the place in the clip in seconds, and how loud it is, 0 to 1. */
  each?: (at: number, level: number) => void;
}

/** Plays a clip, or a part of it. Resolves to false when something else took its place, or when there is no sound. */
export async function play(clip: string | AudioBuffer, o: PlayOptions = {}): Promise<boolean> {
  hush();
  const pending = request;
  const c = openSound(), b = typeof clip === "string" ? await bufferOf(clip) : clip;
  if (pending !== request) return false;
  const from = Math.max(0, o.from ?? 0), rate = o.rate ?? 1, long = Math.min(b.duration, o.to ?? b.duration) - from;
  const src = c.createBufferSource(), gain = c.createGain(), hear = c.createAnalyser(), wave = new Uint8Array(512);
  hear.fftSize = 512;
  src.buffer = b;
  src.playbackRate.value = rate;
  src.connect(gain).connect(hear).connect(out);
  const start = c.currentTime + 0.02;
  // A word cut out of a line needs soft edges, or it clicks.
  gain.gain.setValueAtTime(0, start);
  gain.gain.linearRampToValueAtTime(1, start + 0.012);
  gain.gain.setValueAtTime(1, start + long / rate - 0.02);
  gain.gain.linearRampToValueAtTime(0, start + long / rate);
  src.start(start, from, long);
  return new Promise((done) => {
    let frame = 0, open = true;
    const end = (ok: boolean) => {
      if (!open) return;
      open = false;
      cancelAnimationFrame(frame);
      try { src.stop(); } catch { /* it never started */ }
      if (now === mine) now = null;
      o.each?.(-1, 0);
      done(ok);
    };
    const mine = { stop: () => end(false) };
    now = mine;
    src.onended = () => end(true);
    // A sound context that a phone does not open must not hold the page.
    setTimeout(() => end(c.state === "running"), (long / rate) * 1000 + 700);
    const tick = () => {
      hear.getByteTimeDomainData(wave);
      let sum = 0;
      for (const v of wave) sum += ((v - 128) / 128) ** 2;
      o.each?.(from + Math.max(0, c.currentTime - start) * rate, Math.min(1, Math.sqrt(sum / wave.length) * 5));
      frame = requestAnimationFrame(tick);
    };
    tick();
  });
}
