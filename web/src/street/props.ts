// What the street heard. Say "lizard" for "village", and here is the lizard.
// Big, soft and a little silly: they must read in half a second at the size of a thumbnail.
import * as THREE from "three/webgpu";
import { color } from "three/tsl";
import { Kit, dice, type Look, type V3 } from "./kit";
import type { Materials } from "./materials";
import { BEASTS } from "./beasts";
import { BLACK, eye, type Maker, merge, WHITE } from "./clay";
import { ball, block, carve, egg, limb, meet, melt, now as atOnce, sculpting, slowly, type Slow } from "./sculpt";
import { THINGS } from "./things";

/** Names that mean the same thing. */
const ALIAS: Record<string, string> = {
  gecko: "lizard", teeth: "tooth", mouse: "rat", bananas: "banana", chair: "stool", bench: "stool", school: "book", notebook: "book", song: "radio", music: "radio",
  buffalo: "bull", ox: "bull", kitten: "cat", mud: "mud", dirt: "mud", rock: "stone", hill: "mountain", needle: "nail", cloth: "scarf", neck: "scarf", pain: "bandage",
  fever: "thermometer", canal: "boat", ship: "boat", tire: "tyre", wheel: "tyre", people: "crowd", flame: "fire", laugh: "smile", chai: "tea", parrot: "bird", sparrow: "bird", parakeet: "bird", knife: "sword", talwar: "sword", injection: "syringe", dye: "paint",
};
export const kindOf = (name: string): PropKind => {
  const n = name.trim().toLowerCase(), k = n in MAKE ? n : (ALIAS[n] ?? "?");
  return k as PropKind;
};

/** Faces +Z a little, body along X. All props stand on y = 0 and are about 0.4 m. */
function* lizard(): Slow<THREE.BufferGeometry> {
  const k = new Kit();
  const tail: V3[] = [[-0.1, 0.09, -0.02], [-0.2, 0.07, -0.04], [-0.285, 0.1, -0.02], [-0.315, 0.18, 0], [-0.27, 0.25, 0.01], [-0.205, 0.235, 0.01], [-0.205, 0.18, 0.01]];
  const f = (x: number, y: number, z: number) => {
    let d = egg(x + 0.01, y - 0.105, z, 0.135, 0.068, 0.075);
    d = melt(d, limb(x, y, z, [0.08, 0.13, 0.01], [0.14, 0.215, 0.03], 0.052, 0.05), 0.05);
    d = melt(d, egg(x - 0.17, y - 0.265, z - 0.055, 0.082, 0.062, 0.098), 0.035); // head
    for (let i = 0; i < tail.length - 1; i++) d = melt(d, limb(x, y, z, tail[i]!, tail[i + 1]!, 0.044 - i * 0.0058, 0.038 - i * 0.0058), 0.02);
    for (const s of [-1, 1]) {
      d = melt(d, limb(x, y, z, [0.07, 0.1, s * 0.055], [0.1, 0.075, s * 0.13], 0.026, 0.02), 0.02);
      d = melt(d, limb(x, y, z, [0.1, 0.075, s * 0.13], [0.135, 0.014, s * 0.135], 0.02, 0.016), 0.012);
      d = melt(d, limb(x, y, z, [-0.08, 0.09, s * 0.055], [-0.115, 0.075, s * 0.13], 0.028, 0.022), 0.02);
      d = melt(d, limb(x, y, z, [-0.115, 0.075, s * 0.13], [-0.07, 0.014, s * 0.14], 0.02, 0.016), 0.012);
      for (const [fx, a] of [[0.135, 0.3], [-0.07, 0.5]] as const) for (let t = -1; t <= 1; t++)
        d = melt(d, limb(x, y, z, [fx, 0.013, s * 0.137], [fx + Math.cos(a + t * 0.7) * 0.045, 0.012, s * 0.137 + Math.sin(a + t * 0.7) * 0.045], 0.009, 0.012), 0.008);
    }
    return d;
  };
  const body = yield* sculpting(f, [-0.37, -0.01, -0.21], [0.28, 0.35, 0.21], 0.0105);
  k.put(body, { c: 0x86c232, r: 0.42 });
  // belly light, back dark, spots: painted straight on the clay
  const g = k.build(), p = g.getAttribute("position"), c = g.getAttribute("color"), n = g.getAttribute("normal");
  const back = new THREE.Color(0x4f9a1f), belly = new THREE.Color(0xe9f0a6), spot = new THREE.Color(0xe0792a), mix = new THREE.Color();
  const rnd = dice(3), spots = Array.from({ length: 26 }, () => [rnd() * 0.6 - 0.34, rnd() * 0.3 + 0.08, (rnd() - 0.5) * 0.16, 0.012 + rnd() * 0.012]);
  for (let i = 0; i < p.count; i++) {
    const up = n.getY(i);
    mix.setRGB(c.getX(i), c.getY(i), c.getZ(i)).lerp(back, Math.max(0, up) * 0.85).lerp(belly, Math.max(0, -up - 0.15) * 1.1);
    for (const s of spots) if (up > -0.1 && Math.hypot(p.getX(i) - s[0]!, p.getY(i) - s[1]!, p.getZ(i) - s[2]!) < s[3]! + 0.006) mix.lerp(spot, 0.75);
    c.setXYZ(i, mix.r, mix.g, mix.b);
  }
  const k2 = new Kit();
  eye(k2, [0.15, 0.315, 0.108], 0.037, [-0.1, 0.1, 0.99]);
  eye(k2, [0.222, 0.312, 0.082], 0.037, [0.25, 0.1, 0.96]);
  k2.pipe([[0.128, 0.246, 0.122], [0.19, 0.232, 0.152], [0.245, 0.25, 0.098]], 0.0038, { c: 0x2b4a10, r: 0.6 }, 5, 14);
  k2.pipe([[0.193, 0.236, 0.148], [0.2, 0.226, 0.19], [0.205, 0.205, 0.215]], 0.0075, { c: 0xff4f7a, r: 0.3, g: 0.1 }, 6, 10);
  for (const s of [-1, 1]) k2.bar([0.2, 0.208, 0.212], [0.2 + s * 0.016, 0.193, 0.232], 0.005, { c: 0xff4f7a, r: 0.3, g: 0.1 }, 6);
  return merge(g, k2.build());
}

