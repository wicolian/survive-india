// The auto driver. Sculpted in code, posed by springs.
//
// A state ("listening", "annoyed") is only a set of targets. Springs carry every joint to its
// target, so any state can interrupt any other state at any moment and the move stays smooth.
// On top of that sit the small things that make him alive: breath, blinks, glances, gestures.
// His own frame: +Z is where his chest points, +X is his left.
import * as THREE from "three/webgpu";
import {
  color, float, mix, normalWorld, normalGeometry, positionGeometry, positionLocal, saturate, smoothstep, step, texture, uniform, vec2, vec3,
  abs, dot, normalize, max, pow, uv,
} from "three/tsl";
import type { Person } from "./cities";
import { Kit, dice, recolour, type V3 } from "./kit";
import type { Materials, N } from "./materials";
import type { NpcState } from "./api";
import { moveAt, pulse, type Move, type Steps, type Style } from "./dance";
import { makeSari, type Sari } from "./sari";
import { ball, block, carve, egg, limb, meet, melt, now as atOnce, sculpt, sculpting, slowly } from "./sculpt";

const SKIN = 0xb57549;
const KHAKI = 0xc2a05c, COLLAR = 0xb8964f, TROUSERS = 0x4d4436, LID = 0x94583a, BROW = 0x130d0a;
const HAIR = 0x15100d, TACHE = 0x120d0a, TURBAN = 0xe07a1e;

const SHOULDER_X = 0.172, SHOULDER_Y = 0.405;
const UPPER = 0.235, FORE = 0.215;
const NECK_Y = 0.475;
const HEAD_UP = 0.2; // from the neck joint to the middle of the skull

// ---------------------------------------------------------------- shapes

function headShape(x: number, y: number, z: number): number {
  const ax = Math.abs(x);
  let d = egg(x, y - 0.03, z + 0.012, 0.158, 0.178, 0.172);
  d = melt(d, egg(x, y + 0.095, z - 0.035, 0.112, 0.112, 0.112), 0.07); // jaw
  d = melt(d, egg(ax - 0.078, y + 0.055, z - 0.108, 0.048, 0.044, 0.044), 0.05); // cheeks
  d = melt(d, ball(x, y + 0.168, z - 0.095, 0.036), 0.055); // chin
  d = melt(d, limb(ax, y, z, [0.03, 0.062, 0.15], [0.1, 0.066, 0.118], 0.018, 0.012), 0.035); // brow bone
  d = carve(d, ball(ax - 0.066, y - 0.012, z - 0.176, 0.03), 0.045); // eye sockets
  d = melt(d, limb(x, y, z, [0, 0.03, 0.156], [0, -0.05, 0.196], 0.013, 0.027), 0.026); // nose
  d = melt(d, ball(ax - 0.026, y + 0.058, z - 0.176, 0.0165), 0.018);
  // ears: large, because he listens for a living
  let ear = egg(ax - 0.176, y - 0.005 - (ax - 0.17) * 0.4, z + 0.012 + (ax - 0.17) * 0.9, 0.024, 0.056, 0.04);
  ear = carve(ear, egg(ax - 0.196, y - 0.008, z - 0.004, 0.016, 0.036, 0.024), 0.014);
  d = melt(d, ear, 0.016);
  d = melt(d, limb(x, y, z, [0, -0.13, -0.035], [0, -0.27, -0.045], 0.072, 0.078), 0.05); // neck
  return d;
}

function hairShape(x: number, y: number, z: number): number {
  const ax = Math.abs(x);
  let d = egg(x, y - 0.036, z + 0.018, 0.172, 0.194, 0.186);
  // a full side parting, combed with coconut oil
  d = melt(d, egg(x + 0.035, y - 0.17, z - 0.07, 0.115, 0.052, 0.085), 0.06);
  d += 0.0028 * Math.sin((x * 0.9 + z * 0.35 - y * 0.2) * 210) * (y > 0.05 ? 1 : 0.4);
  d = Math.max(d, -(limb(x, y, z, [0.07, 0.24, 0.16], [0.055, 0.205, -0.02], 0.012, 0.004)));
  // hairline: high at the brow, low at the neck, with sideburns
  const line = 0.64 * (y - 0.118) - 0.77 * (z - 0.128) + (ax > 0.11 ? (ax - 0.11) * 0.25 : 0);
  const burn = Math.max(Math.abs(z - 0.028) - 0.018, -0.062 - y, y - 0.1);
  d = Math.max(d, Math.min(-line, burn));
  return Math.max(d, -0.135 - y);
}

function moustacheShape(x: number, y: number, z: number): number {
  const ax = Math.abs(x);
  let d = limb(ax, y, z, [0.008, -0.079, 0.186], [0.05, -0.091, 0.17], 0.0165, 0.0165);
  d = melt(d, limb(ax, y, z, [0.05, -0.091, 0.17], [0.086, -0.074, 0.142], 0.0155, 0.0055), 0.012);
  return d + 0.0014 * Math.sin(ax * 420 + y * 160);
}

/** A turban: long cloth, wound so that the folds meet over the brow. */
function turbanShape(x: number, y: number, z: number): number {
  const ax = Math.abs(x), front = Math.max(0, Math.min(1, z / 0.12));
  let d = melt(egg(x, y - 0.115, z + 0.02, 0.2, 0.142, 0.212), egg(x, y - 0.2, z + 0.045, 0.135, 0.085, 0.15), 0.05);
  d += 0.0046 * Math.sin((y + ax * 0.62 * (0.35 + 0.65 * front) - z * 0.12) * 92);
  return Math.max(d, 0.052 + 0.3 * z + Math.max(0, 0.05 - ax * 0.7) * front - y);
}

function beardShape(x: number, y: number, z: number): number {
  const ax = Math.abs(x);
  let d = egg(x, y + 0.095, z - 0.028, 0.133, 0.142, 0.138);
  d = melt(d, egg(x, y + 0.2, z - 0.085, 0.07, 0.06, 0.06), 0.05);
  d += 0.0022 * Math.sin(ax * 260 + y * 90 + z * 60);
  const line = -0.1 + 0.16 * Math.max(0, Math.min(1, (0.135 - z) / 0.1)); // high at the ears, low under the lips
  d = meet(d, y - line, 0.012);
  d = Math.max(d, -0.012 - z);
  return carve(d, egg(x, y + 0.112, z - 0.19, 0.074, 0.032, 0.1), 0.012); // the mouth stays free
}

function torsoShape(x: number, y: number, z: number): number {
  const ax = Math.abs(x);
  let d = egg(x, y - 0.33, z + 0.005, 0.19, 0.185, 0.128);
  d = melt(d, egg(x, y - 0.12, z - 0.03, 0.172, 0.17, 0.158), 0.1); // a well fed belly
  d = melt(d, limb(ax, y, z, [0.05, 0.43, -0.01], [SHOULDER_X, SHOULDER_Y, 0], 0.062, 0.072), 0.05);
  d = melt(d, block(x, y + 0.01, z + 0.01, 0.16, 0.075, 0.125, 0.06), 0.06);
  d = melt(d, limb(x, y, z, [0, 0.42, -0.015], [0, 0.475, -0.02], 0.09, 0.075), 0.03);
  const low = Math.max(0, 1 - Math.abs(y - 0.05) / 0.12);
  return d + 0.0035 * Math.sin(y * 85 + ax * 26) * low;
}

function collarShape(x: number, y: number, z: number): number {
  const front = Math.max(0, z) / 0.1;
  const yy = y - 0.475 + front * 0.03;
  const q = Math.sqrt(x * x + (z + 0.018) ** 2) - 0.092 - yy * -0.55;
  const drop = 0.024 + front * 0.022;
  let d = Math.max(Math.abs(q) - 0.007, Math.abs(yy) - drop);
  d = Math.max(d, z > 0 ? 0.012 + (yy + drop) * 0.42 - Math.abs(x) : -1);
  return d - 0.003;
}

function legsShape(x: number, y: number, z: number): number {
  const ax = Math.abs(x);
  let d = limb(ax, y, z, [0.075, 0.0, 0.0], [0.105, 0.005, 0.33], 0.095, 0.074);
  d = melt(d, limb(ax, y, z, [0.105, 0.005, 0.33], [0.1, -0.27, 0.32], 0.074, 0.06), 0.03);
  d = meet(d, -0.262 - y, 0.016);
  return d + 0.0016 * Math.sin(y * 46 + z * 40 + x * 14) * (z > 0.2 ? 1 : 0.2);
}

/** One leg of the same trousers on his feet, weight on his right leg. Each leg is closed, so nothing hangs loose when he walks. */
const standShape = (side: number) => (x: number, y: number, z: number): number => {
  const ax = x * side, fwd = side > 0 ? 0.05 : 0;
  let d = limb(ax, y, z, [0.07, 0.0, 0.0], [0.096, -0.32, 0.02 + fwd], 0.1, 0.071);
  d = melt(d, limb(ax, y, z, [0.096, -0.32, 0.02 + fwd], [0.11, -0.62, -0.02 + fwd], 0.071, 0.064), 0.03);
  d = meet(d, -0.6 - y, 0.014);
  return d + 0.0016 * Math.sin(y * 52 + z * 30 + x * 14) * (y < -0.22 ? 1.4 : 0.3);
};

/** Left hand. Fingers +Y, palm +Z, thumb -X. */
function handShape(x: number, y: number, z: number): number {
  let d = block(x, y - 0.045, z, 0.037, 0.046, 0.0155, 0.015);
  d = melt(d, limb(x, y, z, [0, -0.012, 0], [0, 0.02, 0], 0.024, 0.027), 0.02);
  const reach = [0.066, 0.078, 0.072, 0.054];
  for (let i = 0; i < 4; i++) {
    const fx = -0.0285 + i * 0.019, spread = (i - 1.5) * 0.0045, r = reach[i]!;
    const a: V3 = [fx, 0.082, 0], b: V3 = [fx + spread, 0.082 + r * 0.55, 0.006], c: V3 = [fx + spread * 1.7, 0.082 + r * 0.95, 0.024];
    d = melt(d, Math.min(limb(x, y, z, a, b, 0.0102, 0.0094), limb(x, y, z, b, c, 0.0094, 0.0078)), 0.006);
  }
  d = melt(d, limb(x, y, z, [-0.026, 0.02, 0.006], [-0.058, 0.06, 0.018], 0.014, 0.0115), 0.014);
  return melt(d, limb(x, y, z, [-0.058, 0.06, 0.018], [-0.066, 0.092, 0.024], 0.0112, 0.0088), 0.006);
}

