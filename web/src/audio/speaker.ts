import { paying } from "../own-key";
import { audioRole } from "./session";
import { encodeWav } from "./wav";

export interface PlayOptions {
  /** Seconds. For one word of a longer clip. */
  from?: number;
  to?: number;
  /** Below 1 is slower. The pitch stays. */
  rate?: number;
  /** The first sound is out. */
  onStart?: () => void;
  /** 0..1, about 60 times a second. For the mouth of the character. */
  onLevel?: (level: number) => void;
  /** Where the sound is, in seconds, as often. */
  onTime?: (seconds: number) => void;
}

/** "played": to the end. "stopped": something else started. "blocked": the browser wants a tap first. "failed": no sound. */
export type Played = "played" | "stopped" | "blocked" | "failed";

export interface Speaker {
  /** Call inside the first tap. iOS and Android then let the page play sound on its own. */
  unlock(): void;
  play(src: string | Blob, o?: PlayOptions): Promise<Played>;
  /** Gets a sound of the server now, for a `play` that comes soon. */
  fetch?(src: string): void;
  /** A short sound under the wait for the next `play`. It is there until that sound is ready, and it never holds it up. Nothing
   *  happens while another sound plays. */
  hum?(src: string, onLevel?: (level: number) => void): Promise<void>;
  /** Ends a hum, and nothing else. */
  hush?(): void;
  stop(): void;
  /** Where the sound element is, in seconds. It moves also while the page is too busy to paint. */
  at?(): number;
}

const STEP = 0.02;

/** Loudness of the clip every 20 ms, found before it plays. The element itself stays outside Web Audio:
 *  that path is the one that works with the iOS ring switch and with Bluetooth. */
async function envelope(bytes: ArrayBuffer): Promise<Float32Array> {
  const audio = await new OfflineAudioContext(1, 1, 22_050).decodeAudioData(bytes);
  const data = audio.getChannelData(0);
  const size = Math.round(audio.sampleRate * STEP);
  const out = new Float32Array(Math.ceil(data.length / size));
  let top = 0.01;
  for (let i = 0; i < out.length; i++) {
    let sum = 0;
    const end = Math.min(data.length, (i + 1) * size);
    for (let j = i * size; j < end; j++) sum += data[j]! * data[j]!;
    out[i] = Math.sqrt(sum / size);
    top = Math.max(top, out[i]!);
  }
  return out.map((v) => v / top);
}

/** Only a sound of our server can cost money, so only that one gets the key of the payer and the name of the ride. */
export async function fetchSound(src: string, session?: string): Promise<Blob> {
  const res = await fetch(src, src.includes("/api/audio/") ? { headers: paying(session ? { "x-ride": session } : {}) } : {});
  if (!res.ok) throw new Error(`audio ${res.status}`);
  return res.blob();
}

/** `ride` names the ride that a sound of the server is for. */
export function createSpeaker(ride: () => string | undefined = () => undefined, el = new Audio()): Speaker {
  el.preload = "auto";
  el.setAttribute("playsinline", "");
  let stop: (() => void) | null = null;
  /** Ends the hum. The element is not stopped: the next sound takes it. */
  let hush: (() => void) | null = null;
  /** A sound of `play` has the element. */
  let busy = false;
  let unlocked = false;
  const kept = new Map<string, Promise<{ url: string; levels: Promise<Float32Array | null> }>>();

  const load = (src: string | Blob) => {
    const open = async () => {
      let blob: Blob;
      if (typeof src === "string") {
        blob = await fetchSound(src, ride());
      } else blob = src;
      return {
        url: URL.createObjectURL(blob),
        levels: blob.arrayBuffer().then(envelope).catch(() => null),
      };
    };
    if (typeof src !== "string") return open();
    let hit = kept.get(src);
    if (!hit) {
      hit = open();
      hit.catch(() => kept.delete(src));
      kept.set(src, hit);
    }
    return hit;
  };

  const quiet = () => {
    if (hush && !busy) el.pause();
    hush?.();
  };

  return {
    fetch: (src) => void load(src).catch(() => {}),
    unlock() {
      if (unlocked) return;
      unlocked = true;
      audioRole("playback");
      const url = URL.createObjectURL(encodeWav(new Float32Array(160)));
      el.src = url;
      el.play().then(
        () => URL.revokeObjectURL(url),
        () => (unlocked = false),
      );
    },
    hush: quiet,
    at: () => el.currentTime,
    stop() {
      quiet();
      stop?.();
    },
    async hum(src, onLevel) {
      if (busy) return;
      hush?.();
      let over = false;
      const end = () => {
        if (over) return;
        over = true;
        if (hush === end) hush = null;
        onLevel?.(0);
      };
      hush = end;
      const clip = await load(src).catch(() => null);
      if (over) return;
      if (!clip) return end();
      let levels: Float32Array | null = null;
      void clip.levels.then((l) => (levels = l));
      el.src = clip.url;
      el.playbackRate = 1;
      el.onended = end;
      el.onerror = null;
      try {
        await el.play();
      } catch {
        return end();
      }
      const tick = () => {
        if (over || el.paused) return;
        onLevel?.(levels?.[Math.floor(el.currentTime / STEP)] ?? 0);
        requestAnimationFrame(tick);
      };
      tick();
    },
    async play(src, o = {}) {
      stop?.();
      let dead = false;
      // A player's Blob is never in the sound cache. Its URL must go too, even
      // when stop() raced the load or another sound took its place.
      let temporary: string | undefined;
      let finish: (how: Played) => void = () => {};
      const result = new Promise<Played>((r) => (finish = r));
      const halt = () => {
        dead = true;
        finish("stopped");
      };
      stop = halt;

      const run = async () => {
        let clip: Awaited<ReturnType<typeof load>>;
        try {
          clip = await load(src);
        } catch {
          return finish("failed");
        }
        if (typeof src !== "string") {
          if (dead) return URL.revokeObjectURL(clip.url);
          temporary = clip.url;
        }
        if (dead) return;
        let levels: Float32Array | null = null;
        if (o.onLevel) void clip.levels.then((l) => (levels = l));

        hush?.();
        busy = true;
        el.src = clip.url;
        el.preservesPitch = true;
        el.playbackRate = o.rate ?? 1;
        if (o.from) el.currentTime = o.from;
        el.onended = () => finish("played");
        el.onerror = () => finish("failed");
        try {
          await el.play();
        } catch (e) {
          return finish(e instanceof DOMException && e.name === "NotAllowedError" ? "blocked" : "failed");
        }
        if (!dead) o.onStart?.();
        const tick = () => {
          if (dead || el.paused) return;
          if (o.to !== undefined && el.currentTime >= o.to) return finish("played");
          o.onLevel?.(levels?.[Math.floor(el.currentTime / STEP)] ?? 0);
          o.onTime?.(el.currentTime);
          frame = requestAnimationFrame(tick);
        };
        let frame = 0;
        el.onplaying = () => { cancelAnimationFrame(frame); tick(); };
        tick();
      };
      void run();

      const how = await result;
      if (stop === halt) {
        el.onplaying = null;
        stop = null;
        busy = false;
        hush?.();
        el.pause();
        if (temporary) el.removeAttribute("src");
      }
      if (temporary) URL.revokeObjectURL(temporary);
      o.onLevel?.(0);
      return how;
    },
  };
}
