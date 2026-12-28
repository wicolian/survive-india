// The dance of a good deal, in numbers. A beat goes in, and where every part of him wants to be comes out. Springs in driver.ts
// carry him there, so a move may jump from one beat to the next. His own frame: +Z is where his chest points, +X is his left.
import type { V3 } from "./kit";

/** The song: `at` gives the seconds that have been heard. Before `first` he gets out. Then there are four lines of four beats, and
 *  one last hit on the beat `hit`. */
export interface Song { bpm: number; first: number; hit: number; at(): number }
export const LINES = 4, BAR = 4;

/** Where a hand is, where its fingers point and where its palm looks. */
type Hand = [at: V3, fingers: V3, palm: V3];
export interface Move {
  l: Hand; r: Hand;
  /** Hips: left, up, forward. Below zero his knees bend. */
  hip: V3;
  /** Each foot, from the place where it stands. */
  feet: [V3, V3];
  shrug: [number, number];
  /** A whole turn on his heel: 0 to 1. */
  spin: number;
  yaw: number; lean: number; side: number; twist: number;
  headYaw: number; headPitch: number; headRoll: number;
  browL: number; browR: number; smile: number; squint: number;
  /** One finger of the left hand is out. */
  point: boolean;
  wink: number;
}

export type Style = "kuthu" | "bhangra" | "claps";
/** What the hands do in the third line, in the manner of the city. */
const STYLES: Record<string, Style> = { amritsar: "bhangra", delhi: "bhangra", ahmedabad: "claps", mumbai: "claps", kolkata: "claps", bhubaneswar: "claps" };
export const styleOf = (city: string): Style => STYLES[city] ?? "kuthu";

const PI2 = Math.PI * 2;
/** 1 on the beat, and then away. */
export const pulse = (b: number, fast = 5): number => Math.exp(-(b - Math.floor(b)) * fast);
/** 1 at the bottom of each beat: he falls into it and pushes out of it. */
const down = (b: number): number => (Math.cos(b * PI2) * 0.5 + 0.5) ** 1.4;
const ease = (a: number, b: number, v: number): number => { const u = Math.max(0, Math.min(1, (v - a) / (b - a))); return u * u * (3 - 2 * u); };
const flip = ([[x, y, z], [a, b, c], [d, e, f]]: Hand): Hand => [[-x, y, z], [-a, b, c], [-d, e, f]];

// The hands, for the left one. `flip` gives the right one.
const OUT: Hand = [[0.2, 0.36, 0.4], [0.12, 0.35, 0.95], [-0.1, 0.95, -0.3]]; // come: the open hand goes to you
const IN: Hand = [[0.19, 0.4, 0.2], [-0.2, 0.9, 0.05], [-0.1, 0.1, -1]]; // and pulls you in
const CHEST: Hand = [[0.13, 0.3, 0.21], [-0.75, 0.6, 0.15], [0.1, 0, -1]];
const HIP: Hand = [[0.235, 0.05, 0.03], [-0.55, -0.62, 0.45], [-0.75, 0.2, 0.55]];
const SKY: Hand = [[0.24, 0.83, 0.1], [0.12, 1, 0.1], [-0.2, -0.1, 1]];
const HALF: Hand = [[0.3, 0.62, 0.16], [0.2, 1, 0.15], [-0.3, -0.1, 1]];
const HIGH: Hand = [[0.3, 0.76, 0.06], [0.3, 0.9, 0.1], [-0.35, 0.1, 0.95]];
const HIGH_BACK: Hand = [[0.24, 0.72, 0.1], [-0.55, 0.8, 0.1], [0.4, 0.3, -0.9]]; // the wrist turned: changing a bulb
const CLAP: Hand = [[0.028, 0.5, 0.33], [0.05, 0.95, 0.3], [-1, 0, 0]];
const WIDE: Hand = [[0.36, 0.46, 0.2], [0.35, 0.85, 0.35], [-0.9, 0.1, 0.4]];
const PAT: Hand = [[0.24, 0.12, 0.3], [0.1, -0.1, 1], [0, -1, 0]];
const PAT_UP: Hand = [[0.25, 0.27, 0.3], [0.1, 0.12, 1], [0, -1, 0]];
const SHOW: Hand = [[0.42, 0.42, 0.08], [0.95, 0.2, 0.15], [-0.1, 0.9, 0.35]]; // there it stands, take a seat
const bar = (gas: number): [Hand, Hand] => [
  [[0.21, 0.27, 0.33], [-0.25, -0.15, 0.95], [0, -1, -0.15]],
  [[-0.21, 0.27 + gas * 0.02, 0.33 - gas * 0.03], [0.25, -0.15 + gas * 0.75, 0.95 - gas * 0.5], [0, -1 + gas * 0.35, -0.15 - gas * 0.8]],
];