/** The same hand with one finger out: "you!". */
function pointShape(x: number, y: number, z: number): number {
  let d = block(x, y - 0.045, z, 0.037, 0.046, 0.0165, 0.015);
  d = melt(d, limb(x, y, z, [0, -0.012, 0], [0, 0.02, 0], 0.024, 0.027), 0.02);
  d = melt(d, Math.min(limb(x, y, z, [-0.0285, 0.08, 0], [-0.03, 0.125, 0.003], 0.0112, 0.0104), limb(x, y, z, [-0.03, 0.125, 0.003], [-0.031, 0.168, 0.004], 0.0104, 0.0088)), 0.006);
  for (let i = 1; i < 4; i++) {
    const fx = -0.0285 + i * 0.019;
    d = melt(d, Math.min(limb(x, y, z, [fx, 0.084, 0.002], [fx, 0.099, 0.03], 0.0112, 0.0106), limb(x, y, z, [fx, 0.099, 0.03], [fx, 0.062, 0.038], 0.0106, 0.0092)), 0.005);
  }
  d = melt(d, limb(x, y, z, [-0.03, 0.025, 0.012], [-0.03, 0.06, 0.036], 0.0145, 0.012), 0.012);
  return melt(d, limb(x, y, z, [-0.03, 0.06, 0.036], [0.004, 0.076, 0.047], 0.0115, 0.0092), 0.006);
}

// ---------------------------------------------------------------- poses

/** Every number that describes his body. Springs move them. */
const KEYS = [
  "yaw", "lean", "side", "twist", "rise",
  "look", "awayYaw", "awayPitch", "headYaw", "headPitch", "headRoll", "gazeX", "gazeY",
  "browL", "browR", "browTilt", "lid", "squint", "smile", "round",
  "lx", "ly", "lz", "lfx", "lfy", "lfz", "lpx", "lpy", "lpz", "lEar",
  "rx", "ry", "rz", "rfx", "rfy", "rfz", "rpx", "rpy", "rpz", "rGrip", "lGrip",
] as const;
type Key = (typeof KEYS)[number];
type Pose = Partial<Record<Key, number>>;
const at = Object.fromEntries(KEYS.map((k, i) => [k, i])) as Record<Key, number>;

const hand = (s: "l" | "r", p: V3, f: V3, n: V3): Pose =>
  ({ [`${s}x`]: p[0], [`${s}y`]: p[1], [`${s}z`]: p[2], [`${s}fx`]: f[0], [`${s}fy`]: f[1], [`${s}fz`]: f[2], [`${s}px`]: n[0], [`${s}py`]: n[1], [`${s}pz`]: n[2] }) as Pose;

const HIP: Pose = hand("r", [-0.235, 0.05, 0.03], [0.55, -0.62, 0.45], [0.75, 0.2, 0.55]);

const REST: Pose = {
  yaw: 1.0, lean: 0.03, side: 0, twist: 0, rise: 0, look: 0, awayYaw: 0.75, awayPitch: 0.02, headYaw: 0, headPitch: 0, headRoll: 0, gazeX: 0, gazeY: 0,
  browL: 0, browR: 0, browTilt: 0, lid: 0.86, squint: 0, smile: 0.5, round: 0, lEar: 0, rGrip: 1, lGrip: 0,
  ...hand("l", [0.14, 0.095, 0.27], [-0.12, -0.3, 0.95], [0, -1, -0.3]),
  ...hand("r", [-0.14, 0.095, 0.27], [0.12, -0.3, 0.95], [0, -1, -0.3]),
};

const POSES: Record<NpcState, Pose> = {
  idle: { look: 0.85 },
  listening: {
    look: 1, lean: 0.27, side: 0.06, twist: -0.18, headYaw: -0.42, headRoll: 0.16, headPitch: 0.02, browL: 0.7, browR: 0.55, browTilt: 0.15, lid: 1, smile: 0.12, lEar: 1,
    ...hand("l", [0.24, 0.55, 0.05], [-0.22, 1, 0.3], [-0.75, 0.05, 0.75]),
  },
  talking: { look: 1, lean: 0.12, browL: 0.25, browR: 0.25, lid: 0.95, smile: 0.3, ...hand("l", [0.27, 0.29, 0.27], [0.15, 0.55, 0.8], [-0.35, 0.8, -0.35]) },
  happy: {
    look: 1, lean: 0.06, rise: 0.012, browL: 0.65, browR: 0.65, browTilt: 0.2, lid: 0.8, squint: 0.65, smile: 1,
    ...hand("l", [0.045, 0.3, 0.19], [-0.92, 0.35, 0.05], [0.1, 0.05, -1]),
  },
  annoyed: {
    look: 0.92, lean: -0.13, side: -0.05, twist: 0.2, headYaw: 0.3, headPitch: -0.1, headRoll: -0.12, browL: -0.6, browR: -0.8, browTilt: -1.1, lid: 0.62, squint: 0.4, smile: -0.9, round: 0.3,
    ...hand("l", [0.35, 0.46, 0.2], [0.2, 0.95, 0.3], [-0.35, 0.1, 0.9]),
  },
  confused: {
    look: 1, lean: 0.13, side: -0.05, headRoll: -0.36, headYaw: 0.06, headPitch: 0.03, browL: 1, browR: -0.45, browTilt: 0.1, lid: 0.98, smile: -0.3, round: 0.55,
    ...hand("l", [0.3, 0.34, 0.24], [0.12, 0.95, 0.3], [-0.45, 0.1, 0.85]),
  },
  /** On his feet, close to you. The left hand is moved by `TELL`. */
  angry: {
    look: 1, lean: 0.2, twist: 0.06, headPitch: -0.03, browL: -0.75, browR: -0.8, browTilt: -1.25, lid: 0.84, squint: 0.3, smile: -0.85, round: 0.25, rGrip: 0,
    ...hand("l", [0.2, 0.5, 0.33], [-0.05, 1, 0.12], [-0.25, -0.1, 1]), ...hand("r", [-0.235, 0.05, 0.03], [0.55, -0.62, 0.45], [0.75, 0.2, 0.55]),
  },
  leaving: { yaw: 0, look: 0, awayYaw: 0, awayPitch: 0, lean: 0.1, browL: 0.1, browR: 0.1, lid: 0.9, smile: 0.3, rGrip: 1, lGrip: 1 },
};

/** Where his left hand goes while he talks. He changes gesture with the beat of his own voice. */
const GESTURES: Pose[] = [
  hand("l", [0.27, 0.29, 0.27], [0.15, 0.55, 0.8], [-0.35, 0.8, -0.35]),
  hand("l", [0.36, 0.4, 0.2], [0.75, 0.55, 0.35], [-0.1, -0.2, 0.95]),
  hand("l", [0.13, 0.32, 0.27], [-0.45, 0.8, 0.35], [-0.35, -0.1, -0.9]),
  hand("l", [0.3, 0.2, 0.3], [0.1, 0.2, 0.95], [-0.15, 0.95, -0.2]),
  hand("l", [0.32, 0.47, 0.19], [0.1, 0.98, 0.15], [-0.5, 0.05, 0.85]),
];

/** What a person does while nobody talks: looks at the watch, scratches the head, looks up the road, stretches the neck, drums on the knee. */
const HABITS: { pose: Pose; s: number }[] = [
  { s: 2.3, pose: { look: 0, awayYaw: -0.25, awayPitch: 0.42, browL: 0.35, browR: 0.1, smile: 0, ...hand("l", [0.1, 0.3, 0.27], [-0.95, 0.1, 0.2], [0, -0.75, -0.65]) } },
  { s: 2, pose: { look: 0.75, headRoll: -0.18, browL: 0.4, browR: 0.2, smile: 0.2, ...hand("l", [0.21, 0.72, -0.01], [-0.75, 0.6, -0.1], [-0.6, -0.7, 0.1]) } },
  { s: 2.1, pose: { look: 0.05, awayYaw: -0.55, awayPitch: -0.02, browL: 0.3, browR: 0.3 } },
  { s: 1.9, pose: { look: 0, awayYaw: 0.9, awayPitch: -0.12, headRoll: 0.24, lid: 0.45, smile: 0.35 } },
  { s: 2, pose: { look: 0.9, lean: 0.1, smile: 0.7, browL: 0.5, browR: 0.5 } },
];

/** How he tells you off: a finger that says no, a finger at you, both hands "what is this?". `point`: the hand with one finger out. */
const TELL: { pose: Pose; point: boolean; s: number }[] = [
  { point: true, s: 1.35, pose: { lean: 0.2, twist: 0.05, ...hand("l", [0.2, 0.5, 0.33], [-0.05, 1, 0.12], [-0.25, -0.1, 1]), ...HIP } },
  { point: true, s: 1.15, pose: { lean: 0.32, twist: -0.24, ...hand("l", [0.15, 0.42, 0.36], [-0.12, 0.12, 1], [-0.5, -0.85, 0.1]), ...HIP } },
  { point: false, s: 1.05, pose: { lean: 0.1, twist: 0, ...hand("l", [0.35, 0.36, 0.25], [0.6, 0.35, 0.72], [-0.15, 0.95, -0.2]), ...hand("r", [-0.35, 0.36, 0.25], [-0.6, 0.35, 0.72], [0.15, 0.95, -0.2]) } },
];
/** He has said it, and waits for your answer: both hands on his hips. */
const WAITS: Pose = { lean: 0.15, twist: 0.05, ...HIP, ...hand("l", [0.235, 0.05, 0.03], [-0.55, -0.62, 0.45], [-0.75, 0.2, 0.55]) };

// stiffness and damping per group. Under 1 damping gives a little follow-through.
const FEEL: Partial<Record<Key, [number, number]>> = { yaw: [26, 0.95], lean: [55, 0.8], side: [55, 0.8], twist: [55, 0.8], headYaw: [95, 0.78], headPitch: [95, 0.78], headRoll: [80, 0.62], look: [48, 0.9], browL: [260, 0.65], browR: [260, 0.65], lid: [420, 0.9], smile: [150, 0.8] };