function* tooth(): Slow<THREE.BufferGeometry> {
  const k = new Kit();
  const f = (x: number, y: number, z: number) => {
    let d = block(x, y - 0.265, z, 0.145, 0.115, 0.115, 0.075);
    for (const [sx, sz] of [[-1, 1], [1, 1], [-1, -1], [1, -1]] as const) d = melt(d, ball(x - sx * 0.077, y - 0.352, z - sz * 0.054, 0.056), 0.045);
    d = carve(d, limb(x, y, z, [-0.11, 0.425, 0], [0.11, 0.425, 0], 0.03, 0.03), 0.05);
    for (const s of [-1, 1]) d = melt(d, limb(x, y, z, [s * 0.075, 0.2, 0], [s * 0.1, 0.03, -0.005], 0.074, 0.03), 0.06);
    return carve(d, limb(x, y, z, [0, 0.0, 0], [0, 0.11, 0], 0.045, 0.028), 0.05);
  };
  k.put(yield* sculpting(f, [-0.21, -0.02, -0.17], [0.21, 0.45, 0.17], 0.012), { c: 0xfffaf0, r: 0.12, g: 0.06 });
  const g = k.build(), p = g.getAttribute("position"), c = g.getAttribute("color");
  const root = new THREE.Color(0xf0cf94), base = new THREE.Color(0xfffaf0), mix = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    mix.copy(base).lerp(root, Math.max(0, Math.min(1, (0.2 - p.getY(i)) / 0.12)) * 0.85);
    c.setXYZ(i, mix.r, mix.g, mix.b);
  }
  const k2 = new Kit();
  eye(k2, [-0.05, 0.285, 0.106], 0.027, [0.1, 0.05, 0.99]);
  eye(k2, [0.05, 0.285, 0.106], 0.027, [-0.02, 0.05, 0.99]);
  k2.pipe([[-0.04, 0.225, 0.117], [0, 0.205, 0.121], [0.04, 0.225, 0.117]], 0.0055, { c: 0x5a2a20, r: 0.5 }, 6, 12);
  for (const s of [-1, 1]) k2.ball(0.02, [s * 0.09, 0.235, 0.102], { c: 0xff9a9a, r: 0.6 }, [1, 0.7, 0.35], 10);
  // a gold filling: he can afford it
  k2.ball(0.03, [0.077, 0.392, 0.054], { c: 0xffc93a, r: 0.12, m: 1, g: 0.15 }, [1.2, 0.7, 1.1], 14);
  return merge(g, k2.build());
}

