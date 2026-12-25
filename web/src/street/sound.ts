// The sound of the corner. Nothing loads and nothing plays until the app calls `sound(true)`.
import type { StreetLook } from "./api";
import type { PropKind } from "./props";

const LOOPS = { street: 0.34, auto: 0.13, stall: 0.1, rain: 0 } as const;
type Loop = keyof typeof LOOPS;
const SHOTS = {
  pop: 0.55, away: 0.35, tick: 0.3, horn1: 0.13, horn2: 0.1, bell: 0.14, metro: 0.2, bus: 0.18, rev: 0.4, arrive: 0.36, win: 0.5,
  lizard: 0.5, tooth: 0.45, rat: 0.45, banana: 0.45, stool: 0.5, milk: 0.5, what: 0.45,
} as const;
export type Shot = keyof typeof SHOTS;
export const PROP_SOUND: Record<PropKind, Shot> = { lizard: "lizard", tooth: "tooth", rat: "rat", banana: "banana", stool: "stool", milk: "milk", "?": "what" };

export interface Sound {
  on(v: boolean): void;
  play(name: Shot, delay?: number, pan?: number, rate?: number): void;
  look(l: StreetLook): void;
  /** 0 when the auto is away, 1 when it stands here, more when he opens the throttle. */
  engine(level: number, pitch: number): void;
  /** The street goes quieter while he listens or talks. */
  duck(v: boolean): void;
  hold(v: boolean): void;
  update(dt: number): void;
  dispose(): void;
}

export function makeSound(): Sound {
  const base = `${import.meta.env.BASE_URL}street/sfx/`;
  let ctx: AudioContext | null = null, master: GainNode, bed: GainNode;
  let wanted = false, held = false, rain = 0, ducked = false;
  const buffers = new Map<string, Promise<AudioBuffer | null>>();
  const loops = new Map<Loop, { src: AudioBufferSourceNode; gain: GainNode }>();
  let nextLife = 5;

  const load = (name: string) => {
    let b = buffers.get(name);
    if (!b) {
      b = fetch(`${base}${name}.mp3`).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
        .then((a) => ctx!.decodeAudioData(a)).catch(() => null); // a missing clip is silence, never an error
      buffers.set(name, b);
    }
    return b;
  };
  const glide = (g: AudioParam, v: number, s = 0.4) => { if (ctx) g.setTargetAtTime(v, ctx.currentTime, s / 3); };

  const startLoop = async (name: Loop) => {
    const b = await load(name);
    if (!b || !ctx || loops.has(name)) return;
    const src = ctx.createBufferSource(), gain = ctx.createGain();
    src.buffer = b;
    src.loop = true;
    // skip the soft edges that mp3 adds, so the loop has no gap
    src.loopStart = 0.06;
    src.loopEnd = Math.max(0.5, b.duration - 0.06);
    gain.gain.value = 0;
    src.connect(gain).connect(bed);
    src.start();
    loops.set(name, { src, gain });
    glide(gain.gain, name === "rain" ? rain : LOOPS[name], 1.2);
  };

  const open = () => {
    if (ctx) return;
    ctx = new AudioContext({ latencyHint: "interactive" });
    master = ctx.createGain();
    bed = ctx.createGain();
    master.gain.value = 0;
    const limit = ctx.createDynamicsCompressor();
    limit.threshold.value = -14;
    bed.connect(master);
    master.connect(limit).connect(ctx.destination);
    for (const l of Object.keys(LOOPS) as Loop[]) if (l !== "rain") void startLoop(l);
    for (const s of ["pop", "tick", "away"]) void load(s);
  };
  const apply = () => {
    if (!ctx) return;
    const live = wanted && !held;
    if (live) void ctx.resume();
    glide(master.gain, live ? 1 : 0, 0.25);
    if (!live) { const c = ctx; setTimeout(() => { if (!(wanted && !held) && c.state === "running") void c.suspend(); }, 450); }
  };

  const play: Sound["play"] = (name, delay = 0, pan = 0, rate = 1) => {
    if (!ctx || !wanted || held) return;
    void load(name).then((b) => {
      if (!b || !ctx || !wanted || held) return;
      const src = ctx.createBufferSource(), gain = ctx.createGain(), side = ctx.createStereoPanner();
      src.buffer = b;
      src.playbackRate.value = rate;
      gain.gain.value = SHOTS[name];
      side.pan.value = pan;
      src.connect(gain).connect(side).connect(master);
      src.start(ctx.currentTime + delay);
    });
  };

  return {
    on(v) { wanted = v; if (v) open(); apply(); },
    play,
    look(l) { rain = l === "night" ? 0.3 : 0; const r = loops.get("rain"); if (r) glide(r.gain.gain, rain, 1.5); else if (rain && ctx) void startLoop("rain"); },
    engine(level, pitch) {
      const l = loops.get("auto");
      if (!l || !ctx) return;
      glide(l.gain.gain, LOOPS.auto * level, 0.2);
      glide(l.src.playbackRate, pitch, 0.2);
    },
    duck(v) { if (v !== ducked) { ducked = v; if (ctx) glide(bed.gain, v ? 0.38 : 1, 0.6); } },
    hold(v) { held = v; apply(); },
    update(dt) {
      if (!ctx || !wanted) return;
      if (rain && !loops.has("rain")) void startLoop("rain");
      if ((nextLife -= dt) > 0) return;
      nextLife = 5 + Math.random() * 9;
      const pick = (["horn1", "horn2", "bell", "bus", "horn2"] as const)[Math.floor(Math.random() * 5)]!;
      if (!ducked) play(pick, 0, Math.random() * 1.6 - 0.8, 0.94 + Math.random() * 0.12);
    },
    dispose() { wanted = false; for (const l of loops.values()) l.src.stop(); void ctx?.close(); ctx = null; },
  };
}