export interface Driver {
  root: THREE.Group;
  setState(s: NpcState): void;
  mouth(level: number): void;
  /** Something lands beside him, for example a lizard. He jumps, shows it, looks at the player, looks again. `null` gives his eyes back to the player. */
  attend(p: THREE.Vector3 | null): void;
  update(t: number, dt: number, camera: THREE.Vector3, gripL: THREE.Vector3, gripR: THREE.Vector3): void;
  headAt(out: THREE.Vector3): THREE.Vector3;
  /** Another man, same bones. */
  dress(p: Person): void;
  /** Build standing legs, and the clothes of this person, before they are needed. */
  prepare(breath: () => Promise<void>, p: Person): Promise<void>;
  /** On his feet, or on a seat. */
  /** `bye`: he leaves, but first he says goodbye to you from where he stands. */
  stand(v: boolean, bye?: boolean): void;
  /** He is angry: whatever he does, the face stays angry, and he listens with his hands on his hips. */
  cross(v: boolean): void;
  /** Away from the bar. `free`: 0 holds it, 1 has both hands for himself. `to`: the way he walks, or null when he stands. `step`: how far he is in his steps, `pace`: how big they are. */
  walk(free: number, to: number | null, step: number, pace: number): void;
  /** One long breath out, and a wave of the hand: it is fine. */
  sigh(): void;
  /** A nod, and a hand on the chest. */
  warm(): void;
  /** He heard you: two small nods, or the head to one side. */
  nod(kind: "nod" | "tilt"): void;
  /** On his feet: where he is in the song, in beats from its first line, and the beat of the last hit. `null`: he stops. */
  dance(beat: number | null, hit?: number, style?: Style, steps?: Steps): void;
}