/** The line that he sings, from its first beat (0) to its last (4). */
type Line = (b: number, style: Style) => Partial<Move>;

/** "Come, come!": both hands call you, his shoulders answer, he steps from one foot to the other. */
const come: Line = (b) => {
  const n = Math.floor(b), left = n % 2 === 0, late = b >= 2, half = Math.floor(b * 2) % 2 === 0, d = down(b);
  const pull = b % 1 < 0.42, side = left ? 1 : -1;
  const shimmy = late ? (half ? 1 : -1) : 0;
  return {
    l: late ? (left ? IN : OUT) : pull ? OUT : IN, r: flip(late ? (left ? OUT : IN) : pull ? OUT : IN),
    hip: [side * 0.055, -0.035 - d * 0.075, late ? 0.03 : 0],
    feet: left ? [[0.05, 0, 0.02], [-0.03, 0.09 * (1 - d), 0.05]] : [[0.03, 0.09 * (1 - d), 0.05], [-0.05, 0, 0.02]],
    shrug: late ? [half ? 0.05 : -0.01, half ? -0.01 : 0.05] : [0.035 * pulse(b), 0.035 * pulse(b)],
    lean: 0.16 + (pull ? 0.12 : 0), side: -side * 0.1, twist: shimmy * 0.3, headRoll: side * 0.2, headPitch: pull ? 0.1 : -0.08, headYaw: -shimmy * 0.12,
    browL: 0.7, browR: 0.7, smile: 1, squint: 0.45,
  };
};

/** "Let us go!": he drives an auto that is not there. The real one behind him jumps to his hand. */
const go: Line = (b) => {
  const gas = pulse(b, 3.2), d = down(b), n = Math.floor(b), way = b < 2 ? 1 : -1, [l, r] = bar(gas), kick = n % 2;
  return {
    l, r, hip: [way * 0.05, -0.1 - d * 0.07, -0.05 - gas * 0.03],
    feet: kick ? [[0.05, 0, 0.03], [-0.03, 0.17 * (1 - d), -0.14]] : [[0.03, 0.17 * (1 - d), -0.14], [-0.05, 0, 0.03]],
    shrug: [0.03 * gas, 0.045 * gas], yaw: way * 0.3, lean: 0.24 - gas * 0.3, side: way * 0.16, twist: way * 0.1,
    headRoll: way * 0.2, headPitch: -gas * 0.16 + 0.05, headYaw: -way * 0.12, browL: 0.2 + gas * 0.8, browR: 0.2 + gas * 0.8, smile: 0.7, squint: 0.2,
  };
};