function* rat(): Slow<THREE.BufferGeometry> {
  const k = new Kit();
  const f = (x: number, y: number, z: number) => {
    const ax = Math.abs(x);
    let d = egg(x, y - 0.13, z + 0.01, 0.112, 0.13, 0.11);
    d = melt(d, egg(x, y - 0.275, z - 0.035, 0.075, 0.07, 0.08), 0.05);
    d = melt(d, limb(x, y, z, [0, 0.262, 0.07], [0, 0.25, 0.135], 0.045, 0.02), 0.035);
    d = melt(d, limb(ax, y, z, [0.075, 0.17, 0.06], [0.035, 0.175, 0.135], 0.024, 0.017), 0.015);
    return melt(d, egg(ax - 0.075, y - 0.022, z - 0.07, 0.034, 0.024, 0.062), 0.015);
  };
  k.put(yield* sculpting(f, [-0.15, -0.01, -0.14], [0.15, 0.37, 0.18], 0.0095), { c: 0x8a7f7a, r: 0.85 });
  const g = k.build(), p = g.getAttribute("position"), c = g.getAttribute("color");
  const belly = new THREE.Color(0xe6dccf), mix = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const w = Math.max(0, Math.min(1, (p.getZ(i) - 0.03) / 0.05)) * (p.getY(i) < 0.21 ? 1 : 0.15);
    mix.setRGB(c.getX(i), c.getY(i), c.getZ(i)).lerp(belly, w * 0.85);
    c.setXYZ(i, mix.r, mix.g, mix.b);
  }
  const k2 = new Kit();
  const PINK: Look = { c: 0xf2a0a0, r: 0.6 };
  for (const s of [-1, 1]) {
    k2.ball(0.056, [s * 0.078, 0.35, 0.0], { c: 0x8a7f7a, r: 0.85 }, [1, 1, 0.32], 16);
    k2.ball(0.042, [s * 0.078, 0.35, 0.012], PINK, [1, 1, 0.26], 14);
    eye(k2, [s * 0.036, 0.296, 0.094], 0.021, [s * 0.15, 0.1, 0.98]);
    for (let i = 0; i < 3; i++) k2.bar([s * 0.018, 0.252, 0.138], [s * 0.1, 0.268 - i * 0.02, 0.135 - i * 0.004], 0.0014, { c: 0x2a2422 }, 4);
    k2.soft([0.012, 0.022, 0.006], [s * 0.0068, 0.223, 0.133], WHITE, undefined, 0.003);
  }
  k2.ball(0.015, [0, 0.262, 0.153], { c: 0xe0607a, r: 0.25 }, [1.15, 0.9, 1], 12);
  k2.pipe([[0, 0.05, -0.1], [0.1, 0.03, -0.15], [0.2, 0.05, -0.08], [0.22, 0.15, -0.04], [0.18, 0.22, -0.05]], 0.0115, PINK, 8, 28);
  // lunch: a vada, golden, with the hole
  k2.ring(0.036, 0.021, [0, 0.182, 0.152], { c: 0xd08a30, r: 0.8 }, [0.15, 0, 0], 20);
  return merge(g, k2.build());
}