export function makeDriver(mats: Materials, noise: THREE.Texture, calm: boolean): Driver {
  const root = new THREE.Group();
  const chest = new THREE.Group();
  const neck = new THREE.Group();
  root.add(chest);
  chest.add(neck);
  neck.position.set(0, NECK_Y, -0.012);
  const show = (o: THREE.Mesh, parent: THREE.Object3D) => {
    o.castShadow = o.receiveShadow = true;
    o.frustumCulled = false;
    parent.add(o);
    return o;
  };

  // ---- face
  const uOpen = uniform(0), uSmile = uniform(0.2), uRound = uniform(0), uBlush = uniform(0), uHot = uniform(0);
  const uSkin = uniform(new THREE.Color(SKIN)), uDark = uniform(new THREE.Color()), uShirt = uniform(new THREE.Color(KHAKI)), uSeam = uniform(new THREE.Color());
  const uMark = uniform(0), uHer = uniform(0), uCloth = uniform(new THREE.Color()), uCheck = uniform(new THREE.Color());
  let seated!: THREE.Mesh, last: (readonly [number, number])[] | null = null;
  const painted: THREE.BufferGeometry[] = []; // meshes that change colour with the man
  const face = new THREE.MeshStandardNodeMaterial();
  {
    const p: N = positionGeometry;
    const frontal: N = smoothstep(0.03, 0.08, p.z);
    const ax: N = abs(p.x);
    const skin: N = uSkin, dark: N = uDark;
    const pores: N = texture(noise, vec2(p.x.add(p.z.mul(0.6)), p.y).mul(5)).b;
    let c: N = skin.mul(pores.mul(0.1).add(0.95));
    const blob = (x: number, y: number, r: number): N => smoothstep(r, r * 0.25, vec2(ax.sub(x), p.y.sub(y)).length()).mul(frontal);
    c = mix(c, color(0xb4553a), blob(0.08, -0.045, 0.06).mul(uBlush.mul(0.4).add(0.3))); // cheeks
    c = mix(c, color(0xa95338), blob(0, -0.052, 0.035).mul(0.32)); // nose
    c = mix(c, dark, blob(0.066, 0.012, 0.062).mul(0.55)); // eye sockets
    c = mix(c, dark, smoothstep(-0.13, -0.22, p.y).mul(0.55)); // under the chin
    c = mix(c, color(0xd8402a), (uHot as N).mul(smoothstep(-0.16, 0.1, p.y).mul(0.3).add(0.2))); // anger goes to the head
    // a day of stubble
    const beard: N = smoothstep(-0.07, -0.12, p.y.sub(ax.mul(0.35)).add(0.03)).mul(smoothstep(-0.02, 0.05, p.z)).mul(smoothstep(-0.215, -0.18, p.y));
    c = mix(c, color(0x5b4034), beard.mul(pores.mul(0.35).add(0.24)).mul(float(1).sub(uHer)));
    // a red mark between the brows
    c = mix(c, color(0xb3121d), smoothstep(0.0105, 0.0085, vec2(p.x, p.y.sub(0.078).mul(0.72)).length()).mul(frontal).mul(uMark));

    const w: N = float(0.047).add((uSmile as N).max(0).mul(0.017)).sub((uRound as N).mul(0.017));
    const q: N = p.x.div(w);
    const s: N = saturate(float(1).sub(q.mul(q)));
    const yl: N = float(-0.119).add((uSmile as N).mul(0.021).mul(float(1).sub(s)).sub((uSmile as N).mul(0.006)));
    const h: N = (uOpen as N).mul(0.036).mul((uRound as N).mul(0.35).add(1));
    const top: N = yl.add(h.mul(0.22).mul(s)), low: N = yl.sub(h.mul(pow(s, float(0.6))));
    const e = 0.0014;
    const across: N = smoothstep(1.02, 0.97, abs(q));
    const inside: N = smoothstep(top.add(e), top.sub(e), p.y).mul(smoothstep(low.sub(e), low.add(e), p.y)).mul(across).mul(frontal).mul(smoothstep(0.03, 0.12, uOpen));
    const lipTop: N = top.add(s.mul(0.0075)).add(0.001), lipLow: N = low.sub(pow(s, float(0.7)).mul(0.0125)).sub(0.001);
    const lips: N = smoothstep(lipTop.add(0.002), lipTop.sub(0.001), p.y).mul(smoothstep(lipLow.sub(0.002), lipLow.add(0.001), p.y)).mul(across).mul(frontal);
    c = mix(c, mix(color(0x8a4238), color(0xb02a3a), uHer), lips.mul(0.85));
    c = mix(c, color(0x3a1a14), smoothstep(0.0026, 0.0009, abs(p.y.sub(yl))).mul(across).mul(frontal).mul(0.9)); // the line of a closed mouth
    const teeth: N = smoothstep(top.sub(0.0125), top.sub(0.0105), p.y).mul(smoothstep(1, 0.86, abs(q)));
    const tongue: N = smoothstep(low.add(h.mul(0.46)), low.add(h.mul(0.3)), p.y.add(q.mul(q).mul(0.006)));
    let mouthC: N = color(0x2a0a0a);
    mouthC = mix(mouthC, color(0xc25a55), tongue);
    mouthC = mix(mouthC, color(0xfff3e0), teeth);
    c = mix(c, mouthC, inside);
    face.colorNode = c;
    face.roughnessNode = mix(float(0.56).add(pores.sub(0.5).mul(0.2)), float(0.3), max(lips, inside));
    face.positionNode = positionLocal.sub(vec3(0, 1, 0).mul((uOpen as N).mul(0.026).mul(smoothstep(-0.115, -0.165, p.y)).mul(smoothstep(-0.02, 0.05, p.z)))) as N;
    mats.soften(face, c);
  }
  const head = new THREE.Group();
  head.position.y = HEAD_UP;
  neck.add(head);
  show(new THREE.Mesh(sculpt(headShape, [-0.23, -0.31, -0.21], [0.23, 0.23, 0.25], 0.0128), face), head);

  // ---- hair and moustache
  const part = (k: Kit, parent: THREE.Object3D) => { const g = k.build(); painted.push(g); return show(new THREE.Mesh(g, mats.flesh), parent); };
  const hair = part(new Kit().put(sculpt(hairShape, [-0.2, -0.16, -0.23], [0.2, 0.26, 0.21], 0.0142), { c: HAIR, r: 0.38 }), head);
  const LIP = -0.084; // the moustache grows from here
  const tache: THREE.Mesh = part(new Kit().put(sculpt(moustacheShape, [-0.11, -0.125, 0.11], [0.11, -0.05, 0.22], 0.006).translate(0, -LIP, -0.17), { c: TACHE, r: 0.55 }), head);
  tache.position.set(0, LIP, 0.17);
  // made on the day that somebody needs them
  let turban: THREE.Mesh | null = null, beard: THREE.Mesh | null = null, glasses: THREE.Mesh | null = null;
  const wearTurban = () => {
    turban = part(new Kit().put(sculpt(turbanShape, [-0.23, -0.05, -0.27], [0.23, 0.31, 0.23], 0.0135), { c: TURBAN, r: 0.82 }), head);
    beard = part(new Kit().put(sculpt(beardShape, [-0.16, -0.29, -0.04], [0.16, 0.08, 0.2], 0.0115), { c: TACHE, r: 0.6 }), head);
  };
  const wearGlasses = () => {
    const k = new Kit(), F = { c: 0x1d1511, r: 0.25 };
    for (const s of [-1, 1]) {
      k.put(new THREE.TorusGeometry(0.049, 0.0048, 8, 28), F, [s * 0.066, 0.006, 0.182], [0, s * 0.22, 0], [1.05, 0.92, 1]);
      k.pipe([[s * 0.116, 0.014, 0.17], [s * 0.158, 0.02, 0.1], [s * 0.176, 0.024, 0.0]], 0.0038, F, 6);
    }
    k.pipe([[-0.019, 0.012, 0.192], [0, 0.019, 0.198], [0.019, 0.012, 0.192]], 0.0042, F, 6);
    glasses = show(new THREE.Mesh(k.build(), mats.kit), head);
    glasses.castShadow = false;
  };

  let sari: THREE.Mesh[] | null = null;
  const wearSari = (s: Sari) => {
    sari = ([[s.head, head], [s.chest, chest], [s.legs, root], [s.wrist, handL], [s.wrist, handR]] as const).map(([g, parent]) => show(new THREE.Mesh(g, mats.flesh), parent));
    for (const m of sari) m.visible = false;
  };

  // ---- eyes, lids, brows: three draw calls for eight parts
  const eyeMat = new THREE.MeshStandardNodeMaterial({ roughness: 0.08 });
  {
    const g: N = normalize(normalGeometry);
    const off: N = vec2(g.x, g.y).length();
    const front: N = step(0, g.z);
    let c: N = mix(color(0xf4ece0), color(0xd9b9a4), smoothstep(0.55, 0.98, off));
    const iris: N = mix(color(0x6b3a1c), color(0x2a1409), smoothstep(0.24, 0.47, off));
    c = mix(c, iris, smoothstep(0.5, 0.465, off).mul(front));
    c = mix(c, color(0x060303), smoothstep(0.27, 0.235, off).mul(front));
    eyeMat.colorNode = c;
    const glint: N = smoothstep(0.972, 0.982, dot(normalize(normalWorld), normalize(vec3(0.5, 0.52, 0.78)))).mul(1.6);
    const small: N = smoothstep(0.991, 0.995, dot(normalize(normalWorld), normalize(vec3(0.52, -0.2, 0.86)))).mul(0.5);
    eyeMat.emissiveNode = vec3(1, 0.94, 0.85).mul(glint.add(small)).add(c.mul(0.1));
  }
  const EYE_R = 0.0405;
  const eyes = new THREE.InstancedMesh(new THREE.SphereGeometry(EYE_R, 24, 18), eyeMat, 2);
  const lidGeo = new Kit().put(new THREE.SphereGeometry(EYE_R + 0.0035, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2), { c: LID, r: 0.55 })
    .put(new THREE.TorusGeometry(EYE_R + 0.0028, 0.0032, 6, 28), { c: 0x2a150d, r: 0.7 }, [0, 0, 0], [Math.PI / 2, 0, 0]).build();
  const lids = new THREE.InstancedMesh(lidGeo, mats.flesh, 4);
  const browGeo = new Kit().put(sculpt(
    (x, y, z) => limb(x, y + x * x * 5.5, z + x * x * 5, [-0.044, 0, 0], [0.044, 0, 0], 0.0105, 0.0105) + Math.max(0, Math.abs(x) - 0.03) * 0.25 + 0.001 * Math.sin(x * 500 + y * 200),
    [-0.065, -0.035, -0.035], [0.065, 0.025, 0.02], 0.006), { c: BROW, r: 0.75 }).build();
  painted.push(lidGeo, browGeo);
  const brows = new THREE.InstancedMesh(browGeo, mats.flesh, 2);
  for (const o of [eyes, lids, brows]) show(o, head).castShadow = false;

  // ---- shirt, collar, legs, towel
  const shirt = new THREE.MeshStandardNodeMaterial();
  {
    const p: N = positionGeometry;
    const weave: N = texture(noise, vec2(p.x.add(p.z), p.y).mul(3)).b;
    const soft: N = texture(noise, vec2(p.x.add(p.z), p.y).mul(1.1)).r;
    const front: N = smoothstep(0.02, 0.05, p.z);
    const cloth: N = (uShirt as N).mul(weave.mul(0.2).add(0.86)).mul(soft.mul(0.25).add(0.86));
    let c: N = cloth;
    const stitch = (d: N, w = 0.0022): N => smoothstep(w, w * 0.4, abs(d)).mul(front);
    c = mix(c, uSeam as N, max(stitch(p.x.sub(0.017)), stitch(p.x.add(0.017))).mul(0.8)); // button strip
    const by: N = p.y.sub(0.02).div(0.082);
    const button: N = smoothstep(0.0068, 0.0052, vec2(p.x, by.fract().sub(0.5).mul(0.082)).length()).mul(front).mul(step(p.y, 0.37));
    c = mix(c, (uSeam as N).mul(0.6), button);
    // pocket with a pen in it
    const px: N = abs(p.x.sub(0.088)).sub(0.037), py: N = abs(p.y.sub(0.305)).sub(0.04);
    c = mix(c, uSeam as N, stitch(max(px, py), 0.0026).mul(0.9));
    c = mix(c, color(0x1c3f9a), smoothstep(0.0055, 0.004, abs(p.x.sub(0.108))).mul(step(abs(p.y.sub(0.347)), 0.022)).mul(front));
    // open neck: vest, then skin
    const v: N = p.y.sub(0.385).mul(0.62).sub(abs(p.x));
    c = mix(c, color(0xe9e4d8), smoothstep(-0.001, 0.001, v).mul(front));
    c = mix(c, uSkin as N, smoothstep(-0.001, 0.001, p.y.sub(0.425).sub(p.x.mul(p.x).mul(9))).mul(smoothstep(-0.001, 0.001, v)).mul(front));
    // a blouse: no buttons, a round neck with a gold line, a bare waist above the sari
    const neckline: N = p.y.sub(0.392).sub(p.x.mul(p.x).mul(5.5));
    let blouse: N = mix(cloth, color(0xe8ac38), smoothstep(0.011, 0.008, abs(neckline.add(0.004))).mul(step(-0.03, p.z)));
    blouse = mix(blouse, uSkin as N, max(smoothstep(-0.001, 0.001, neckline).mul(step(-0.03, p.z)), smoothstep(0.176, 0.174, p.y)));
    c = mix(c, blouse, uHer);
    shirt.colorNode = c;
    shirt.roughnessNode = float(0.86);
    mats.soften(shirt, c);
  }
  const torso = show(new THREE.Mesh(sculpt(torsoShape, [-0.27, -0.1, -0.18], [0.27, 0.57, 0.22], 0.02), shirt), chest);
  const collar = part(new Kit().put(sculpt(collarShape, [-0.14, 0.4, -0.14], [0.14, 0.53, 0.12], 0.0098), { c: COLLAR, r: 0.85 }), chest);
  const towel = show(new THREE.Mesh(towelShape(), towelMaterial(noise, mats, uCloth, uCheck)), chest);
  {
    const k = new Kit();
    k.put(sculpt(legsShape, [-0.21, -0.28, -0.12], [0.21, 0.12, 0.42], 0.021), { c: TROUSERS, r: 0.9 });
    for (const s of [-1, 1]) {
      k.bar([s * 0.1, -0.24, 0.32], [s * 0.1, -0.315, 0.315], 0.032, { c: SKIN, r: 0.6 }, 10);
      k.put(new THREE.CapsuleGeometry(0.036, 0.09, 4, 12), { c: SKIN, r: 0.6 }, [s * 0.105, -0.325, 0.365], [Math.PI / 2, 0, 0], [1.1, 1, 0.75]);
      for (let i = 0; i < 4; i++) k.ball(0.0125, [s * 0.105 + (i - 1.5) * 0.02, -0.33, 0.443 - Math.abs(i - 1.2) * 0.006], { c: SKIN, r: 0.6 }, [1, 0.9, 1.3], 8);
      k.put(new THREE.CapsuleGeometry(0.046, 0.115, 3, 14), { c: 0x2b1a10, r: 0.7 }, [s * 0.105, -0.357, 0.36], [Math.PI / 2, 0, 0], [1.05, 1.1, 0.32]);
      k.ring(0.042, 0.007, [s * 0.105, -0.338, 0.39], { c: 0x3b2413, r: 0.5 }, [0, 0, 0], 14);
    }
    seated = part(k, root);
  }
  let skirt = false, facing = false;
  let standing: THREE.Mesh[] | null = null; // left leg, right leg
  let knees: ReturnType<typeof bendable>[] = [];
  const leg = (s: number) => sculpting(standShape(s), [s > 0 ? -0.06 : -0.23, -0.64, -0.14], [s > 0 ? 0.23 : 0.06, 0.13, 0.17], 0.021);
  const makeStanding = (legs = [atOnce(leg(1)), atOnce(leg(-1))]) => {
    standing = [1, -1].map((s, i) => {
      const k = new Kit();
      k.put(legs[i]!, { c: TROUSERS, r: 0.9 });
      const z = s > 0 ? 0.07 : 0.015, turn = s * 0.28, X = s * 0.112;
      k.bar([X, -0.56, z - 0.035], [X, -0.635, z - 0.04], 0.032, { c: SKIN, r: 0.6 }, 10);
      k.put(new THREE.CapsuleGeometry(0.036, 0.09, 4, 12), { c: SKIN, r: 0.6 }, [X, -0.643, z + 0.012], [Math.PI / 2, 0, -turn], [1.1, 1, 0.75]);
      for (let i = 0; i < 4; i++) { const a = (i - 1.5) * 0.02, b = 0.078 - Math.abs(i - 1.2) * 0.006; k.ball(0.0125, [X + a * Math.cos(turn) + b * Math.sin(turn), -0.648, z + 0.012 + b * Math.cos(turn) - a * Math.sin(turn)], { c: SKIN, r: 0.6 }, [1, 0.9, 1.3], 8); }
      k.put(new THREE.CapsuleGeometry(0.046, 0.115, 3, 14), { c: 0x2b1a10, r: 0.7 }, [X, -0.675, z + 0.008], [Math.PI / 2, 0, -turn], [1.05, 1.1, 0.32]);
      k.ring(0.042, 0.007, [X + 0.03 * Math.sin(turn), -0.656, z + 0.036], { c: 0x3b2413, r: 0.5 }, [0, turn, 0], 14);
      return part(k, root);
    });
    for (const leg of standing) leg.scale.set(skirt ? 0.72 : 1, 1, skirt ? 0.55 : 1); // inside the skirt
    knees = standing.map((leg, i) => bendable(leg.geometry, i ? -1 : 1));
    if (last) for (const leg of standing) recolour(leg.geometry, last);
  };

  // ---- arms
  const upperGeo = new Kit()
    .put(sculpt((x, y, z) => {
      let d = limb(x, y, z, [0, 0, 0], [0, -0.13, 0], 0.07, 0.062);
      return meet(d, -0.142 - y, 0.016) + 0.002 * Math.sin(y * 90 + x * 40);
    }, [-0.09, -0.16, -0.09], [0.09, 0.09, 0.09], 0.0125), { c: KHAKI, r: 0.86 })
    .put(new THREE.CapsuleGeometry(0.043, UPPER - 0.1, 4, 14), { c: SKIN, r: 0.58 }, [0, -0.145, 0]).build();
  const uppers = new THREE.InstancedMesh(upperGeo, mats.flesh, 2);
  const foreGeo = new Kit().put(new THREE.LatheGeometry(
    [[0, 0.045], [0.026, 0.036], [0.041, 0.012], [0.044, -0.03], [0.041, -0.09], [0.033, -0.16], [0.0285, -FORE + 0.005], [0.02, -FORE - 0.012], [0, -FORE - 0.016]].map(([x, y]) => new THREE.Vector2(x, y)), 16), { c: SKIN, r: 0.58 }).build();
  const fores = new THREE.InstancedMesh(foreGeo, mats.flesh, 2);
  show(uppers, root);
  show(fores, root);
  const handGeo = sculpt(handShape, [-0.09, -0.045, -0.03], [0.06, 0.18, 0.045], 0.0068);
  const leftKit = new Kit().put(handGeo.clone(), { c: SKIN, r: 0.58 })
    .lathe([[0.029, -0.011], [0.033, -0.009], [0.033, 0.009], [0.029, 0.011]], [0, -0.036, 0], { c: 0xc9ccd2, r: 0.25, m: 1 }, 18, undefined, [1, 1, 0.9])
    .put(new THREE.CylinderGeometry(0.018, 0.018, 0.01, 18), { c: 0xd9b65a, r: 0.25, m: 1 }, [0, -0.036, -0.032], [Math.PI / 2, 0, 0])
    .put(new THREE.CylinderGeometry(0.0145, 0.0145, 0.002, 18), { c: 0xf7f4ea, r: 0.2 }, [0, -0.036, -0.0378], [Math.PI / 2, 0, 0]);
  const mirrored = handGeo;
  mirrorX(mirrored);
  const rightKit = new Kit().put(mirrored, { c: SKIN, r: 0.58 });
  for (const y of [-0.03, -0.036, -0.042]) rightKit.ring(0.0285, 0.0032, [0, y, 0], { c: y === -0.036 ? 0xf2c230 : 0xc21f1f, r: 0.8 }, [Math.PI / 2, 0, 0], 16);
  const handL = new THREE.Group(), handR = part(rightKit, root);
  root.add(handL);
  const openHand = part(leftKit, handL);
  let finger: THREE.Mesh | null = null; // made before it is needed
  const makeFinger = (g: THREE.BufferGeometry) => {
    finger = part(new Kit().put(g, { c: SKIN, r: 0.58 })
      .lathe([[0.029, -0.011], [0.033, -0.009], [0.033, 0.009], [0.029, 0.011]], [0, -0.036, 0], { c: 0xc9ccd2, r: 0.25, m: 1 }, 18, undefined, [1, 1, 0.9]), handL);
    if (last) recolour(finger.geometry, last);
    finger.visible = false;
  };
  // small clouds from his ears
  const steam = show(new THREE.InstancedMesh(new Kit().ball(1, [0, 0, 0], { c: 0xffffff, r: 1, g: 0.35 }, 1, 10).build(), mats.kit, 8), root) as THREE.InstancedMesh;
  steam.castShadow = steam.receiveShadow = false;
  steam.visible = false;
  painted.push(upperGeo, foreGeo);

  // ---------------------------------------------------------------- life
  const n = KEYS.length;
  const now = new Float32Array(n), vel = new Float32Array(n), goal = new Float32Array(n);
  const stiff = new Float32Array(n), damp = new Float32Array(n);
  KEYS.forEach((k, i) => {
    const [s, d] = FEEL[k] ?? [70, 0.82];
    stiff[i] = s;
    damp[i] = 2 * d * Math.sqrt(s);
  });
  const put = (p: Pose) => { for (const k in p) goal[at[k as Key]] = p[k as Key]!; };
  put(REST);
  put(POSES.idle);
  now.set(goal);

  const rnd = dice(99);
  let state: NpcState = "idle", since = 0;
  let level = 0, voice = 0, slow = 0;
  let blinkAt = 1.4, blink = 0;
  let glanceAt = 2, glanceX = 0, glanceY = 0;
  let gestureAt = 0, gesture = 0;
  let boredAt = 2, bored = 0, habit = HABITS.length - 1;
  let interest: THREE.Vector3 | null = null, interestFrom = -99, clock = 0;
  let cross = false, free = 0, way: number | null = null, gait = 0, pace = 0;
  let tell = 0, tellAt = 0, waits = false, sighAge = 99, warmAge = 99, heat = 0, nodAge = 99, tilts = false;

  let beat: number | null = null, lastHit = 16, style: Style = "kuthu", steps: Steps = "ride", move: Move | null = null, bent = false;

  const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), v4 = new THREE.Vector3(), pole = new THREE.Vector3();
  const q1 = new THREE.Quaternion(), e1 = new THREE.Euler(0, 0, 0, "YXZ"), m1 = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1), browSize = new THREE.Vector3(1, 1, 1);
  const headM = new THREE.Matrix4(), chestM = new THREE.Matrix4(), inv = new THREE.Matrix4();
  const bx = new THREE.Vector3(), by = new THREE.Vector3(), bz = new THREE.Vector3();

  const bone = (mesh: THREE.InstancedMesh, i: number, from: THREE.Vector3, to: THREE.Vector3, hint: THREE.Vector3) => {
    by.subVectors(from, to).normalize();
    bz.copy(hint).addScaledVector(by, -hint.dot(by)).normalize();
    bx.crossVectors(by, bz);
    m1.makeBasis(bx, by, bz).setPosition(from);
    mesh.setMatrixAt(i, m1);
  };
  const shoulder = new THREE.Vector3(), elbow = new THREE.Vector3(), wrist = new THREE.Vector3(), fingers = new THREE.Vector3(), palm = new THREE.Vector3();
  const arm = (i: 0 | 1, target: THREE.Vector3, f: THREE.Vector3, p: THREE.Vector3, mesh: THREE.Object3D) => {
    const s = i === 0 ? 1 : -1;
    shoulder.set(s * (SHOULDER_X + 0.004), SHOULDER_Y + (move?.shrug[i] ?? 0), 0).applyMatrix4(chestM);
    v1.subVectors(target, shoulder);
    const reach = Math.min(v1.length(), (UPPER + FORE) * 0.995);
    v1.normalize();
    wrist.copy(shoulder).addScaledVector(v1, reach);
    const a = (UPPER * UPPER - FORE * FORE + reach * reach) / (2 * reach);
    const h = Math.sqrt(Math.max(0, UPPER * UPPER - a * a));
    pole.set(s * 0.75, -0.75, -0.35);
    pole.addScaledVector(v1, -pole.dot(v1)).normalize();
    elbow.copy(shoulder).addScaledVector(v1, a).addScaledVector(pole, h);
    bone(uppers, i, shoulder, elbow, pole);
    bone(fores, i, elbow, wrist, pole);
    by.copy(f).normalize();
    bz.copy(p).addScaledVector(by, -p.dot(by)).normalize();
    bx.crossVectors(by, bz);
    m1.makeBasis(bx, by, bz);
    mesh.quaternion.setFromRotationMatrix(m1);
    mesh.position.copy(wrist);
  };

  const setState = (s: NpcState, again = false) => {
    if (s === state && !again) return;
    state = s;
    since = 0;
    put(REST);
    put(POSES[s]);
    if (cross && s !== "angry" && s !== "leaving") {
      put({ browL: -0.65, browR: -0.75, browTilt: -1.1, smile: -0.7, squint: 0.3 });
      if (s === "listening" || s === "annoyed") put({ ...WAITS, lEar: 0, headYaw: -0.12, headRoll: 0.1, look: 1 });
    }
    gestureAt = 0.2;
    tell = tellAt = 0;
    waits = false;
    bored = 0;
    boredAt = 1.6 + rnd() * 1.6;
    if (s === "confused" || s === "happy" || s === "listening") blinkAt = 0.12; // people blink when their mind changes
    if (calm) { now.set(goal); vel.fill(0); }
  };

  const update: Driver["update"] = (t, dt, camera, gripL, gripR) => {
    since += dt;
    clock = t;
    const life = calm ? 0 : 1; // reduced motion: poses, no movement

    // voice: fast up, slower down, so the mouth reads as speech and not as a flicker
    if (state === "listening") level = voice = slow = 0;
    voice += (level - voice) * (1 - Math.exp(-dt * (level > voice ? 38 : 17)));
    slow += (level - slow) * (1 - Math.exp(-dt * 3));

    // ---- habits of each state
    let flick = 0, addYaw = 0, addPitch = 0, addRoll = 0, twistHand = 0, sway = 0;
    move = beat === null ? null : moveAt(beat + 0.12, lastHit, style, steps); // his body is a little late, so he starts a little early
    if (move) {
      const { l, r, hip, lean, side, twist, headYaw, headPitch, headRoll, browL, browR, smile, squint } = move;
      put({ ...hand("l", ...l), ...hand("r", ...r), lean, side, twist, headYaw, headPitch, headRoll, browL, browR, smile, squint, look: 1, browTilt: 0.3, lid: 0.95, round: 0, lEar: 0, rGrip: 0, lGrip: 0 });
      hipTo.set(...hip).multiplyScalar(uHer.value ? 0.6 : 1);
      if (uHer.value) { hipTo.x *= 1.6; hipTo.z = 0; } // a sari hides the knees, so her hips say it
    } else if (state === "idle" && calm) { /* he sits still */ }
    else if (state === "idle") {
      if ((boredAt -= dt) < 0) {
        bored = bored ? 0 : 1;
        put(REST);
        put(POSES.idle);
        if (bored) { habit = (habit + 1 + Math.floor(rnd() * (HABITS.length - 1))) % HABITS.length; put(HABITS[habit]!.pose); }
        boredAt = bored ? HABITS[habit]!.s : 1.6 + rnd() * 2.6;
      }
      if (bored && habit === 1) twistHand = Math.sin(t * 17) * 0.22; // scratch, scratch
      if (bored && habit === 4) addPitch = Math.sin(t * 6) * 0.05;
    } else if (state === "angry") {
      // he goes from one gesture to the next while he has something to say; then he waits, with hands on his hips
      const loud = Math.min(1, slow * 3), wasWaiting = waits;
      waits = !calm && since > 2.4 && slow < 0.05;
      if (waits && !wasWaiting) { put(WAITS); goal[at.browL] = -0.6; }
      if (!waits && !calm && (wasWaiting || since >= tellAt)) {
        if (since > 0.05) tell = wasWaiting ? 0 : (tell + 1) % TELL.length;
        put(TELL[tell]!.pose);
        tellAt = since + TELL[tell]!.s;
      }
      const e = waits ? 0.25 : 0.65 + loud * 0.35;
      addYaw = Math.sin(t * 9.5) * 0.12 * e * life;
      addPitch = (Math.abs(Math.sin(t * 7.3)) * 0.09 * e + voice * 0.05) * life;
      addRoll = Math.sin(t * 5.1) * 0.05 * e * life;
      sway = Math.abs(Math.sin(t * 7.3)) * 0.016 * e;
    } else if (state === "talking") {
      if (!calm && (gestureAt -= dt) < 0) { gesture = (gesture + 1 + Math.floor(rnd() * (GESTURES.length - 1))) % GESTURES.length; gestureAt = 0.9 + rnd() * 1.3; put(GESTURES[gesture]!); }
      addPitch = (Math.sin(t * 5.2) * 0.03 + voice * 0.05) * life;
      addYaw = Math.sin(t * 1.7) * 0.05 * life;
      addRoll = Math.sin(t * 2.3) * 0.045 * life;
      sway = Math.sin(t * 6.1) * 0.014 * (0.3 + slow);
    } else if (state === "happy") {
      // the head wobble: yes, fine, agreed, all at once
      const w = Math.exp(-Math.max(0, since - 2.2) * 0.8) * 0.8 + 0.2;
      addRoll = Math.sin(since * 8.6) * 0.17 * w * life;
      addYaw = Math.sin(since * 8.6 + 0.9) * 0.05 * w * life;
      sway = Math.sin(since * 8.6) * 0.004;
    } else if (state === "annoyed") {
      // the hand throws your price over his shoulder, again and again
      const beat = since % 1.35;
      flick = (beat < 0.6 ? Math.sin((beat / 0.6) * Math.PI) : 0) * life;
      addYaw = (Math.sin(since * 9) * (0.16 * Math.exp(-since * 0.8) + 0.055)) * life; // no, no, no
      addPitch = -flick * 0.09;
      addRoll = flick * 0.07;
      sway = Math.abs(Math.sin(t * 7.6)) * 0.009; // his knees cannot keep still
      goal[at.look] = !calm && Math.sin(t * 0.55) > 0.45 ? 0.35 : 0.95; // looks away, comes back
      goal[at.awayYaw] = -0.4;
    } else if (state === "confused") {
      twistHand = Math.sin(since * 7.5) * 0.75 * (since < 1.8 ? 1 : 0.25 + 0.25 * Math.sin(t * 0.7)) * life; // "enu?" with the wrist
      addRoll = Math.sin(t * 1.3) * 0.025 * life;
    } else if (state === "listening") {
      addPitch = Math.sin(t * 2.1) * 0.02 * life; // small nods: go on
      addRoll = Math.sin(t * 0.9) * 0.02 * life;
    }

    // ---- a thing lands beside him: a fast jump, then his hand asks "this?"
    const seen = interest && state !== "leaving" ? t - interestFrom : 99;
    const shock = seen < 2.5 ? Math.min(1, seen / 0.08) * Math.exp(-Math.max(0, seen - 0.45) * 3.4) * life : 0;
    const jump = seen < 0.34 ? Math.sin((seen / 0.34) * Math.PI) * 0.05 * life : 0;
    const showing = state === "listening" ? 0 : smooth(0.22, 0.5, seen) * (1 - smooth(2.5, 3.0, seen));
    if (shock > 0.5) blinkAt = Math.max(blinkAt, 0.5);

    // ---- he turns to where he walks, and to you when he stands there
    goal[at.yaw] = way !== null ? now[at.yaw]! + turnTo(way, now[at.yaw]!) : state === "leaving" && !facing ? POSES.leaving.yaw! : REST.yaw!;
    if (state === "leaving") { goal[at.look] = goal[at.smile] = facing ? 1 : 0; goal[at.lGrip] = facing ? 0 : 1; }
    if (calm && free > 0) now[at.yaw] = goal[at.yaw]!;

    // ---- springs. Two small steps keep them stable on a slow frame.
    const h = Math.min(dt, 0.05) / 2;
    for (let s = 0; s < 2; s++)
      for (let i = 0; i < n; i++) {
        const k = move && i > at.yaw ? DANCE : stiff[i]!, d = move && i > at.yaw ? DANCE_DAMP : damp[i]!;
        vel[i]! += ((goal[i]! - now[i]!) * k - vel[i]! * d) * h;
        now[i]! += vel[i]! * h;
      }

    // ---- breath
        const quick = cross ? 5.2 : state === "annoyed" ? 2.7 : 1.75;
    const breath = calm ? 0.5 : Math.sin(t * quick) * 0.5 + 0.5;
    // the long breath out after "sorry": up, then everything sinks
    sighAge += dt;
    warmAge += dt;
    nodAge += dt;
    const half = (from: number, long: number) => (nodAge > from && nodAge < from + long ? Math.sin(((nodAge - from) / long) * Math.PI) : 0) * life;
    if (tilts) addRoll += half(0, 1.1) * 0.17;
    else addPitch += half(0, 0.4) * 0.24 + half(0.4, 0.36) * 0.14;
    const fill = calm ? 0 : smooth(0, 0.3, sighAge) * (1 - smooth(0.32, 0.85, sighAge)), sink = calm ? 0 : smooth(0.35, 0.85, sighAge) * (1 - smooth(1.1, 1.7, sighAge));
    const kind = smooth(0, 0.2, warmAge) * (1 - smooth(1.25, 1.65, warmAge));
    const bow = calm ? kind * 0.5 : (Math.sin(Math.min(1, warmAge / 0.62) * Math.PI) * 0.75 + (warmAge > 0.62 ? Math.sin(Math.min(1, (warmAge - 0.62) / 0.5) * Math.PI) * 0.4 : 0)) * (warmAge < 1.2 ? 1 : 0);
    const stride = Math.sin(gait) * pace, bob = Math.abs(Math.cos(gait)) * pace;
    chest.position.y = now[at.rise]! + sway * life + breath * (cross ? 0.009 : 0.004) + jump + bob * 0.035 + fill * 0.03 - sink * 0.025;
    const air = uHer.value ? 0.2 : 1; // a sari does not stretch
    torso.scale.set(1 + (breath * 0.012 + fill * 0.05) * air, 1 + breath * 0.004, 1 + (breath * 0.028 + fill * 0.1) * air);
    const quickly = 1 - Math.exp(-dt * 22);
    hips.lerp(move ? hipTo : ZERO, quickly);
    turned += ((move?.yaw ?? 0) - turned) * (1 - Math.exp(-dt * 12));
    chest.position.set(hips.x, chest.position.y + hips.y, hips.z);
    root.rotation.set(0, now[at.yaw]! + turned + (move?.spin ?? 0) * Math.PI * 2, stride * 0.05, "YXZ");
    if (standing) {
      const wide = uHer.value ? 0.16 : 0.55; // a sari allows small steps
      standing[0]!.rotation.x = -stride * wide; standing[1]!.rotation.x = stride * wide; for (const leg of standing) leg.position.y = bob * 0.03;
      const her = uHer.value > 0;
      standing.forEach((leg, i) => { const f = move?.feet[i]; feet[i]!.lerp(f ? v1.set(...f) : ZERO, quickly); if (her) leg.position.y += feet[i]!.y * 0.35; });
      const moves = !her && (move !== null || hips.lengthSq() + feet[0]!.lengthSq() + feet[1]!.lengthSq() > 1e-6);
      if (moves || bent) knees.forEach((k, i) => k(moves ? hips : ZERO, moves ? feet[i]! : ZERO));
      bent = moves;
    }
    if (sari) { // the hem stays on the ground while her hips go down and to the side
      const skirt = sari[2]!;
      skirt.position.set(hips.x, hips.y, 0);
      skirt.scale.y = 1 + hips.y / 0.66;
      skirt.rotation.z = -Math.atan(hips.x / 0.66);
    }
    chest.rotation.set(now[at.lean]! - shock * 0.2 + Math.sin(t * 0.6) * 0.01 * life - fill * 0.12 + sink * 0.12 + bow * 0.1 + pace * 0.1, now[at.twist]! - stride * 0.16, now[at.side]! + Math.sin(t * 0.43) * 0.012 * life - stride * 0.05, "YXZ");
    chest.updateMatrix();
    chestM.copy(chest.matrix);

    // ---- anger goes to his head, and out at his ears
    heat += ((cross && sighAge > 0.4 ? 1 : 0) - heat) * (calm ? 1 : 1 - Math.exp(-dt * 3));
    uHot.value = heat;

    // ---- where he looks
    root.updateWorldMatrix(true, false);
    inv.copy(root.matrixWorld).invert();
    v2.set(0, NECK_Y + HEAD_UP, 0).applyMatrix4(chestM); // head, in his frame
    const curious = interest && state !== "leaving" ? Math.min(1, seen * 9) * (seen < 0.85 ? 1 : seen < 1.6 ? 0 : seen < 2.6 ? 1 : Math.sin(seen * 0.8) > 0.55 ? 0.8 : 0) : 0;
    v1.copy(camera).applyMatrix4(inv).sub(v2);
    if (interest && curious > 0) { v3.copy(interest).applyMatrix4(inv).sub(v2); v1.normalize().multiplyScalar(1 - curious).addScaledVector(v3.normalize(), curious); }
    const seeYaw = Math.atan2(v1.x, v1.z), seePitch = -Math.atan2(v1.y, Math.hypot(v1.x, v1.z));
    const look = now[at.look]! * (way === null ? 1 : Math.abs(turnTo(way, seeYaw + root.rotation.y)) > 1.2 ? 0 : 1);
    const wantYaw = (now[at.awayYaw]! - 0) * (1 - look) + seeYaw * look;
    const wantPitch = now[at.awayPitch]! * (1 - look) + seePitch * look;
    neckYaw += (wantYaw - neckYaw) * (calm ? 1 : 1 - Math.exp(-dt * 7.5));
    neckPitch += (wantPitch - neckPitch) * (calm ? 1 : 1 - Math.exp(-dt * 7.5));
    const hy = Math.max(-1.25, Math.min(1.25, neckYaw * 0.86)) + now[at.headYaw]! + addYaw;
    const hp = neckPitch * 0.8 + now[at.headPitch]! + addPitch + bow * 0.3 - fill * 0.22 + sink * 0.22;
    neck.rotation.set(hp - now[at.lean]! * 0.9, hy - now[at.twist]!, now[at.headRoll]! + addRoll - now[at.side]!, "YXZ");
    neck.updateMatrix();

    // eyes are faster than the neck: they arrive first, the head follows
    if ((glanceAt -= dt) < 0) { glanceAt = 0.7 + rnd() * 2.2; glanceX = (rnd() - 0.5) * 0.13; glanceY = (rnd() - 0.5) * 0.08; }
    const ex = Math.max(-0.55, Math.min(0.55, wantYaw - hy + glanceX * life));
    const ey = Math.max(-0.35, Math.min(0.35, wantPitch - hp + glanceY * life));
    eyeX += (ex - eyeX) * (calm ? 1 : 1 - Math.exp(-dt * 26));
    eyeY += (ey - eyeY) * (calm ? 1 : 1 - Math.exp(-dt * 26));

    // ---- blink
    if (!calm && (blinkAt -= dt) < 0) { blink = 1; blinkAt = rnd() < 0.15 ? 0.22 : 1.8 + rnd() * 3.4; }
    blink = Math.max(0, blink - dt / 0.17);
    const shut = blink > 0 ? Math.sin(Math.min(1, blink) * Math.PI) : 0;
    if (move) tache.position.y = LIP + Math.max(0, voice - 0.15) * 0.006 + pulse(beat! * 2, 5) * 0.007;
    const seenOpen = (now[at.lid]! + shock * 0.22) * (1 - shut) * (1 - Math.max(fill, sink) * 0.75) * (1 - kind * 0.2);
    const tilted = now[at.browTilt]! * (1 - kind) + kind * 0.2;
    for (let i = 0; i < 2; i++) {
      const s = i === 0 ? 1 : -1, winks = i === 0 ? (move?.wink ?? 0) : 0, open = seenOpen * (1 - winks);
      v3.set(s * 0.066, 0.01, 0.1285);
      q1.setFromEuler(e1.set(eyeY, eyeX, 0));
      eyes.setMatrixAt(i, m1.compose(v3, q1, one));
      const tilt = -tilted * 0.14 * s;
      q1.setFromEuler(e1.set(0.42 - open * 1.12 + eyeY * 0.5, s * 0.1, tilt));
      lids.setMatrixAt(i, m1.compose(v3, q1, one));
      q1.setFromEuler(e1.set(Math.PI + 0.62 - now[at.squint]! * 0.5 - shut * 0.18 - winks * 0.42, s * 0.1, 0));
      lids.setMatrixAt(i + 2, m1.compose(v3, q1, one));
      const up = now[i === 0 ? at.browL : at.browR]! * (1 - shock) * (1 - kind) + shock * 1.5 + kind * 0.6;
      v3.set(s * (0.067 - Math.max(0, -tilted) * 0.008), 0.077 + up * 0.017 - Math.max(0, now[at.squint]!) * 0.003 + voice * 0.004, 0.156 - Math.max(0, up) * 0.006);
      q1.setFromEuler(e1.set(-0.1, s * 0.34, s * (-0.1 - tilted * 0.3)));
      brows.setMatrixAt(i, m1.compose(v3, q1, browSize));
    }
    eyes.instanceMatrix.needsUpdate = lids.instanceMatrix.needsUpdate = brows.instanceMatrix.needsUpdate = true;

    // ---- mouth. A few shapes per second, not only up and down.
    const shape = 0.5 + 0.5 * Math.sin(t * 11.3 + Math.sin(t * 4.1) * 2);
    const grin = move ? 0.25 : state === "happy" ? 0.4 : 0;
    uOpen.value = state === "listening" ? 0 : Math.min(1, Math.max(voice * (0.82 + shape * 0.3), shock * 0.62, sink * 0.3, grin * Math.min(1, since * 4) * (1 - voice)));
    uRound.value = Math.max(shock * 1.15, sink * 1.2, Math.max(0, now[at.round]! * (1 - voice)) + voice * (1 - shape) * 0.55);
    const smile = now[at.smile]! + (1 - now[at.smile]!) * kind;
    uSmile.value = smile * (1 - voice * 0.45);
    uBlush.value = Math.max(0, smile);
    if (beard) beard.position.y = -0.018 * uOpen.value;

    // ---- arms
    headM.compose(head.position, q1.identity(), one).premultiply(neck.matrix).premultiply(chestM);
    // left
    v4.set(now[at.lx]!, now[at.ly]!, now[at.lz]!).applyMatrix4(chestM);
    if (state === "talking") { v4.y += (voice * 0.03 + Math.sin(t * 5.3) * 0.01) * life; v4.z += Math.sin(t * 4.1) * 0.012 * life; }
    const ear = now[at.lEar]!;
    if (state === "idle" && bored && habit === 1) v4.y += Math.sin(t * 17) * 0.014 * life;
    if (ear > 0.001) { v3.set(0.222, -0.1, -0.03).applyMatrix4(headM); v4.lerp(v3, ear); }
    const gl = now[at.lGrip]! * (1 - free);
    if (gl > 0.001) { v3.copy(gripL).applyMatrix4(inv); v4.lerp(v3, gl); }
    fingers.set(now[at.lfx]!, now[at.lfy]!, now[at.lfz]!);
    palm.set(now[at.lpx]!, now[at.lpy]!, now[at.lpz]!);
    if (gl > 0.001) { fingers.lerp(v3.set(0, -0.25, 1), gl); palm.lerp(v3.set(0, -1, -0.3), gl); }
    if (twistHand) palm.applyAxisAngle(v3.copy(fingers).normalize(), twistHand);
    if (showing > 0.001 && interest) {
      // an open hand towards the thing
      shoulder.set(SHOULDER_X, SHOULDER_Y, 0).applyMatrix4(chestM);
      v1.copy(interest).applyMatrix4(inv).sub(shoulder).normalize();
      v4.lerp(v3.copy(shoulder).addScaledVector(v1, 0.385).add(v2.set(0.02, 0.05 + Math.sin(t * 7) * 0.006 * life, 0)), showing);
      fingers.lerp(v3.copy(v1).add(v2.set(0, 0.25, 0)), showing);
      palm.lerp(v3.set(-0.25, 1, -0.1), showing);
    }
    if (state === "angry" && !waits && pace < 0.5) {
      const g = TELL[tell]!, beat = calm ? 0 : 1;
      if (tell === 0) { const w = Math.sin(t * 12.5) * beat; v4.x += w * 0.045; fingers.x -= w * 0.42; } // no, no, no
      else if (tell === 1) v4.z += (Math.max(0, Math.sin(t * 12)) * 0.055 - 0.02) * beat; // you!
      else v4.y += Math.abs(Math.sin(t * 8)) * 0.04 * beat;
      showFinger(g.point);
    } else showFinger(move?.point ?? false);
    // when he goes, he waves the deal away first
    if (state === "leaving" && !facing) flick = life * smooth(0.02, 0.16, since) * (1 - smooth(0.5, 0.75, since)) * (0.6 + 0.4 * Math.sin(since * 16));
    if (flick > 0.001) {
      v4.lerp(v3.set(0.42, 0.52, 0.1).applyMatrix4(chestM), flick);
      fingers.lerp(v3.set(0.85, 0.35, -0.35), flick);
      palm.lerp(v3.set(0.35, -0.2, 0.9), flick);
    }
    if (kind > 0.001) {
      v4.lerp(v3.set(0.035, 0.3, 0.185).applyMatrix4(chestM), kind);
      fingers.lerp(v3.set(-0.92, 0.35, 0.05), kind);
      palm.lerp(v3.set(0.1, 0.05, -1), kind);
    }
    // "leave it": the hand goes up beside his face and drops away
    const bye = state === "leaving" && facing ? smooth(0, 0.18, since) : 0;
    const wave = calm ? 0 : Math.max(bye, smooth(0.6, 0.85, sighAge) * (1 - smooth(1.35, 1.7, sighAge)));
    if (wave > 0.001) {
      const w = Math.sin((sighAge - 0.6) * 13);
      v4.lerp(v3.set(0.33 + w * 0.04, 0.44, 0.22).applyMatrix4(chestM), wave);
      fingers.lerp(v3.set(0.25 + w * 0.5, 0.9, 0.35 - w * 0.25), wave);
      palm.lerp(v3.set(-0.2, -0.3, 1), wave);
    }
    if (pace > 0.01) {
      // he walks: the arms go against the legs
      v4.lerp(v3.set(0.25, 0.1, 0.06 - stride * 0.22).applyMatrix4(chestM), pace * (1 - wave) * (1 - kind));
      fingers.lerp(v3.set(0.05, -0.8, 0.5), pace * (1 - wave) * (1 - kind));
      palm.lerp(v3.set(-1, 0, 0.1), pace * (1 - wave) * (1 - kind));
    }
    arm(0, v4, fingers, palm, handL);
    // right
    v4.set(now[at.rx]!, now[at.ry]!, now[at.rz]!).applyMatrix4(chestM);
    const gr = now[at.rGrip]! * (1 - free);
    if (free > 0 && state !== "angry" && !move) v4.lerp(v3.set(-0.235, 0.05, 0.03).applyMatrix4(chestM), free); // no bar to hold: the hand goes to his hip
    // sideways on the seat, his right hand rests on the near end of the bar; when he drives, it takes the far end
    const drive = Math.max(0, Math.min(1, 1 - now[at.yaw]!));
    v3.copy(gripL).lerp(gripR, drive).applyMatrix4(inv);
    v4.lerp(v3, gr);
    fingers.set(now[at.rfx]!, now[at.rfy]!, now[at.rfz]!);
    palm.set(now[at.rpx]!, now[at.rpy]!, now[at.rpz]!);
    if (free > 0 && state !== "angry" && !move) { fingers.lerp(v3.set(0.55, -0.62, 0.45), free); palm.lerp(v3.set(0.75, 0.2, 0.55), free); }
    if (state === "angry" && !waits && tell === 2 && !calm) v4.y += Math.abs(Math.sin(t * 8)) * 0.04;
    fingers.lerp(v3.set(-0.55 * (1 - drive), -0.3, 0.8), gr);
    palm.lerp(v3.set(0, -1, -0.3), gr);
    if (pace > 0.01) {
      v4.lerp(v3.set(-0.25, 0.1, 0.06 + stride * 0.22).applyMatrix4(chestM), pace);
      fingers.lerp(v3.set(-0.05, -0.8, 0.5), pace);
      palm.lerp(v3.set(1, 0, 0.1), pace);
    }
    arm(1, v4, fingers, palm, handR);
    uppers.instanceMatrix.needsUpdate = fores.instanceMatrix.needsUpdate = true;

    // ---- steam
    steam.visible = heat > 0.4 && !calm && state === "angry";
    if (steam.visible) {
      for (let i = 0; i < 8; i++) {
        const u = (t * 1.15 + (i >> 1) * 0.25 + (i & 1) * 0.12) % 1, side = i & 1 ? 1 : -1;
        const size = 0.034 * Math.sin(Math.PI * Math.min(1, u * 1.15)) * (0.6 + u) * smooth(0.4, 0.9, heat);
        v3.set(side * (0.205 + u * 0.13), 0.02 + u * u * 0.17, -0.01).applyMatrix4(headM);
        steam.setMatrixAt(i, m1.compose(v3, q1.identity(), v2.setScalar(Math.max(0.0001, size))));
      }
      steam.instanceMatrix.needsUpdate = true;
    }
  };
  const showFinger = (v: boolean) => { if (finger) { finger.visible = v; openHand.visible = !v; } };
  let neckYaw = 0, neckPitch = 0, eyeX = 0, eyeY = 0, turned = 0;
  const hips = new THREE.Vector3(), hipTo = new THREE.Vector3(), feet = [new THREE.Vector3(), new THREE.Vector3()];

  return {
    root,
    setState,
    update,
    mouth(l) { level = Number.isFinite(l) ? Math.max(0, Math.min(1, l)) : 0; },
    attend(p) { if (p === null || p !== interest || clock - interestFrom > 1) interestFrom = clock; interest = p; },
    headAt(out) { return head.getWorldPosition(out); },
    async prepare(breath, p) {
      if (!standing) {
        const legs = [await slowly(leg(1), breath), await slowly(leg(-1), breath)];
        if (!standing) { makeStanding(legs); for (const leg of standing!) leg.visible = false; }
      }
      if (!finger) {
        const g = await slowly(sculpting(pointShape, [-0.075, -0.045, -0.03], [0.055, 0.19, 0.068], 0.0068), breath);
        if (!finger) makeFinger(g);
      }
      if (p.sari && !sari) { const s = await slowly(makeSari(torsoShape, ...p.sari), breath); if (!sari) wearSari(s); }
    },
    stand(v, bye = false) {
      facing = bye;
      if (v && !standing) makeStanding();
      seated.visible = !v;
      if (standing) for (const leg of standing) leg.visible = v;
    },
    cross(v) { if (v !== cross) { cross = v; if (state !== "angry") setState(state, true); } },
    walk(f, to, st, pa) { free = f; way = to; gait = st; pace = pa; },
    sigh() { sighAge = 0; },
    warm() { warmAge = 0; },
    nod(kind) { nodAge = 0; tilts = kind === "tilt"; },
    dance(b, hit = 16, how = "kuthu", which = "ride") {
      lastHit = hit;
      style = how;
      steps = which;
      if (b === null && beat !== null) { beat = null; tache.position.y = LIP; setState(state, true); }
      beat = b;
    },
    dress(p) {
      const shade = (c: number, by: number) => new THREE.Color(c).multiplyScalar(by).getHex();
      uSkin.value.set(p.skin);
      uDark.value.set(p.skin).multiply(new THREE.Color().setRGB(0.42, 0.32, 0.27));
      uShirt.value.set(p.shirt);
      uSeam.value.set(shade(p.shirt, 0.4));
      uMark.value = p.mark ? 1 : 0;
      towel.visible = p.towel !== undefined;
      if (p.towel) { uCloth.value.set(p.towel[0]); uCheck.value.set(p.towel[1]); }
      if (p.turban !== undefined && !turban) wearTurban();
      if (p.glasses && !glasses) wearGlasses();
      const her = p.sari !== undefined;
      if (her && !sari) wearSari(atOnce(makeSari(torsoShape, ...p.sari!)));
      if (sari) for (const m of sari) m.visible = her;
      skirt = her;
      if (standing) for (const leg of standing) leg.scale.set(her ? 0.72 : 1, 1, her ? 0.55 : 1);
      uHer.value = her ? 1 : 0;
      browSize.set(her ? 0.9 : 1, her ? 0.62 : 1, 1);
      tache.visible = collar.visible = !her;
      hair.visible = p.turban === undefined && !her;
      if (turban && beard) turban.visible = beard.visible = p.turban !== undefined;
      if (glasses) glasses.visible = p.glasses === true;
      tache.scale.setScalar(p.tacheSize ?? 1);
      const pairs = [[SKIN, p.skin], [KHAKI, p.shirt], [COLLAR, shade(p.shirt, 0.88)], [TROUSERS, p.trousers ?? TROUSERS], [LID, shade(p.skin, 0.66)], [BROW, p.hair === HAIR ? BROW : p.tache], [HAIR, p.hair], [TACHE, p.tache], [TURBAN, p.turban ?? TURBAN]] as [number, number][];
      last = pairs;
      for (const g of painted) recolour(g, pairs);
    },
  };
}

