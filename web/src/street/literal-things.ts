// The right things of the home page that the street did not have: a village house, and a small bridge.
import * as THREE from "three/webgpu";
import { BLACK, eye, merge, paint } from "./clay";
import { dice, Kit, type Look, type V3 } from "./kit";
import { carve, egg, limb, melt, sculpting, type Slow } from "./sculpt";

const MUD: Look = { c: 0xd9824a, r: 0.95 }, BAND: Look = { c: 0xfdf2dc, r: 0.9 }, STRAW: Look = { c: 0xd9a441, r: 1 }, DARK: Look = { c: 0x5a3218, r: 0.8 }, STONE: Look = { c: 0xa79c90, r: 0.95 };

/** A house in the village: mud walls with a white foot, a straw roof, a blue door, a clay pot. About 0.42 m, like all things. */
function* hut(): Slow<THREE.BufferGeometry> {
  const k = new Kit(), rnd = dice(5);
  k.lathe([[0, 0], [0.165, 0], [0.165, 0.045], [0, 0.045]], [0, 0, 0], BAND, 30);
  k.lathe([[0, 0.045], [0.155, 0.045], [0.15, 0.205], [0, 0.205]], [0, 0, 0], MUD, 30);
  k.lathe([[0.238, 0.178], [0.232, 0.196], [0.12, 0.315], [0.03, 0.405], [0, 0.412]], [0, 0, 0], STRAW, 34);
  k.lathe([[0, 0.17], [0.15, 0.172], [0.238, 0.178]], [0, 0, 0], DARK, 34);
  yield;
  for (let i = 0; i < 46; i++) { // straw that hangs over the edge
    const a = (i / 46) * Math.PI * 2, r = 0.232, y = 0.178 - rnd() * 0.014;
    k.bar([Math.cos(a) * 0.15, 0.285, Math.sin(a) * 0.15], [Math.cos(a) * r, y, Math.sin(a) * r], 0.0052, { ...STRAW, c: i % 3 ? 0xc88f30 : 0xe8bb5c }, 5);
  }
  k.ring(0.04, 0.009, [0, 0.375, 0], DARK, [Math.PI / 2, 0, 0], 16);
  k.soft([0.078, 0.125, 0.02], [0, 0.105, 0.148], { c: 0x1f77b8, r: 0.6 }, undefined, 0.008);
  k.ball(0.006, [0.026, 0.103, 0.161], { c: 0xffc83a, r: 0.3 }, 1, 8);
  k.soft([0.094, 0.012, 0.03], [0, 0.172, 0.146], BAND, undefined, 0.004);
  for (const s of [-1, 1]) k.soft([0.04, 0.04, 0.012], [s * 0.098, 0.128, 0.113], { c: 0x2b1a12, r: 0.8, g: 0 }, [0, s * 0.72, 0], 0.005);
  k.lathe([[0, 0], [0.022, 0.002], [0.036, 0.022], [0.03, 0.045], [0.02, 0.052], [0.025, 0.06], [0, 0.058]], [0.135, 0, 0.165], { c: 0xb8562a, r: 0.8 }, 18);
  return k.build();
}

/** A small stone bridge over water, with a rail. */
function* bridge(): Slow<THREE.BufferGeometry> {
  const k = new Kit(), N = 11, top = (x: number) => 0.17 + 0.09 * Math.cos((x / 0.27) * (Math.PI / 2));
  k.soft([0.5, 0.02, 0.26], [0, 0.01, 0], { c: 0x3f9fd4, r: 0.08, g: 0.08 }, undefined, 0.008);
  for (let i = 0; i < N; i++) {
    const x = -0.25 + (i / (N - 1)) * 0.5, y = top(x), under = Math.abs(x) < 0.135 ? 0.03 + Math.sqrt(0.135 ** 2 - x * x) * 0.92 : 0;
    k.soft([0.053, y - under, 0.19], [x, (y + under) / 2, 0], { ...STONE, c: i % 2 ? 0xb0a498 : 0x9c9186 }, undefined, 0.006);
    for (const s of [-1, 1]) k.bar([x, y, s * 0.088], [x, y + 0.07, s * 0.088], 0.0065, BAND, 6);
  }
  yield;
  for (const s of [-1, 1]) k.pipe(Array.from({ length: N }, (_, i) => { const x = -0.25 + (i / (N - 1)) * 0.5; return [x, top(x) + 0.073, s * 0.088] as [number, number, number]; }), 0.0095, { c: 0xd8281e, r: 0.4 }, 8, 30);
  return k.build();
}

export const HOMES = { hut, bridge };
export const isHome = (name: string): name is keyof typeof HOMES => name in HOMES;

// ---- the lizard on the roof. In metres. 0 is the front edge of the roof, and it looks along +Z, the way the auto goes.
const LEAF = new THREE.Color(0x4f9a1f), CREAM = new THREE.Color(0xe9f0a6), RUST = new THREE.Color(0xe0792a);
const SKIN: Look = { c: 0x86c232, r: 0.42 };
const spotted = (g: THREE.BufferGeometry, spots: readonly number[][]) => paint(g, (mix, x, y, z, up) => {
  mix.lerp(LEAF, Math.max(0, up) * 0.8).lerp(CREAM, Math.max(0, -up - 0.15) * 1.1);
  for (const s of spots) if (up > -0.2 && Math.hypot(x - s[0]!, y - s[1]!, z - s[2]!) < s[3]!) mix.lerp(RUST, 0.75);
});