/** The seller has no auto: she shows what lies on the cart, on this side and on that side. */
const wares: Line = (b) => {
  const n = Math.floor(b), left = n % 2 === 0, d = down(b), s = left ? 1 : -1, beat = pulse(b, 4);
  return {
    l: left ? SHOW : HIP, r: flip(left ? HIP : SHOW), hip: [-s * 0.07, -0.03 - d * 0.06, 0],
    feet: left ? [[0.03, 0.07 * (1 - d), 0.03], [-0.04, 0, 0]] : [[0.04, 0, 0], [-0.03, 0.07 * (1 - d), 0.03]],
    shrug: [left ? beat * 0.03 : 0, left ? 0 : beat * 0.03], yaw: s * 0.12, lean: 0.08, side: s * 0.14, twist: s * 0.22, headRoll: -s * 0.24, headYaw: s * 0.2, headPitch: -0.04,
    browL: 0.7, browR: 0.7, smile: 1, squint: 0.4,
  };
};

/** "Come, come!" once more, as big as he can: his arms go up, his knees too, and he turns once on his heel. */
const big: Line = (b, style) => {
  const n = Math.floor(b), left = n % 2 === 0, d = down(b), s = left ? 1 : -1, half = Math.floor(b * 2) % 2 === 0;
  const knee: [V3, V3] = left ? [[0.05, 0, 0.02], [-0.06, 0.24 * (1 - d), 0.13]] : [[0.06, 0.24 * (1 - d), 0.13], [-0.05, 0, 0.02]];
  const both: Partial<Move> = {
    hip: [s * 0.07, -0.02 - d * 0.1, 0], feet: knee, spin: ease(2, 3.05, b), lean: 0.02, side: -s * 0.16, twist: s * 0.12, headRoll: s * 0.24, headPitch: -0.12 + d * 0.1,
    browL: half ? 1 : 0.1, browR: half ? 0.1 : 1, smile: 1, squint: 0.6,
  };
  if (style === "bhangra") return { ...both, l: half ? HIGH : HIGH_BACK, r: flip(half ? HIGH : HIGH_BACK), shrug: [0.055 * pulse(b * 2, 3), 0.055 * pulse(b * 2, 3)] };
  if (style === "claps") return { ...both, l: half ? CLAP : WIDE, r: flip(half ? CLAP : WIDE), shrug: [0.02, 0.02] };
  return { ...both, l: half ? SKY : HALF, r: flip(HIP), point: true, shrug: [half ? 0.06 : 0, 0], side: -s * 0.16 + 0.06 };
};

/** "Sit down, let us go!": down on his knees, he pats the seat, shows you the way in, and jumps up for the last hit. */
const sit: Line = (b) => {
  const d = down(b), half = Math.floor(b * 2) % 2 === 0, up = ease(3.35, 3.95, b), beat = pulse(b * 2, 4);
  if (b < 2) return {
    l: half ? PAT : PAT_UP, r: flip(half ? PAT : PAT_UP), hip: [0, -0.21 - d * 0.05, -0.07], feet: [[0.09, 0, 0.03], [-0.09, 0, 0.03]], shrug: [half ? 0 : 0.03, half ? 0 : 0.03],
    lean: 0.34, headPitch: half ? 0.1 : -0.1, headRoll: (b < 1 ? 1 : -1) * 0.18, browL: 0.8, browR: 0.8, smile: 0.8, squint: 0.1,
  };
  return {
    l: up ? HIP : [[0.28, 0.3 + 0.05 * beat, 0.24], [0.3, 0.7, 0.6], [-0.4, 0.8, -0.3]], r: flip(SHOW), hip: [0.07 * (1 - up), -0.08 - d * 0.07 - up * 0.1, 0], feet: [[0.06, 0, 0], [-0.05, 0.05 * (1 - d), 0]],
    shrug: [half ? 0.05 : 0, half ? 0 : 0.05], yaw: -0.14, lean: 0.08, side: -0.1, twist: -0.22 + (half ? 0.16 : -0.16), headYaw: 0.12, headRoll: half ? 0.16 : -0.1, headPitch: 0.02,
    browL: half ? 1 : 0.2, browR: half ? 0.2 : 1, smile: 1, squint: 0.4,
  };
};