/** Fast springs that still swing over a little: a dancer hits the beat, and a puppet would stop dead on it. */
const DANCE = 620, DANCE_DAMP = 2 * 0.68 * Math.sqrt(DANCE);
const ZERO = new THREE.Vector3();

/** Knees for a leg that was made in one piece. Give it the place of the hips and of the foot, both from where he stands at rest, and
 *  the trousers bend. The foot stays flat, and the knee goes out to the side. */
function bendable(g: THREE.BufferGeometry, s: number): (hips: THREE.Vector3, foot: THREE.Vector3) => void {
  const pos = g.getAttribute("position") as THREE.BufferAttribute, nor = g.getAttribute("normal") as THREE.BufferAttribute;
  const p0 = Float32Array.from(pos.array), n0 = Float32Array.from(nor.array), count = pos.count;
  const fwd = s > 0 ? 0.05 : 0;
  const hip = new THREE.Vector3(s * 0.07, 0, 0), knee = new THREE.Vector3(s * 0.096, -0.32, 0.02 + fwd), ankle = new THREE.Vector3(s * 0.11, -0.62, -0.02 + fwd);
  const L1 = hip.distanceTo(knee), L2 = knee.distanceTo(ankle);
  const thigh0 = knee.clone().sub(hip).normalize(), shin0 = ankle.clone().sub(knee).normalize();
  const weight = new Float32Array(count * 3); // how much of each point goes with the thigh, the shin and the foot. The rest goes with the hips.
  for (let i = 0; i < count; i++) {
    const y = p0[i * 3 + 1]!, low = smooth(-0.24, -0.4, y), foot = smooth(-0.585, -0.635, y), top = smooth(0, -0.13, y);
    weight.set([top * (1 - low), low * (1 - foot), foot], i * 3);
  }
  pos.setUsage(THREE.DynamicDrawUsage);
  nor.setUsage(THREE.DynamicDrawUsage);
  const A = new THREE.Vector3(), N = new THREE.Vector3(), K = new THREE.Vector3(), dir = new THREE.Vector3(), out = new THREE.Vector3();
  const q = new THREE.Quaternion(), a = new THREE.Matrix4(), b = new THREE.Matrix4(), m = new THREE.Matrix4();
  return (hips, foot) => {
    A.copy(hip).add(hips);
    N.copy(ankle).add(foot);
    dir.subVectors(N, A);
    const long = Math.max(0.12, Math.min(dir.length(), (L1 + L2) * 0.9995));
    dir.normalize();
    N.copy(A).addScaledVector(dir, long);
    const x = (L1 * L1 - L2 * L2 + long * long) / (2 * long);
    out.set(s * 0.8, 0.1, 1).addScaledVector(dir, -(s * 0.8 * dir.x + 0.1 * dir.y + dir.z)).normalize();
    K.copy(A).addScaledVector(dir, x).addScaledVector(out, Math.sqrt(Math.max(0, L1 * L1 - x * x)));
    a.makeRotationFromQuaternion(q.setFromUnitVectors(thigh0, dir.subVectors(K, A).normalize())).setPosition(A).multiply(m.makeTranslation(-hip.x, -hip.y, -hip.z));
    b.makeRotationFromQuaternion(q.setFromUnitVectors(shin0, dir.subVectors(N, K).normalize())).setPosition(K).multiply(m.makeTranslation(-knee.x, -knee.y, -knee.z));
    const E = a.elements, F = b.elements, P = pos.array, Q = nor.array, fx = N.x - ankle.x, fy = N.y - ankle.y, fz = N.z - ankle.z;
    for (let i = 0; i < count; i++) {
      const j = i * 3, X = p0[j]!, Y = p0[j + 1]!, Z = p0[j + 2]!, U = n0[j]!, V = n0[j + 1]!, W = n0[j + 2]!, wa = weight[j]!, wb = weight[j + 1]!, wf = weight[j + 2]!, wh = 1 - wa - wb - wf, still = wh + wf;
      for (let c = 0; c < 3; c++) {
        P[j + c] = wa * (E[c]! * X + E[4 + c]! * Y + E[8 + c]! * Z + E[12 + c]!) + wb * (F[c]! * X + F[4 + c]! * Y + F[8 + c]! * Z + F[12 + c]!)
          + wh * ((c === 0 ? X : c === 1 ? Y : Z) + (c === 0 ? hips.x : c === 1 ? hips.y : hips.z)) + wf * ((c === 0 ? X : c === 1 ? Y : Z) + (c === 0 ? fx : c === 1 ? fy : fz));
        Q[j + c] = wa * (E[c]! * U + E[4 + c]! * V + E[8 + c]! * W) + wb * (F[c]! * U + F[4 + c]! * V + F[8 + c]! * W) + still * (c === 0 ? U : c === 1 ? V : W);
      }
    }
    pos.needsUpdate = nor.needsUpdate = true;
  };
}