function* banana(): Slow<THREE.BufferGeometry> {
  const k = new Kit();
  const one = function* (turn: number, lean: number, len: number): Slow<void> {
    const f = (x: number, y: number, z: number) => {
      // a bent, five sided sausage
      const R = 0.24, a = Math.atan2(y - 0.2, x + R), rr = Math.hypot(x + R, y - 0.2) - R;
      const t = Math.max(-len, Math.min(len, a));
      const cx = (a - t) * R, side = Math.atan2(z, rr);
      const thick = 0.043 * Math.sqrt(Math.max(0.04, 1 - (Math.abs(t) / len) ** 4 * 0.75)) * (1 + 0.045 * Math.cos(side * 5));
      let d = Math.hypot(Math.hypot(rr, z), cx) - thick;
      const ex = -R + R * Math.cos(len), ey = 0.2 + R * Math.sin(len);
      d = melt(d, limb(x, y, z, [ex, ey, 0], [ex - 0.028, ey + 0.045, 0], 0.017, 0.013), 0.02);
      return d;
    };
    const g = yield* sculpting(f, [-0.18, -0.02, -0.06], [0.07, 0.44, 0.06], 0.0088);
    g.translate(0.075, -0.41, 0);
    k.put(g, { c: 0xffd42a, r: 0.42, g: 0.04 }, [0, 0.41, 0], [0, turn, 0].map((v, i) => (i === 2 ? lean : v)) as V3);
  };
  yield* one(0.3, 0.1, 0.82);
  yield* one(-0.75, 0.16, 0.78);
  yield* one(1.4, 0.18, 0.76);
  yield* one(-1.9, 0.12, 0.76);
  k.cyl(0.024, 0.034, 0.075, [0, 0.42, 0], { c: 0x6a7a1c, r: 0.7 }, undefined, 10);
  const g = k.build(), p = g.getAttribute("position"), c = g.getAttribute("color");
  const green = new THREE.Color(0x9cc030), tip = new THREE.Color(0x3a2a14), mix = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    mix.setRGB(c.getX(i), c.getY(i), c.getZ(i)).lerp(green, Math.max(0, Math.min(1, (y - 0.32) / 0.08)) * 0.7).lerp(tip, Math.max(0, Math.min(1, (0.055 - y) / 0.02)) * 0.9);
    c.setXYZ(i, mix.r, mix.g, mix.b);
  }
  return g;
}

function* stool(): Slow<THREE.BufferGeometry> {
  const k = new Kit();
  const RED: Look = { c: 0xe0322a, r: 0.3 };
  const top = (x: number, y: number, z: number) => {
    let d = block(x, y - 0.36, z, 0.165, 0.028, 0.165, 0.026);
    d = carve(d, egg(x, y - 0.41, z, 0.13, 0.04, 0.13), 0.02);
    return carve(d, Math.max(Math.hypot(x, z) - 0.022, Math.abs(y - 0.36) - 0.1), 0.008);
  };
  k.put(yield* sculpting(top, [-0.18, 0.31, -0.18], [0.18, 0.41, 0.18], 0.0115), RED);
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    k.put(new THREE.CylinderGeometry(0.032, 0.026, 0.35, 10), RED, [x * 0.148, 0.175, z * 0.148], [z * 0.085, 0, -x * 0.085]);
    k.cyl(0.03, 0.03, 0.02, [x * 0.163, 0.01, z * 0.163], { c: 0x222222, r: 0.8 }, undefined, 10);
  }
  for (const s of [-1, 1]) {
    k.soft([0.27, 0.05, 0.02], [0, 0.2, s * 0.15], RED, [s * 0.085, 0, 0], 0.01);
    k.soft([0.02, 0.05, 0.27], [s * 0.15, 0.2, 0], RED, [0, 0, -s * 0.085], 0.01);
    k.soft([0.27, 0.07, 0.016], [0, 0.31, s * 0.156], RED, undefined, 0.008);
    k.soft([0.016, 0.07, 0.27], [s * 0.156, 0.31, 0], RED, undefined, 0.008);
  }
  return k.build();
}