/** It lies on the whole roof and holds on to it. The neck goes over the edge. */
function* roofBody(): Slow<THREE.BufferGeometry> {
  const k = new Kit(), rnd = dice(3);
  const tail: V3[] = [[0, 0.24, -1.05], [-0.08, 0.22, -1.4], [-0.2, 0.42, -1.62], [-0.3, 0.75, -1.6], [-0.3, 1.0, -1.42], [-0.26, 1.02, -1.18], [-0.24, 0.86, -1.1]];
  const f = (x: number, y: number, z: number) => {
    let d = egg(x, y - 0.27, z + 0.62, 0.3, 0.235, 0.56);
    d = melt(d, limb(x, y, z, [0, 0.32, -0.22], [0.02, 0.27, 0.12], 0.2, 0.16), 0.14);
    d = melt(d, limb(x, y, z, [0.02, 0.27, 0.12], [0.04, 0.02, 0.36], 0.16, 0.14), 0.08);
    for (let i = 0; i < tail.length - 1; i++) d = melt(d, limb(x, y, z, tail[i]!, tail[i + 1]!, 0.17 - i * 0.022, 0.148 - i * 0.022), 0.06);
    for (const s of [-1, 1]) for (const [hip, knee, foot] of [[-0.3, -0.12, 0.02], [-0.92, -0.72, -1.02]] as const) {
      d = melt(d, limb(x, y, z, [s * 0.2, 0.28, hip], [s * 0.5, 0.33, knee], 0.095, 0.072), 0.07);
      d = melt(d, limb(x, y, z, [s * 0.5, 0.33, knee], [s * 0.53, 0.04, foot], 0.072, 0.055), 0.04);
      for (let t = -1; t <= 1; t++) d = melt(d, limb(x, y, z, [s * 0.53, 0.03, foot], [s * (0.55 + t * 0.075), hip > -0.5 ? -0.03 : 0.02, foot + 0.15 - Math.abs(t) * 0.02], 0.03, 0.04), 0.03);
    }
    return d;
  };
  k.put(yield* sculpting(f, [-0.76, -0.16, -1.84], [0.76, 1.2, 0.54], 0.036), SKIN);
  return spotted(k.build(), Array.from({ length: 24 }, () => [(rnd() - 0.5) * 0.5, 0.36 + rnd() * 0.16, -rnd() * 1.4, 0.035 + rnd() * 0.035]));
}

/** 0 is where the neck ends. It looks along +Z, with its tongue out. */
function* roofHead(): Slow<THREE.BufferGeometry> {
  const k = new Kit();
  const f = (x: number, y: number, z: number) => {
    let d = egg(x, y - 0.02, z - 0.12, 0.27, 0.215, 0.27);
    d = melt(d, egg(x, y + 0.045, z - 0.33, 0.235, 0.12, 0.2), 0.1); // the snout
    for (const s of [-1, 1]) d = melt(d, egg(x - s * 0.17, y - 0.17, z - 0.17, 0.13, 0.13, 0.13), 0.05);
    // a very wide mouth that goes up at both ends
    d = carve(d, limb(Math.abs(x), y, z, [0, -0.085, 0.56], [0.245, -0.015, 0.3], 0.016, 0.012), 0.025);
    return d;
  };
  k.put(yield* sculpting(f, [-0.36, -0.26, -0.2], [0.36, 0.36, 0.58], 0.023), SKIN);
  const g = spotted(k.build(), [[0, 0.24, 0.02, 0.05], [0.09, 0.22, -0.06, 0.035], [-0.1, 0.21, -0.05, 0.04], [0, 0.1, 0.36, 0.025]]);
  const k2 = new Kit();
  for (const s of [-1, 1]) {
    eye(k2, [s * 0.175, 0.19, 0.22], 0.128, [s * -0.1, -0.04, 0.99]);
    k2.ball(0.016, [s * 0.06, 0.035, 0.5], BLACK, [1, 0.8, 0.6], 8);
  }
  const PINK: Look = { c: 0xff4f7a, r: 0.3, g: 0.1 };
  k2.pipe([[0.03, -0.085, 0.47], [0.035, -0.1, 0.58], [0.04, -0.2, 0.64], [0.04, -0.3, 0.63]], 0.028, PINK, 8, 14);
  for (const s of [-1, 1]) k2.pipe([[0.04, -0.29, 0.63], [0.04 + s * 0.035, -0.35, 0.635], [0.04 + s * 0.07, -0.37, 0.66]], 0.015, PINK, 6, 6);
  return merge(g, k2.build());
}

/** Things that do not only stand on the roof: they live there. `neck` is where the head turns. */
export const PETS = { lizard: { body: roofBody, head: roofHead, neck: [0.04, 0.0, 0.38] as V3 } };