/** The short way round from one direction to another. */
const turnTo = (to: number, from: number): number => { const d = (to - from) % (Math.PI * 2); return d > Math.PI ? d - Math.PI * 2 : d < -Math.PI ? d + Math.PI * 2 : d; };
const smooth = (a: number, b: number, v: number): number => { const u = Math.max(0, Math.min(1, (v - a) / (b - a))); return u * u * (3 - 2 * u); };

function mirrorX(g: THREE.BufferGeometry): void {
  for (const name of ["position", "normal"]) {
    const a = g.getAttribute(name);
    for (let i = 0; i < a.count; i++) a.setX(i, -a.getX(i));
  }
  const ix = g.index!;
  for (let i = 0; i < ix.count; i += 3) {
    const b = ix.getX(i + 1);
    ix.setX(i + 1, ix.getX(i + 2));
    ix.setX(i + 2, b);
  }
}

/** The checked towel over his right shoulder. */
function towelShape(): THREE.BufferGeometry {
  const path = new THREE.CatmullRomCurve3([
    [-0.1, 0.1, 0.195], [-0.108, 0.2, 0.19], [-0.115, 0.32, 0.148], [-0.118, 0.42, 0.095], [-0.12, 0.482, 0.03],
    [-0.12, 0.492, -0.03], [-0.12, 0.45, -0.09], [-0.12, 0.33, -0.142], [-0.118, 0.2, -0.15],
  ].map((p) => new THREE.Vector3(...(p as V3))));
  const nu = 10, nv = 44, half = 0.052;
  const pos: number[] = [], uv: number[] = [], index: number[] = [];
  const p = new THREE.Vector3(), tan = new THREE.Vector3(), out = new THREE.Vector3(), side = new THREE.Vector3(1, 0, 0);
  for (const face of [1, -1]) {
    const base = pos.length / 3;
    for (let j = 0; j <= nv; j++) {
      path.getPointAt(j / nv, p);
      path.getTangentAt(j / nv, tan);
      out.crossVectors(tan, side).normalize().negate();
      if (out.y < -0.2) out.negate();
      for (let i = 0; i <= nu; i++) {
        const u = (i / nu) * 2 - 1;
        const fold = Math.sin(u * 5.2 + j * 0.05) * 0.0045 + face * 0.0035 - Math.abs(u) ** 6 * face * 0.003;
        const drop = -0.02 * u * u * (Math.abs(j / nv - 0.52) < 0.25 ? 1 : 0.2);
        pos.push(p.x + u * half, p.y + out.y * fold + drop, p.z + out.z * fold);
        uv.push(u * half, (j / nv) * 0.82);
      }
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const a = base + j * (nu + 1) + i, b = a + nu + 1;
      if (face > 0) index.push(a, b, a + 1, a + 1, b, b + 1);
      else index.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

function towelMaterial(noise: THREE.Texture, mats: Materials, cloth: N, check: N): THREE.Material {
  const m = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, roughness: 0.95 });
  const uvN: N = uv();
  const line = (a: N, s: number): N => smoothstep(0.36, 0.42, abs(a.mul(s).fract().sub(0.5)));
  const checks: N = line(uvN.x, 48).add(line(uvN.y, 48)).mul(0.5);
  const weave: N = texture(noise, uvN.mul(9)).b;
  let c: N = mix(cloth, check, checks);
  c = mix(c, check.mul(0.7), step(0.043, abs(uvN.x)));
  c = c.mul(weave.mul(0.3).add(0.82));
  m.colorNode = c;
  mats.soften(m, c);
  return m;
}