function* milk(): Slow<THREE.BufferGeometry> {
  const k = new Kit();
  const MILK: Look = { c: 0xfffdf4, r: 0.16, g: 0.1 };
  k.lathe([[0, 0], [0.082, 0], [0.092, 0.012], [0.092, 0.215], [0.08, 0.255], [0.045, 0.31], [0.04, 0.35], [0.046, 0.356], [0.046, 0.37], [0, 0.37]], [-0.05, 0, 0], MILK, 28);
  k.lathe([[0.0935, 0.07], [0.0945, 0.072], [0.0945, 0.178], [0.0935, 0.18]], [-0.05, 0, 0], { c: 0x1f62c4, r: 0.35 }, 28);
  k.lathe([[0.0952, 0.102], [0.0956, 0.104], [0.0956, 0.146], [0.0952, 0.148]], [-0.05, 0, 0], { c: 0xffffff, r: 0.35 }, 28);
  k.lathe([[0.049, 0.352], [0.051, 0.358], [0.051, 0.385], [0.046, 0.394], [0, 0.396]], [-0.05, 0, 0], { c: 0x2a7be0, r: 0.25 }, 20);
  // a steel tumbler, full to the edge
  k.lathe([[0, 0], [0.046, 0], [0.062, 0.13], [0.066, 0.136], [0.0625, 0.138], [0.058, 0.128]], [0.125, 0, 0.06], { c: 0xe4e7ec, r: 0.24, m: 0.45, g: 0.05 }, 24);
  k.cyl(0.058, 0.058, 0.01, [0.125, 0.127, 0.06], MILK, undefined, 22);
  // the cow on the label
  const at = (x: number, y: number): V3 => [-0.05 + Math.sin(x / 0.095 + 0.12) * 0.096, y, Math.cos(x / 0.095 + 0.12) * 0.096];
  k.ball(0.021, at(0, 0.123), { c: 0x2a1a14, r: 0.6 }, [1, 0.85, 0.35], 12);
  k.ball(0.011, at(0, 0.112), { c: 0xf2a0a0, r: 0.6 }, [1.3, 0.8, 0.8], 10);
  for (const s of [-1, 1]) k.ball(0.009, at(s * 0.022, 0.136), { c: 0x2a1a14, r: 0.6 }, [1.2, 0.7, 0.5], 8);
  return k.build();
}

function* question(): Slow<THREE.BufferGeometry> {
  const k = new Kit();
  const pts: V3[] = [[-0.1, 0.305, 0], [-0.075, 0.385, 0], [0.005, 0.42, 0], [0.09, 0.375, 0], [0.1, 0.29, 0], [0.045, 0.23, 0], [0.005, 0.185, 0], [0, 0.135, 0]];
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
  const dots = curve.getPoints(18).map((p) => p.toArray() as V3);
  const f = (x: number, y: number, z: number) => {
    let d = 1;
    for (let i = 0; i < dots.length - 1; i++) d = Math.min(d, limb(x, y, z, dots[i]!, dots[i + 1]!, 0.036, 0.036));
    d = Math.min(d, ball(x, y - 0.045, z, 0.043));
    return meet(d, Math.abs(z) - 0.034, 0.02);
  };
  k.put(yield* sculpting(f, [-0.17, -0.01, -0.06], [0.17, 0.48, 0.06], 0.011), { c: 0xffc21f, r: 0.22, g: 0.22 });
  return k.build();
}

const MAKE = { lizard, tooth, rat, banana, stool, milk, ...BEASTS, ...THINGS, "?": question } satisfies Record<string, Maker>;
export type PropKind = keyof typeof MAKE;
/** The shape of a thing by itself, for the big moment on the home page (literal.ts). */
export const shapeOf = (kind: PropKind) => (MAKE[kind] as Maker)();
export const PROP_KINDS = Object.keys(MAKE).filter((k) => k !== "?") as PropKind[];

