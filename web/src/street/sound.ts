// The sound of the corner. Nothing loads and nothing plays until the app calls `sound(true)`.
import type { StreetLook } from "./api";
import type { PropKind } from "./props";

const LOOPS = { street: 0.34, auto: 0.13, stall: 0.1, rain: 0 } as const;
type Loop = keyof typeof LOOPS;
const SHOTS = {
  pop: 0.55, away: 0.35, tick: 0.3, horn1: 0.13, horn2: 0.1, bell: 0.14, metro: 0.2, bus: 0.18, rev: 0.4, arrive: 0.36, win: 0.5,
  lizard: 0.5, tooth: 0.45, rat: 0.45, banana: 0.45, stool: 0.5, milk: 0.5, what: 0.45,
  fall: 0.4, thud: 0.8,
  tram: 0.16, carrev: 0.4, cararrive: 0.36, cart: 0.4, steps: 0.42, steam: 0.26, sorry: 0.4,
  cat: 0.45, tiger: 0.45, cow: 0.45, peacock: 0.38, ghost: 0.42, car: 0.35, splash: 0.45, leaf: 0.45, radio: 0.4, crack: 0.45, clink: 0.42, paper: 0.45,
} as const;
export type Shot = keyof typeof SHOTS;
export const PROP_SOUND: Record<PropKind, Shot> = {
  lizard: "lizard", tooth: "tooth", rat: "rat", banana: "banana", stool: "stool", milk: "milk", "?": "what",
  cat: "cat", tiger: "tiger", cow: "cow", bull: "cow", horse: "stool", crow: "peacock", bird: "lizard", peacock: "peacock", fish: "splash", snake: "leaf", beetle: "rat", ghost: "ghost", ear: "what", crowd: "what", smile: "lizard",
  ash: "ghost", axe: "stool", sword: "clink", bamboo: "leaf", bandage: "what", bed: "stool", boat: "splash", book: "paper", bowl: "clink", box: "clink", branch: "crack", calendar: "paper", car: "car", coin: "clink", comb: "tooth", door: "stool",
  fan: "ghost", fence: "stool", fire: "crack", flower: "leaf", leaf: "leaf", lock: "clink", medicine: "clink", mirror: "crack", mountain: "crack", mud: "splash", nail: "clink", net: "splash", paint: "splash", peanut: "crack",
  radio: "radio", rice: "leaf", root: "crack", rope: "leaf", sack: "stool", salt: "leaf", scarf: "paper", smoke: "ghost", stone: "crack", sugarcane: "crack", syringe: "tooth", tea: "clink", thermometer: "tooth", thread: "paper",
  tree: "leaf", tyre: "stool", vine: "leaf", wheat: "leaf",
};

export interface Sound {
  /** The same sounds as a stream, for a recording on this device. Null before the first `on(true)`. */
  stream(): MediaStream | null;
  on(v: boolean): void;
  play(name: Shot, delay?: number, pan?: number, rate?: number): void;
  look(l: StreetLook): void;
  /** Some cities have their own sound in the distance: the tram bell of Kolkata. */
  city(id: string): void;
  /** 0 when the auto is away, 1 when it stands here, more when he opens the throttle. */
  engine(level: number, pitch: number): void;
  /** The street goes quieter while he listens or talks. */
  duck(v: boolean): void;
  hold(v: boolean): void;
  update(dt: number): void;
  dispose(): void;
}

/** A clip that runs in a circle: its last part fades into its first part, so the ear finds no seam. */
function ring(ctx: AudioContext, b: AudioBuffer): AudioBuffer {
  const edge = Math.round(0.06 * b.sampleRate), fade = Math.round(Math.min(0.35, b.duration * 0.15) * b.sampleRate); // `edge`: the silence that mp3 adds
  const n = b.length - 2 * edge - fade;
  const out = ctx.createBuffer(b.numberOfChannels, n, b.sampleRate);
  for (let ch = 0; ch < b.numberOfChannels; ch++) {
    const from = b.getChannelData(ch), to = out.getChannelData(ch);
    to.set(from.subarray(edge, edge + n));
    for (let i = 0; i < fade; i++) {
      const u = (i / fade) * (Math.PI / 2);
      to[i] = to[i]! * Math.sin(u) + from[edge + n + i]! * Math.cos(u);
    }
  }
  return out;
}

export function makeSound(): Sound {
  const base = `${import.meta.env.BASE_URL}street/sfx/`;
  let ctx: AudioContext | null = null, master: GainNode, bed: GainNode, last: AudioNode, tap: MediaStreamAudioDestinationNode | null = null;
  let wanted = false, held = false, rain = 0, ducked = false, tram = false;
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
    src.buffer = ring(ctx, b);
    src.loop = true;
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
    last = limit;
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
    stream() { if (ctx && !tap) last.connect((tap = ctx.createMediaStreamDestination())); return tap?.stream ?? null; },
    play,
    look(l) { rain = l === "night" || l === "rain" ? 0.3 : 0; const r = loops.get("rain"); if (r) glide(r.gain.gain, rain, 1.5); else if (rain && ctx) void startLoop("rain"); },
    city(id) { tram = id === "kolkata"; },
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
      const pick = (["horn1", "horn2", "bell", "bus", tram ? "tram" : "horn2"] as const)[Math.floor(Math.random() * 5)]!;
      if (!ducked) play(pick, 0, Math.random() * 1.6 - 0.8, 0.94 + Math.random() * 0.12);
    },
    dispose() { wanted = false; for (const l of loops.values()) l.src.stop(); void ctx?.close(); ctx = tap = null; },
  };
}