/** Up a mountain: one hand after the other takes hold above his head, and his knees climb after them. */
const climb: Line = (b, style) => {
  const n = Math.floor(b), left = n % 2 === 0, grab: Hand = [[0.17, 0.8, 0.22], [0, 0.8, 0.6], [0, -0.6, 0.8]], low: Hand = [[0.2, 0.34, 0.26], [0, 0.7, 0.7], [0, -0.7, 0.7]];
  return { ...big(Math.min(b, 1.99) % 2, style), spin: 0, point: false, l: left ? grab : low, r: flip(left ? low : grab), headPitch: -0.22, shrug: left ? [0.06, 0] : [0, 0.06] };
};

/** The last hit, and he holds it: up on one foot, a finger in the sky, and a wink. */
const hold: Line = (b) => {
  const jump = b < 0.55 ? Math.sin((b / 0.55) * Math.PI) : 0;
  return {
    l: SKY, r: flip(HIP), point: true, hip: [-0.085, -0.03 + jump * 0.12, 0], feet: [[0.12, jump * 0.16, 0.05], [-0.02, jump * 0.12, 0]], shrug: [0.05, 0.01],
    lean: -0.06, side: 0.17, twist: -0.14, headRoll: -0.24, headPitch: -0.06, headYaw: 0.05, browL: 1.1, browR: -0.5, smile: 1, squint: 0.5, wink: ease(1, 1.2, b) * (1 - ease(2.1, 2.4, b)),
  };
};

const STILL: Move = { l: CHEST, r: flip(CHEST), hip: [0, 0, 0], feet: [[0, 0, 0], [0, 0, 0]], shrug: [0, 0], spin: 0, yaw: 0, lean: 0.05, side: 0, twist: 0, headYaw: 0, headPitch: 0, headRoll: 0, browL: 0.5, browR: 0.5, smile: 1, squint: 0.4, point: false, wink: 0 };

/** Which move belongs to which line. A word about the road gets the road, and the bull of the Tamil song is ridden like an auto. */
export type Steps = "ride" | "wares" | "bull";
const STEPS: Record<Steps, Line[]> = { ride: [come, go, big, sit], wares: [come, wares, big, sit], bull: [go, climb, go, big] };

/** `b`: beats since the first beat of the first line. Below zero he is still on his way. */
export function moveAt(b: number, hit: number, style: Style, steps: Steps): Move {
  if (b < 0) return { ...STILL, hip: [0, -0.03 * down(b), 0], browL: 0.8, browR: 0.8 };
  if (b >= hit) return { ...STILL, ...hold(b - hit, style) };
  const line = STEPS[steps][Math.min(LINES - 1, Math.floor(b / BAR))]!;
  return { ...STILL, ...line(b % BAR, style) };
}

/** One picture of the film: how much street is seen from top to bottom (metres), how high it looks, from which side and from how high. */
export interface Shot { high: number; aim: number; az: number; up: number }
const SHOTS: Shot[] = [
  { high: 2.05, aim: 1.02, az: 0.3, up: 1.15 },
  { high: 1.5, aim: 1.3, az: 0.62, up: 1.5 },
  { high: 2.45, aim: 1.16, az: 0.12, up: 0.55 },
  { high: 1.95, aim: 0.98, az: 0.42, up: 1.55 },
  { high: 2.2, aim: 1.14, az: 0.24, up: 0.95 },
];
/** The camera cuts on the first beat of each line, creeps in while it lasts, and gets a small push on every beat. */
export function shotAt(b: number, hit: number): Shot {
  const n = b >= hit ? LINES : Math.min(LINES - 1, Math.max(0, Math.floor(b / BAR))), s = SHOTS[n]!, u = n === LINES ? Math.min(3, b - hit) : Math.max(0, b % BAR);
  const push = pulse(b, 4) * 0.028 + u * 0.014;
  return { ...s, high: s.high * (1 - push), az: s.az + u * (n % 2 ? -0.03 : 0.03) };
}