/** Two milk crates on the pavement: the little stage. */
function crates(): THREE.BufferGeometry {
  const k = new Kit();
  const crate = (y: number, turn: number, c: number) => {
    const P: Look = { c, r: 0.45 };
    const g = new Kit(), w = 0.4, h = 0.25;
    for (const s of [-1, 1]) {
      for (const yy of [0.02, 0.125, h - 0.02]) {
        g.soft([w, yy === 0.125 ? 0.03 : 0.045, 0.022], [0, yy, (s * w) / 2], P, undefined, 0.008);
        g.soft([0.022, yy === 0.125 ? 0.03 : 0.045, w], [(s * w) / 2, yy, 0], P, undefined, 0.008);
      }
      for (let i = -2; i <= 2; i++) {
        g.soft([0.03, h, 0.02], [i * 0.095, h / 2, (s * w) / 2], P, undefined, 0.006);
        g.soft([0.02, h, 0.03], [(s * w) / 2, h / 2, i * 0.095], P, undefined, 0.006);
      }
    }
    g.box([w - 0.02, 0.012, w - 0.02], [0, 0.02, 0], { ...P, c: 0x14202e });
    if (y > 0.2) g.soft([w - 0.02, 0.018, w - 0.02], [0, h - 0.008, 0], { c: 0xb98a58, r: 0.85 }, undefined, 0.006);
    const built = g.build();
    const col = built.getAttribute("color"), surf = built.getAttribute("surf");
    built.applyMatrix4(new THREE.Matrix4().makeRotationY(turn).setPosition(0, y, 0));
    return { built, col, surf };
  };
  const a = crate(0, 0.25, 0x1f62c4), b = crate(0.255, -0.12, 0xe9b21c);
  void k;
  return merge(a.built, b.built);
}

export interface Props {
  group: THREE.Group;
  /** The middle of the thing, in the world. It moves with the thing when that runs away. */
  spot: THREE.Vector3;
  show(kind: string | null): PropKind | null;
  /** Called when the thing is gone and nothing takes its place. */
  onGone: () => void;
  update(t: number, dt: number): void;
  /** Build these shapes in small pieces while nothing else happens. A newer call wins. */
  prepare(kinds: readonly string[], breath: () => Promise<void>): Promise<void>;
}

type Move = "pushups" | "shiver" | "dance" | "float" | "rock" | "flicker" | "hop" | "wave" | "turn" | "sway";
/** How a thing moves while it stands there. The rest sways a little. */
const MOVE: Partial<Record<PropKind, Move>> = {
  lizard: "pushups", rat: "shiver", cat: "sway", tooth: "dance", "?": "float", ghost: "float", smoke: "float", smile: "dance", fire: "flicker", ash: "rock",
  crow: "hop", bird: "hop", sword: "rock", crowd: "hop", radio: "dance", peanut: "dance", root: "dance", horse: "hop", bull: "shiver", beetle: "shiver", tiger: "pushups", snake: "wave",
  fish: "wave", boat: "wave", net: "wave", coin: "turn", tyre: "turn", fan: "turn", mirror: "turn", peacock: "turn", bandage: "shiver", thermometer: "shiver",
  stool: "rock", milk: "rock", stone: "rock", lock: "rock", bed: "rock", bowl: "rock", box: "rock", car: "shiver", door: "rock", mud: "rock", mountain: "rock", rice: "rock", sack: "rock", nail: "rock", axe: "rock", tea: "rock",
};

/** These run away on their own feet. Everything else jumps up, turns once and is gone. */
const RUNS = new Set<PropKind>(["lizard", "rat", "cat", "tiger", "cow", "bull", "horse", "bird", "crow", "peacock", "snake", "beetle", "car", "crowd", "stool", "tooth", "tyre"]);
/** These already look to the right side of the picture. The others turn first. */
const SIDEWAYS = new Set<PropKind>(["lizard", "cow", "bull", "horse", "crow", "tiger", "car", "snake", "tyre"]);

const BURST = 11;

export function makeProps(mats: Materials, at: V3, turn: number, calm: boolean): Props {
  const group = new THREE.Group();
  group.position.set(...at);
  group.rotation.y = turn;
  const base = new THREE.Mesh(crates(), mats.kit);
  base.castShadow = base.receiveShadow = true;
  group.add(base);
  base.visible = false;
  let stand = 0, standSpeed = 0; // the crates land first, then the thing
  const table = 0.505;
  const holder = new THREE.Group();
  holder.position.y = table;
  group.add(holder);
  let round = 0;
  const made = new Map<PropKind, THREE.Mesh>();
  const get = (kind: PropKind, shape?: THREE.BufferGeometry) => {
    let m = made.get(kind);
    if (!m) {
      m = new THREE.Mesh(shape ?? atOnce((MAKE[kind] as Maker)()), mats.kit);
      m.castShadow = m.receiveShadow = true;
      m.visible = false;
      holder.add(m);
      made.set(kind, m);
    }
    return m;
  };

  const lineMat = new THREE.MeshBasicNodeMaterial({ fog: false });
  lineMat.colorNode = color(0xffe08a).mul(1.6);
  const burst = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.009, 0.07, 3, 6), lineMat, BURST);
  burst.frustumCulled = false;
  burst.visible = false;
  group.add(burst);

  let now: THREE.Mesh | null = null, kind: PropKind | null = null, next: PropKind | null = null, leaving = false, bye = -1; // bye: seconds since it said goodbye
  let size = 0, speed = 0, age = 0, burstAge = 9, burstUp = 0;
  const home = new THREE.Vector3(at[0], at[1] + table + 0.2, at[2]);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3(), axis = new THREE.Vector3(0, 0, 1);

  const start = (k: PropKind) => {
    now = get(k);
    now.visible = true;
    kind = k;
    size = 0.02;
    speed = calm ? 0 : 7;
    if (stand < 0.5) speed = calm ? 0 : 3;
    age = 0;
    burstAge = calm ? 9 : 0;
    burstUp = 0;
    leaving = false;
    bye = -1;
    props.spot.copy(home);
  };

  const gone = () => { now!.visible = false; now = null; kind = null; bye = -1; leaving = false; if (next) start(next); else props.onGone(); next = null; };

  const props: Props = {
    group,
    onGone: () => { /* the stage sets this */ },
    spot: home.clone(),
    show(name) {
      const k = name === null ? null : kindOf(name);
      if (k !== null && k === kind && !leaving && bye < 0) { if (!calm) { speed = 5; burstAge = 0; } return k; }
      if (now && k === null && !calm) { if (bye < 0 && !leaving) bye = 0; next = null; }
      else if (now) { leaving = true; next = k; }
      else if (k) start(k);
      return k;
    },
    update(t, dt) {
      const wanted = now || next ? 1 : 0;
      if (stand !== wanted || standSpeed) {
        if (calm) { stand = wanted; standSpeed = 0; }
        else if (wanted) { const h = Math.min(dt, 0.04) / 2; for (let i = 0; i < 2; i++) { standSpeed += ((1 - stand) * 420 - standSpeed * 24) * h; stand += standSpeed * h; } if (Math.abs(1 - stand) < 0.002 && Math.abs(standSpeed) < 0.02) { stand = 1; standSpeed = 0; } }
        else { standSpeed = 0; stand = Math.max(0, stand - dt / 0.16); }
        base.visible = stand > 0.02;
        base.scale.set(0.7 + 0.3 * stand, Math.max(0.01, stand), 0.7 + 0.3 * stand);
        holder.position.y = table * stand;
      }
      if (!now) return;
      age += dt;
      if (leaving) {
        size -= dt / 0.13;
        if (size <= 0.02) return gone();
      } else if (calm) size = Math.min(1, size + dt * 6);
      else {
        // an eager spring: it overshoots, wobbles twice, sits down
        const h = Math.min(dt, 0.04) / 2;
        for (let i = 0; i < 2; i++) { speed += ((1 - size) * 330 - speed * 15) * h; size += speed * h; }
      }
      const stretch = calm || leaving ? 0 : Math.max(-0.25, Math.min(0.25, speed * 0.022));
      const life = calm ? 0 : 1;
      let hop = 0, roll = 0, spin = Math.sin(t * 0.9) * 0.12 * life, squash = 0;
      switch (kind ? (MOVE[kind] ?? "sway") : "sway") {
        case "pushups": { const p = (t % 3.4) < 1.1 ? Math.abs(Math.sin((t % 3.4) * 8.6)) : 0; squash = -p * 0.12 * life; spin += Math.sin(t * 2.6) * 0.04 * life; break; }
        case "shiver": roll = Math.sin(t * 11) * 0.02 * life; hop = Math.max(0, Math.sin(t * 2.2) - 0.9) * 0.4 * life; break;
        case "dance": roll = Math.sin(t * 2.4) * 0.09 * life; hop = Math.abs(Math.sin(t * 2.4)) * 0.018 * life; break;
        case "float": spin = Math.sin(t * 1.4) * 0.3 * life; hop = 0.03 + Math.sin(t * 2.2) * 0.02 * life; break;
        case "rock": roll = Math.sin(age * 14) * 0.11 * Math.exp(-age * 2.6) * life; break;
        case "flicker": squash = (Math.sin(t * 9) * 0.035 + Math.sin(t * 23) * 0.02) * life; roll = Math.sin(t * 5) * 0.02 * life; break;
        case "hop": { const p = Math.max(0, Math.sin(t * 4.2)) * (Math.sin(t * 0.9) > -0.2 ? 1 : 0); hop = p * 0.045 * life; squash = (p > 0 ? 0.05 : -0.05 * Math.max(0, -Math.sin(t * 4.2))) * life; break; }
        case "wave": roll = Math.sin(t * 1.7) * 0.06 * life; hop = Math.sin(t * 1.7 + 1) * 0.008 * life; spin += Math.sin(t * 0.8) * 0.1 * life; break;
        case "turn": spin = Math.sin(t * 1.1) * 0.55 * life; break;
        default: roll = Math.sin(t * 1.8) * 0.045 * life;
      }
      let away = 0, whole = 1;
      if (bye >= 0) {
        // goodbye. First it ducks, then it goes
        bye += dt;
        const duck = Math.sin(Math.PI * Math.min(1, bye / 0.2)), run = RUNS.has(kind!), u = Math.max(0, (bye - 0.17) / (run ? 0.85 : 0.42));
        if (bye - dt < 0.17 && bye >= 0.17) { burstAge = 0; burstUp = run ? 0 : 0.2; }
        if (u >= 1) return gone();
        squash = -duck * 0.24;
        if (run) {
          const turned = Math.min(1, bye / 0.17);
          away = 2.3 * u ** 1.35;
          spin = (SIDEWAYS.has(kind!) ? 0 : (Math.PI / 2) * turned) + Math.sin(bye * 34) * 0.16;
          roll = -0.1 * turned + Math.sin(bye * 26) * 0.05;
          const drop = Math.min(1, u / 0.42);
          hop = Math.sin(Math.PI * drop) * 0.16 - table * drop * drop + (drop === 1 ? Math.abs(Math.sin(bye * 17)) * 0.06 : 0);
          whole = 1 - Math.max(0, (u - 0.8) / 0.2);
        } else {
          hop = 0.4 * (1 - (1 - u) ** 2);
          spin = Math.PI * 2 * u ** 1.5;
          roll = 0;
          squash += 0.25 * Math.sin(Math.PI * Math.min(1, u * 2));
          whole = 1 - Math.max(0, (u - 0.45) / 0.55) ** 1.6;
        }
        props.spot.copy(home).add(v.set(Math.cos(turn) * away, Math.max(hop, -table), -Math.sin(turn) * away));
      }
      now.position.set(away, hop + Math.max(0, stretch) * 0.16, 0);
      now.rotation.set(0, spin, roll);
      const tall = Math.max(0.001, size * whole), w = tall * (1 - stretch * 0.6 - squash * 0.4);
      now.scale.set(w, tall * (1 + stretch + squash), w);

      burstAge += dt;
      burst.visible = burstAge < 0.42;
      if (burst.visible) {
        const u = burstAge / 0.42, out = 1 - (1 - u) ** 3;
        for (let i = 0; i < BURST; i++) {
          const a = -0.35 + (i / (BURST - 1)) * (Math.PI + 0.7);
          const r = 0.16 + out * 0.23 + (i % 2) * 0.03;
          q.setFromAxisAngle(axis, a - Math.PI / 2);
          s.set(1 - u * 0.6, (1 - u) * (1 + (i % 2) * 0.5) + 0.001, 1);
          burst.setMatrixAt(i, m4.compose(v.set(Math.cos(a) * r, table + 0.2 + burstUp + Math.sin(a) * r, 0.03), q, s));
        }
        burst.instanceMatrix.needsUpdate = true;
      }
    },
    async prepare(kinds, breath) {
      const mine = ++round;
      for (const name of [...kinds, "?"]) {
        const k = kindOf(name);
        if (made.has(k)) continue;
        const shape = await slowly((MAKE[k] as Maker)(), breath);
        if (mine !== round) return;
        get(k, shape);
        await breath();
      }
    },
  };
  return props;
}
