// Props that are things: from the kitchen, the market, the field and the roadside.
import * as THREE from "three/webgpu";
import { BLACK, blade, clay, eye, eyes, GREEN, type Maker, merge, pad, paint, ramp, STEEL, WHITE, WOOD } from "./clay";
import { dice, Kit, type Look, type V3 } from "./kit";
import { ball, block, carve, egg, limb, meet, melt, type Slow } from "./sculpt";

const RED: Look = { c: 0xd8281e, r: 0.35 }, GOLD: Look = { c: 0xffc83a, r: 0.2, m: 0.65, g: 0.08 }, IRON: Look = { c: 0x7c838c, r: 0.35, m: 0.6 }, BARK: Look = { c: 0x7a4e2c, r: 0.85 };
const WATER: Look = { c: 0x49a8dc, r: 0.06, g: 0.1 };
const lump = (x: number, y: number, z: number) => 0.006 * Math.sin(x * 61 + y * 23) * Math.sin(y * 57 + z * 31) + 0.003 * Math.sin(z * 120 + x * 83);
const pebbles = (k: Kit, n: number, seed: number, spread: number, r: number, looks: Look[]) => {
  const rnd = dice(seed);
  for (let i = 0; i < n; i++) { const a = rnd() * 6.28, d = Math.sqrt(rnd()) * spread; k.ball(r * (0.6 + rnd() * 0.7), [Math.cos(a) * d, r * 0.4, Math.sin(a) * d], looks[i % looks.length]!, [1, 0.7, 1], 8); }
};
const steam = (k: Kit, x: number, y: number, z: number, n = 2) => {
  for (let i = 0; i < n; i++) { const a = x + (i - (n - 1) / 2) * 0.05; k.pipe([[a, y, z], [a + 0.018, y + 0.035, z], [a - 0.014, y + 0.075, z], [a + 0.01, y + 0.115, z]], 0.0065, { c: 0xffffff, r: 0.9, g: 0.35 }, 7, 18); }
};

function* ash() {
  const k = new Kit(), rnd = dice(8);
  k.lathe([[0, 0], [0.12, 0], [0.175, 0.03], [0.185, 0.045], [0.172, 0.042], [0.12, 0.02], [0, 0.02]], [0, 0, 0], { c: 0xb0643a, r: 0.8 }, 30);
  yield* clay(k, (x, y, z) => meet(egg(x, y - 0.02, z, 0.145, 0.14, 0.145) + lump(x, y, z), 0.022 - y, 0.01), [-0.16, 0, -0.16], [0.16, 0.18, 0.16], 0.0115, { c: 0xa9a6a4, r: 1 });
  for (let i = 0; i < 16; i++) { const a = rnd() * 6.28, r = 0.05 + rnd() * 0.08; k.ball(0.007 + rnd() * 0.008, [Math.cos(a) * r, 0.165 - r * 0.85, Math.sin(a) * r], i % 3 ? { c: 0x3a3634, r: 1 } : { c: 0xff6a1e, r: 0.8, g: 1.2 }, 1, 7); }
  for (const [x, lean, c] of [[-0.03, 0.22, 0x8a5a30], [0.035, -0.2, 0x7a4c28], [0.005, 0.02, 0x9a6a3a]] as const) {
    const tip: V3 = [x - lean * 0.26, 0.36 - Math.abs(lean) * 0.2, 0.02];
    k.bar([x, 0.13, 0.01], tip, 0.0042, { c, r: 0.8 }, 6);
    k.ball(0.0078, tip, { c: 0xff5a1a, g: 2.2 }, 1, 8);
    steam(k, tip[0], tip[1] + 0.012, tip[2], 1);
  }
  return k.build();
}

function* sword(): Slow<THREE.BufferGeometry> {
  // a talwar: the wide curved blade of the old forts, on its round gold foot
  const k = new Kit();
  const cut = (x0: number, x1: number, tip: [number, number], out: number, back: number) => {
    const s = new THREE.Shape();
    s.moveTo(x0, 0.15); s.quadraticCurveTo(out, 0.36, tip[0], tip[1]); s.quadraticCurveTo(back, 0.36, x1, 0.15); s.closePath();
    return s;
  };
  k.put(new THREE.ExtrudeGeometry(cut(-0.036, 0.034, [0.15, 0.49], -0.066, 0.026), { depth: 0.008, bevelEnabled: true, bevelThickness: 0.007, bevelSize: 0.009, bevelSegments: 2, curveSegments: 20 }), STEEL, [0, 0, -0.004]);
  yield;
  for (const z of [0.0125, -0.0125]) k.put(new THREE.ExtrudeGeometry(cut(0.004, 0.018, [0.085, 0.43], 0.004, 0.02), { depth: 0.001, bevelEnabled: false, curveSegments: 16 }), { c: 0x8d98a6, r: 0.4, m: 0.4 }, [0, 0, z]);
  k.soft([0.15, 0.022, 0.034], [0, 0.148, 0], GOLD, undefined, 0.01);
  for (const s of [-1, 1]) k.ball(0.019, [s * 0.078, 0.148, 0], GOLD, 1, 14);
  k.soft([0.034, 0.05, 0.03], [0, 0.172, 0], GOLD, undefined, 0.012);
  k.lathe([[0, 0.05], [0.015, 0.05], [0.0245, 0.085], [0.022, 0.115], [0.016, 0.14], [0, 0.14]], [0, 0, 0], { c: 0xb01e2a, r: 0.55 }, 18);
  for (const y of [0.066, 0.087, 0.108, 0.127]) k.ring(y === 0.087 || y === 0.108 ? 0.0225 : 0.019, 0.0028, [0, y, 0], GOLD, [Math.PI / 2, 0, 0], 18);
  k.pipe([[0.075, 0.145, 0], [0.088, 0.105, 0], [0.074, 0.062, 0], [0.036, 0.046, 0]], 0.0068, GOLD, 8);
  k.lathe([[0, 0], [0.016, 0.008], [0.024, 0.024], [0.058, 0.034], [0.055, 0.044], [0.02, 0.052], [0, 0.052]], [0, 0, 0], GOLD, 26);
  return k.build();
}

function* axe() {
  const k = new Kit();
  k.lathe([[0, 0], [0.13, 0], [0.122, 0.05], [0.118, 0.11], [0.112, 0.118], [0, 0.118]], [0, 0, 0], BARK, 22);
  for (const r of [0.1, 0.07, 0.04]) k.ring(r, 0.004, [0, 0.118, 0], { c: 0x9a6a3c, r: 0.9 }, [Math.PI / 2, 0, 0], 26);
  k.cyl(0.108, 0.108, 0.004, [0, 0.117, 0], { c: 0xd8a868, r: 0.85 }, undefined, 26);
  k.pipe([[0.03, 0.17, 0], [-0.03, 0.27, 0], [-0.11, 0.36, 0], [-0.17, 0.41, 0]], 0.017, { c: 0xc88a48, r: 0.6 }, 10, 22);
  yield* clay(k, (x, y, z) => {
    const u = ramp(0.2, 0.08, y), w = 0.046 + u * u * 0.05;
    const d = Math.max(block(x - 0.045 - u * 0.012, y - 0.15, z, w, 0.09, 0.03, 0.012), Math.abs(z) - 0.027 + u * 0.024);
    return melt(d, block(x - 0.02, y - 0.205, z, 0.05, 0.034, 0.03, 0.01), 0.015);
  }, [-0.08, 0.05, -0.045], [0.18, 0.26, 0.045], 0.0085, { c: 0xc4cad2, r: 0.22, m: 0.6 });
  const g = paint(k.build(), (mix, x, y, z) => { if (x > -0.05 && Math.abs(z) < 0.045 && y > 0.172 && y < 0.245 && mix.b > 0.4) mix.set(0xc8261e); });
  return g;
}

/** Stalks with rings: bamboo or sugar cane. */
const stalk = (k: Kit, x: number, z: number, h: number, lean: number, r: number, look: Look, ring: Look, step: number) => {
  const at = (y: number): V3 => [x + lean * y, y, z];
  k.put(new THREE.CylinderGeometry(r * 0.88, r, h, 14), look, [x + (lean * h) / 2, h / 2, z], [0, 0, -Math.atan(lean)]);
  for (let y = step * 0.6; y < h - 0.01; y += step) k.put(new THREE.TorusGeometry(r * 0.95, r * 0.2, 6, 16), ring, at(y), [Math.PI / 2, -Math.atan(lean), 0]);
  k.put(new THREE.CylinderGeometry(r * 0.72, r * 0.72, 0.004, 12), { c: 0xf6efc8, r: 0.7 }, at(h + 0.001), [0, 0, -Math.atan(lean)]);
};

function* bamboo() {
  const k = new Kit(), rnd = dice(5), G: Look = { c: 0x7db43a, r: 0.4 }, RING: Look = { c: 0xcfe08a, r: 0.6 };
  stalk(k, -0.07, 0.0, 0.4, -0.09, 0.029, G, RING, 0.1);
  stalk(k, 0.0, 0.03, 0.44, 0.02, 0.033, { ...G, c: 0x8fc244 }, RING, 0.115);
  stalk(k, 0.07, -0.01, 0.35, 0.16, 0.027, G, RING, 0.09);
  yield;
  for (const [x, y, s] of [[-0.09, 0.28, -1], [0.03, 0.33, 1], [0.12, 0.25, 1], [-0.085, 0.17, -1], [0.01, 0.22, -1]] as const)
    for (let i = 0; i < 4; i++) blade(k, [x, y, 0.03], [0.3 + rnd() * 0.5, 0, -s * (0.7 + i * 0.36)], 0.1 + rnd() * 0.03, 0.013, { c: i & 1 ? 0x3f9a2a : 0x5cb636, r: 0.5, g: 0.05 });
  pebbles(k, 14, 4, 0.13, 0.02, [{ c: 0x8a6a48, r: 1 }, { c: 0x6a4e34, r: 1 }]);
  return k.build();
}

function* sugarcane() {
  const k = new Kit(), rnd = dice(9), P: Look = { c: 0x7a3a5c, r: 0.35 }, G: Look = { c: 0xa8b83a, r: 0.4 }, RING: Look = { c: 0xe8dca0, r: 0.6 };
  [[-0.1, 0, 0.37, 0.1, P], [-0.055, 0.03, 0.42, 0.06, G], [-0.01, 0, 0.4, 0.0, P], [-0.035, -0.04, 0.44, 0.03, P], [-0.08, -0.04, 0.39, 0.09, G]].forEach((s) => stalk(k, s[0] as number, s[1] as number, s[2] as number, s[3] as number, 0.024, s[4] as Look, RING, 0.075));
  k.ring(0.075, 0.009, [-0.045, 0.2, -0.008], { c: 0xd8b878, r: 0.9 }, [Math.PI / 2, 0, 0], 24);
  yield;
  for (let i = 0; i < 7; i++) blade(k, [-0.07 + i * 0.02, 0.4, -0.02], [-0.2 + rnd() * 0.5, 0, 0.8 - i * 0.28], 0.13, 0.012, { c: i & 1 ? 0x4fa02e : 0x77b93c, r: 0.5, g: 0.05 });
  // a glass of the juice, with foam and lime
  k.lathe([[0, 0], [0.042, 0], [0.05, 0.12], [0, 0.12]], [0.115, 0, 0.07], { c: 0xc6cf5a, r: 0.1, g: 0.12 }, 22);
  k.lathe([[0.05, 0.115], [0.051, 0.13], [0.03, 0.14], [0, 0.142]], [0.115, 0, 0.07], { c: 0xf6f4cc, r: 0.8, g: 0.1 }, 22);
  k.cyl(0.028, 0.028, 0.007, [0.155, 0.135, 0.085], { c: 0x7ac23a, r: 0.4 }, [Math.PI / 2, 0, 0.3], 18);
  k.bar([0.105, 0.05, 0.06], [0.08, 0.205, 0.05], 0.005, { c: 0xe8328a, r: 0.4 }, 7);
  return k.build();
}

function* bandage() {
  const k = new Kit();
  yield* clay(k, (x, y, z) => { // a hurt thumb
    let d = limb(x, y, z, [0, 0.05, 0], [0.005, 0.2, 0], 0.082, 0.07);
    d = melt(d, limb(x, y, z, [0.005, 0.2, 0], [0.0, 0.3, 0.01], 0.07, 0.074), 0.02);
    return meet(d, -y, 0.012);
  }, [-0.11, -0.01, -0.11], [0.11, 0.4, 0.11], 0.0115, { c: 0xb06c42, r: 0.55 });
  pad(k, [0, 0.325, 0.068], [-0.18, 0, 0], [0.043, 0.046, 0.016], { c: 0xf0c0a0, r: 0.25 }, 16);
  for (let i = 0; i < 5; i++) k.put(new THREE.TorusGeometry(0.066 + (i === 0 ? 0.008 : 0), 0.0165, 7, 26), { c: i & 1 ? 0xfff8ec : 0xf2e8d8, r: 0.95, g: 0.06 }, [0.004, 0.115 + i * 0.026, 0], [Math.PI / 2 + (i & 1 ? 0.12 : -0.12), 0.06, 0]);
  k.soft([0.02, 0.062, 0.014], [0.0, 0.168, 0.086], RED, undefined, 0.005);
  k.soft([0.062, 0.02, 0.014], [0.0, 0.168, 0.086], RED, undefined, 0.005);
  for (const s of [-1, 1]) pad(k, [0.09, 0.205, 0.02 + s * 0.012], [0, 0, -0.7 - s * 0.5], [0.012, 0.045, 0.006], { c: 0xfff8ec, r: 0.95, g: 0.06 });
  // stars of pain
  for (const [x, y, r] of [[-0.13, 0.36, 0.028], [0.13, 0.34, 0.024], [-0.12, 0.22, 0.018]] as const) for (let i = 0; i < 4; i++) k.put(new THREE.OctahedronGeometry(r), { c: 0xffd21e, r: 0.3, g: 0.7 }, [x, y, 0.03], [0, 0, (i * Math.PI) / 4], [0.3, 1.25, 0.3]);
  return k.build();
}

function* bed() {
  const k = new Kit();
  for (const x of [-0.2, 0.2]) for (const z of [-0.105, 0.105]) k.lathe([[0, 0], [0.012, 0], [0.018, 0.03], [0.012, 0.05], [0.02, 0.09], [0.02, 0.15], [0.026, 0.165], [0.016, 0.185], [0, 0.19]], [x, 0, z], { c: 0xb5552a, r: 0.45 }, 12);
  for (const z of [-0.105, 0.105]) k.bar([-0.2, 0.125, z], [0.2, 0.125, z], 0.014, WOOD, 9);
  for (const x of [-0.2, 0.2]) k.bar([x, 0.125, -0.105], [x, 0.125, 0.105], 0.014, WOOD, 9);
  for (let i = 0; i < 12; i++) k.bar([-0.18 + i * 0.033, 0.128, -0.1], [-0.18 + i * 0.033, 0.128, 0.1], 0.0045, { c: 0xf0e2c0, r: 0.9 }, 4);
  for (let i = 0; i < 6; i++) k.bar([-0.19, 0.13, -0.085 + i * 0.034], [0.19, 0.13, -0.085 + i * 0.034], 0.0045, { c: 0xe0cfa4, r: 0.9 }, 4);
  yield* clay(k, (x, y, z) => block(x - 0.055, y - 0.155 - 0.006 * Math.sin(x * 40) * Math.sin(z * 34), z, 0.145, 0.022, 0.115, 0.02), [-0.11, 0.12, -0.13], [0.21, 0.2, 0.13], 0.0105, { c: 0xd8324a, r: 0.9 });
  const g = paint(k.build(), (mix, x, y) => { if (y > 0.13 && mix.r > 0.5 && mix.g < 0.1 && Math.sin(x * 95) > 0.55) mix.set(0xffd23e); });
  const k2 = new Kit();
  pad(k2, [-0.145, 0.168, 0], [0, 0, -0.25], [0.045, 0.03, 0.085], { c: 0xfffaf0, r: 0.9, g: 0.06 }, 18);
  // somebody sleeps here
  for (const [x, y, s] of [[-0.12, 0.25, 0.7], [-0.075, 0.305, 0.95], [-0.015, 0.365, 1.25]] as const) {
    const w = 0.02 * s, Z: Look = { c: 0xffffff, r: 0.5, g: 0.5 };
    k2.bar([x - w, y + w, 0.02], [x + w, y + w, 0.02], 0.0055 * s, Z, 6); k2.bar([x + w, y + w, 0.02], [x - w, y - w, 0.02], 0.0055 * s, Z, 6); k2.bar([x - w, y - w, 0.02], [x + w, y - w, 0.02], 0.0055 * s, Z, 6);
  }
  return merge(g, k2.build());
}

function* boat() {
  const k = new Kit();
  const half = (x: number) => 0.088 * Math.sqrt(Math.max(0.0001, 1 - (x / 0.25) ** 2)), keel = (x: number) => 0.045 + 1.5 * x * x, rim = (x: number) => 0.115 + 1.75 * x * x;
  yield* clay(k, (x, y, z) => {
    const h = half(x), out = Math.max((Math.abs(z) - h * (0.55 + 0.45 * ramp(keel(x), rim(x), y))) * 0.9, (keel(x) - y) * 0.8, (y - rim(x)) * 0.8);
    const inn = Math.max((Math.abs(z) - h + 0.026) * 0.9, (keel(x) + 0.034 - y) * 0.8);
    return carve(out, inn, 0.008);
  }, [-0.27, 0.02, -0.11], [0.27, 0.26, 0.11], 0.0098, { c: 0x9a5a2c, r: 0.55 });
  const g = paint(k.build(), (mix, x, y) => { const u = (y - keel(x)) / (rim(x) - keel(x)); if (u > 0.74) mix.set(0xe23a24); else if (u > 0.6) mix.set(0xffe08a); else if (Math.sin(y * 260) > 0.75) mix.multiplyScalar(0.6); });
  const k2 = new Kit();
  // a round mat roof, an oar, the river
  k2.put(new THREE.CylinderGeometry(0.083, 0.083, 0.19, 22, 6, true, -Math.PI / 2, Math.PI), { c: 0xd8b064, r: 0.95 }, [-0.02, 0.115, 0], [0, 0, Math.PI / 2], [1.25, 1, 1]);
  k2.put(new THREE.CylinderGeometry(0.0805, 0.0805, 0.188, 22, 1, true, -Math.PI / 2, Math.PI).scale(-1, 1, 1), { c: 0x6a4a28, r: 0.95 }, [-0.02, 0.115, 0], [0, 0, Math.PI / 2], [1.25, -1, 1]);
  for (let i = 0; i < 5; i++) k2.put(new THREE.TorusGeometry(0.084, 0.0045, 5, 20, Math.PI), { c: 0x9a6a34, r: 0.9 }, [-0.11 + i * 0.045, 0.115, 0], [0, Math.PI / 2, 0], [1, 1.25, 1]);
  k2.bar([0.21, 0.3, 0.03], [0.1, 0.05, 0.125], 0.007, WOOD, 7);
  pad(k2, [0.095, 0.04, 0.13], [0.35, 0, -0.42], [0.022, 0.05, 0.006], WOOD);
  pad(k2, [0, 0.018, 0.005], [0, 0, 0], [0.27, 0.02, 0.165], WATER, 24);
  for (let i = 0; i < 6; i++) pad(k2, [-0.2 + i * 0.08, 0.036, 0.1 + (i & 1) * 0.025], [0, 0, 0], [0.032, 0.005, 0.008], { c: 0xe6f6ff, r: 0.3, g: 0.3 }, 8);
  return merge(g, k2.build());
}

function* book() {
  const k = new Kit(), PAGE: Look = { c: 0xfffaf0, r: 0.9, g: 0.05 };
  const one = (at: V3, rot: V3, c: number, w = 0.27, d = 0.19, h = 0.045) => {
    const g = new Kit();
    g.soft([w - 0.012, h - 0.014, d - 0.012], [0.004, 0, 0], PAGE, undefined, 0.004);
    for (const s of [-1, 1]) g.soft([w, 0.009, d], [0, (s * (h - 0.006)) / 2, 0], { c, r: 0.4 }, undefined, 0.004);
    g.soft([0.012, h + 0.002, d], [-w / 2, 0, 0], { c, r: 0.4 }, undefined, 0.005);
    g.soft([w * 0.55, 0.003, d * 0.3], [0.01, h / 2 + 0.002, 0], { c: 0xffe9b0, r: 0.6 }, undefined, 0.001);
    const built = g.build();
    k.put(built, { c, r: 0.5 }, at, rot);
    return built;
  };
  // the kit paints one colour for each `put`, so the books are joined by hand
  const parts: THREE.BufferGeometry[] = [];
  const place = (at: V3, rot: V3, c: number, h?: number) => { const g = one([0, -9, 0], [0, 0, 0], c, 0.27, 0.19, h); g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(1, 1, 1))); parts.push(g); };
  place([0, 0.026, 0], [0, 0.12, 0], 0x2a7be0, 0.05);
  place([0.01, 0.072, 0], [0, -0.16, 0], 0xf2a81e, 0.04);
  yield;
  const top = new Kit();
  // the open one on top
  for (const s of [-1, 1]) {
    top.soft([0.15, 0.01, 0.2], [s * 0.072, 0.126, 0.0], { c: 0xc8261e, r: 0.4 }, [0.62, 0, s * 0.2], 0.004);
    top.soft([0.138, 0.018, 0.185], [s * 0.07, 0.142, 0.004], PAGE, [0.62, 0, s * 0.2], 0.006);
    for (let i = 0; i < 5; i++) top.soft([0.095, 0.003, 0.007], [s * 0.071, 0.186 - i * 0.0185, -0.045 + i * 0.026], { c: 0x6a7080, r: 0.8 }, [0.62, 0, s * 0.2], 0.001);
  }
  top.put(new THREE.CylinderGeometry(0.01, 0.01, 0.2, 6), { c: 0xffc21e, r: 0.4 }, [0.18, 0.1, 0.05], [0, 0, -0.2]);
  top.put(new THREE.ConeGeometry(0.01, 0.03, 6), { c: 0xf0d0a0, r: 0.7 }, [0.2025, 0.213, 0.05], [0, 0, -0.2]);
  top.ball(0.0125, [0.16, 0.0, 0.05], { c: 0xf08a9a, r: 0.6 }, 1, 8);
  // a school bell
  top.lathe([[0, 0.075], [0.022, 0.072], [0.034, 0.05], [0.038, 0.018], [0.052, 0], [0, 0.004]], [-0.13, 0.25, -0.02], GOLD, 20, [0, 0, 0.35]);
  top.bar([-0.155, 0.325, -0.02], [-0.18, 0.39, -0.02], 0.011, WOOD, 8);
  return [...parts, top.build()].reduce((a, b) => merge(a, b));
}

function* bowl() {
  const k = new Kit(), rnd = dice(12);
  k.lathe([[0, 0], [0.06, 0], [0.066, 0.012], [0.12, 0.05], [0.168, 0.13], [0.176, 0.138], [0.17, 0.142], [0.158, 0.13], [0, 0.11]], [0, 0, 0], STEEL, 34);
  k.lathe([[0.156, 0.124], [0.1, 0.13], [0, 0.132]], [0, 0, 0], { c: 0xe0761a, r: 0.12, g: 0.1 }, 30);
  for (let i = 0; i < 9; i++) { const a = rnd() * 6.28, r = rnd() * 0.11; k.ball(0.024 + rnd() * 0.01, [Math.cos(a) * r, 0.132, Math.sin(a) * r], i % 3 ? { c: 0xf2cf7a, r: 0.4 } : { c: 0xc8381a, r: 0.35 }, [1, 0.8, 1], 10); }
  for (let i = 0; i < 6; i++) { const a = i * 1.05 + 0.4; blade(k, [Math.cos(a) * 0.03, 0.15, Math.sin(a) * 0.03], [1.2, -a, 0.4], 0.036, 0.014, GREEN); }
  k.bar([0.06, 0.14, 0.04], [0.17, 0.3, -0.02], 0.0085, STEEL, 8);
  pad(k, [0.055, 0.137, 0.045], [0.4, 0, -0.6], [0.026, 0.036, 0.01], STEEL);
  steam(k, -0.03, 0.2, 0, 3);
  yield;
  return k.build();
}

function* box() {
  const k = new Kit(), TIN: Look = { c: 0xd8281e, r: 0.25, m: 0.2 };
  k.lathe([[0, 0], [0.142, 0], [0.15, 0.008], [0.15, 0.17], [0.145, 0.176], [0.138, 0.17], [0.138, 0.03], [0, 0.03]], [0, 0, 0], TIN, 36);
  k.lathe([[0.1515, 0.05], [0.153, 0.053], [0.153, 0.125], [0.1515, 0.128]], [0, 0, 0], { c: 0xffd23e, r: 0.35 }, 36);
  for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.28; k.ball(0.017, [Math.cos(a) * 0.153, 0.089, Math.sin(a) * 0.153], i & 1 ? { c: 0x1f8a4a, r: 0.4 } : { c: 0xd8281e, r: 0.4 }, [1, 1, 1], 9); }
  k.cyl(0.137, 0.137, 0.01, [0, 0.09, 0], { c: 0x3a1a14, r: 0.9 }, undefined, 30);
  yield;
  // sweets jump out; the lid flies
  const rnd = dice(6), SWEET = [0xffb52e, 0xf6e6c8, 0xf0608a, 0x8fc84a];
  for (let i = 0; i < 12; i++) { const a = rnd() * 6.28, r = rnd() * 0.09; k.ball(0.036, [Math.cos(a) * r, 0.14 + rnd() * 0.045, Math.sin(a) * r], { c: SWEET[i % 4]!, r: 0.6, g: 0.04 }, 1, 12); }
  k.lathe([[0, 0.05], [0.13, 0.044], [0.156, 0.034], [0.158, 0], [0.15, 0], [0.148, 0.026], [0, 0.036]], [0.05, 0.3, -0.05], TIN, 34, [-0.5, 0, -0.45]);
  k.ball(0.021, [0.078, 0.35, -0.075], GOLD, 1, 14);
  return k.build();
}

function* branch() {
  const k = new Kit(), rnd = dice(21), pts: V3[] = [[-0.23, 0.05, 0], [-0.1, 0.12, 0.015], [0.03, 0.17, 0], [0.13, 0.26, 0.01], [0.2, 0.36, 0]];
  yield* clay(k, (x, y, z) => {
    let d = 1;
    for (let i = 0; i < 4; i++) d = melt(d, limb(x, y, z, pts[i]!, pts[i + 1]!, 0.034 - i * 0.0065, 0.0275 - i * 0.0065), 0.012);
    d = melt(d, limb(x, y, z, [-0.03, 0.15, 0.01], [-0.06, 0.33, 0.03], 0.02, 0.01), 0.025);
    d = melt(d, limb(x, y, z, [0.07, 0.2, 0], [0.19, 0.17, 0.05], 0.017, 0.009), 0.025);
    return d + 0.0025 * Math.sin(x * 90 + y * 40) * Math.sin(z * 120 + y * 60);
  }, [-0.27, 0.0, -0.05], [0.24, 0.39, 0.08], 0.0098, BARK);
  for (const [x, y, z, a] of [[-0.06, 0.33, 0.03, 0.4], [-0.05, 0.27, 0.03, -0.9], [0.19, 0.17, 0.05, -1.7], [0.13, 0.185, 0.03, -2.4], [0.2, 0.36, 0, -0.5], [0.16, 0.3, 0.01, 0.9], [0.1, 0.24, 0.01, 1.0], [-0.13, 0.12, 0.02, 0.7]] as const)
    for (const s of [-0.35, 0.35]) blade(k, [x, y, z], [0.35, 0, a + s], 0.085 + rnd() * 0.02, 0.028, { c: s > 0 ? 0x4aa22c : 0x6dbc3c, r: 0.45, g: 0.05 });
  k.put(new THREE.CylinderGeometry(0.028, 0.028, 0.006, 14), { c: 0xe8c088, r: 0.8 }, [-0.262, 0.034, 0], [0, 0, 1.05]);
  return k.build();
}

function* calendar() {
  const k = new Kit();
  k.soft([0.29, 0.34, 0.02], [0, 0.2, 0], { c: 0xfffaf0, r: 0.85, g: 0.06 }, undefined, 0.006);
  k.soft([0.29, 0.085, 0.026], [0, 0.33, 0], RED, undefined, 0.008);
  for (let i = -3; i <= 3; i++) k.ring(0.014, 0.0038, [i * 0.038, 0.374, 0], STEEL, [0, Math.PI / 2, 0], 14);
  for (let r = 0; r < 5; r++) for (let c = 0; c < 6; c++) k.soft([0.026, 0.026, 0.005], [-0.105 + c * 0.042, 0.258 - r * 0.044, 0.012], c === 0 ? { c: 0xe0503a, r: 0.7 } : { c: 0x9aa6b8, r: 0.7 }, undefined, 0.004);
  k.ring(0.027, 0.0055, [0.063, 0.17, 0.016], { c: 0xe0181e, r: 0.4, g: 0.3 }, undefined, 24);
  // one page flies away, because it is yesterday
  k.soft([0.1, 0.11, 0.004], [0.17, 0.12, 0.06], { c: 0xfffaf0, r: 0.85, g: 0.08 }, [0.5, 0.5, -0.5], 0.002);
  k.soft([0.05, 0.05, 0.004], [0.172, 0.12, 0.065], { c: 0xe0503a, r: 0.7 }, [0.5, 0.5, -0.5], 0.002);
  for (const s of [-1, 1]) k.bar([s * 0.1, 0.03, -0.01], [s * 0.115, 0.004, -0.12], 0.007, WOOD, 7);
  yield;
  return k.build();
}

function* car() {
  const k = new Kit();
  yield* clay(k, (x, y, z) => {
    let d = block(x, y - 0.105, z, 0.215, 0.05, 0.092, 0.04);
    d = melt(d, block(x + 0.015, y - 0.185, z, 0.115, 0.058, 0.078, 0.045), 0.03);
    for (const w of [-0.125, 0.13]) d = carve(d, Math.max(Math.hypot(x - w, y - 0.06) - 0.056, 0.06 - Math.abs(z)), 0.008);
    return d;
  }, [-0.24, 0.03, -0.11], [0.24, 0.27, 0.11], 0.0105, { c: 0xe5301e, r: 0.14, g: 0.04 });
  const g = paint(k.build(), (mix, x, y) => { if (y > 0.168 && y < 0.222 && Math.abs(x + 0.02) > 0.008 && Math.abs(x + 0.015) < 0.15) mix.set(0x1a2a3a); });
  const k2 = new Kit();
  for (const w of [-0.125, 0.13]) for (const s of [-1, 1]) { k2.put(new THREE.TorusGeometry(0.034, 0.018, 10, 22), { c: 0x17171a, r: 0.7 }, [w, 0.052, s * 0.082]); k2.cyl(0.027, 0.027, 0.024, [w, 0.052, s * 0.084], STEEL, [Math.PI / 2, 0, 0], 18); }
  for (const s of [-1, 1]) { k2.ball(0.02, [0.207, 0.115, s * 0.058], { c: 0xfff2c4, r: 0.15, g: 1.1 }, [0.6, 1, 1], 12); k2.ball(0.013, [-0.212, 0.115, s * 0.06], { c: 0xff2a1a, r: 0.3, g: 0.9 }, [0.5, 1, 1.2], 10); }
  k2.soft([0.02, 0.024, 0.17], [0.214, 0.078, 0], STEEL, undefined, 0.009);
  k2.soft([0.02, 0.024, 0.17], [-0.214, 0.078, 0], STEEL, undefined, 0.009);
  k2.soft([0.15, 0.01, 0.11], [-0.02, 0.256, 0], { c: 0x8a5a30, r: 0.7 }, undefined, 0.004);
  k2.soft([0.075, 0.05, 0.075], [-0.045, 0.284, 0.0], { c: 0x2a7be0, r: 0.5 }, undefined, 0.012);
  k2.soft([0.055, 0.035, 0.08], [0.028, 0.277, 0.0], { c: 0xf2b21e, r: 0.5 }, undefined, 0.01);
  return merge(g, k2.build());
}

function* coin() {
  const k = new Kit();
  const disc = (at: V3, rot: V3, r: number, h: number) => k.lathe([[0, -h / 2], [r, -h / 2], [r, h / 2], [r * 0.88, h / 2], [r * 0.86, h / 2 - 0.006], [0, h / 2 - 0.006]], at, GOLD, 34, rot);
  disc([0, 0.215, 0], [Math.PI / 2, 0, 0], 0.165, 0.036);
  const INK: Look = { c: 0xb06a10, r: 0.35, m: 0.4 }, z = 0.019;
  k.bar([-0.066, 0.302, z], [0.072, 0.302, z], 0.0105, INK, 7);
  k.bar([-0.066, 0.258, z], [0.072, 0.258, z], 0.0105, INK, 7);
  k.pipe([[-0.066, 0.302, z], [0.005, 0.302, z], [0.038, 0.282, z], [0.04, 0.242, z], [0.01, 0.216, z], [-0.055, 0.212, z]], 0.0105, INK, 7, 22);
  k.bar([-0.05, 0.212, z], [0.045, 0.118, z], 0.0105, INK, 7);
  for (let i = 0; i < 4; i++) disc([-0.15 + (i & 1) * 0.008, 0.012 + i * 0.022, 0.08], [0, 0, 0], 0.058, 0.02);
  for (let i = 0; i < 2; i++) disc([0.155 - i * 0.006, 0.012 + i * 0.022, 0.085], [0, 0, 0], 0.052, 0.02);
  yield;
  return k.build();
}

function* comb() {
  const k = new Kit(), P: Look = { c: 0xe8328a, r: 0.18, g: 0.05 };
  k.soft([0.4, 0.075, 0.026], [0, 0.29, 0], P, undefined, 0.012, 3);
  k.soft([0.036, 0.2, 0.024], [-0.182, 0.2, 0], P, undefined, 0.009);
  k.soft([0.036, 0.2, 0.024], [0.182, 0.2, 0], P, undefined, 0.009);
  for (let i = 0; i < 17; i++) k.put(new THREE.ConeGeometry(0.0082, 0.17, 7), P, [-0.152 + i * 0.019, 0.178, 0], [Math.PI, 0, 0], [1, 1, 1.25]);
  yield;
  // one long hair is still in it
  k.pipe([[-0.1, 0.12, 0.018], [-0.04, 0.2, 0.022], [0.03, 0.13, 0.024], [0.09, 0.22, 0.02], [0.16, 0.09, 0.024], [0.22, 0.05, 0.03]], 0.0032, { c: 0x100a08, r: 0.3 }, 5, 40);
  for (const s of [-1, 1]) k.soft([0.026, 0.025, 0.05], [s * 0.182, 0.095, 0], P, undefined, 0.008);
  for (const s of [-1, 1]) k.bar([s * 0.182, 0.09, 0], [s * 0.182, 0.01, 0.0], 0.011, P, 8);
  k.soft([0.42, 0.016, 0.1], [0, 0.009, 0], { c: 0x8a1c56, r: 0.3 }, undefined, 0.006);
  return k.build();
}

function* door() {
  const k = new Kit(), BLUE: Look = { c: 0x1f7fae, r: 0.55 }, FRAME: Look = { c: 0xf2c94a, r: 0.6 };
  for (const s of [-1, 1]) k.soft([0.034, 0.42, 0.05], [s * 0.135, 0.21, 0], FRAME, undefined, 0.008);
  k.soft([0.33, 0.04, 0.058], [0, 0.432, 0], FRAME, undefined, 0.008);
  k.soft([0.33, 0.018, 0.1], [0, 0.009, 0.01], { c: 0xb8a48c, r: 0.9 }, undefined, 0.006);
  k.box([0.24, 0.4, 0.008], [0, 0.215, -0.014], { c: 0x2a1420, r: 1 });
  const leaf = new Kit();
  leaf.soft([0.236, 0.395, 0.022], [0.118, 0.215, 0], BLUE, undefined, 0.006);
  for (const y of [0.12, 0.31]) for (const x of [0.068, 0.17]) leaf.soft([0.08, 0.145, 0.014], [x, y, 0.009], { c: 0x2a96c8, r: 0.5 }, undefined, 0.01);
  leaf.ball(0.013, [0.215, 0.215, 0.022], GOLD, 1, 12);
  leaf.ring(0.018, 0.004, [0.118, 0.25, 0.022], GOLD, undefined, 16);
  yield;
  const g = leaf.build().applyMatrix4(new THREE.Matrix4().makeRotationY(-0.75).setPosition(-0.118, 0, 0.012));
  // mango leaves over the door
  k.pipe([[-0.15, 0.415, 0.034], [0, 0.4, 0.038], [0.15, 0.415, 0.034]], 0.004, { c: 0xffa21e, r: 0.8 }, 5, 12);
  for (let i = -4; i <= 4; i++) blade(k, [i * 0.034, 0.405, 0.036], [Math.PI, 0, 0], 0.05, 0.012, i & 1 ? GREEN : { c: 0x6dbc3c, r: 0.5 });
  return merge(g, k.build());
}

function* fan() {
  const k = new Kit(), M: Look = { c: 0x2fa0a8, r: 0.25 };
  k.lathe([[0, 0], [0.1, 0], [0.105, 0.012], [0.06, 0.03], [0.02, 0.045], [0.016, 0.15], [0, 0.15]], [0, 0, 0], M, 26);
  k.ball(0.042, [0, 0.245, -0.035], M, [1, 1, 1.35], 18);
  k.bar([0, 0.13, -0.01], [0, 0.22, -0.03], 0.016, M, 10);
  for (let i = 0; i < 4; i++) { const a = (i / 4) * 6.28 + 0.4; pad(k, [Math.cos(a) * 0.066, 0.245 + Math.sin(a) * 0.066, 0.022], [0.35 * Math.sin(a), -0.35 * Math.cos(a), a], [0.062, 0.036, 0.005], { c: 0xffd23e, r: 0.3, g: 0.05 }, 14); }
  k.ball(0.022, [0, 0.245, 0.034], STEEL, [1, 1, 0.7], 14);
  yield;
  for (const [r, z] of [[0.148, 0.02], [0.142, 0.04], [0.105, 0.054], [0.065, 0.06], [0.03, 0.063], [0.142, -0.002]] as const) k.ring(r, 0.0036, [0, 0.245, z], STEEL, undefined, 40);
  for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.28, c = Math.cos(a), s = Math.sin(a); k.pipe([[c * 0.03, 0.245 + s * 0.03, 0.063], [c * 0.105, 0.245 + s * 0.105, 0.054], [c * 0.147, 0.245 + s * 0.147, 0.02], [c * 0.1, 0.245 + s * 0.1, -0.02]], 0.0026, STEEL, 4, 10); }
  for (const [x, c] of [[-0.03, 0xd8281e], [0, 0xffffff], [0.03, 0xffffff]] as const) k.soft([0.018, 0.012, 0.014], [x, 0.026, 0.075], { c, r: 0.4 }, [0.45, 0, 0], 0.004);
  return k.build();
}

function* fence() {
  const k = new Kit();
  for (let i = 0; i < 6; i++) {
    const x = -0.225 + i * 0.09, h = 0.29 + (i % 2) * 0.02, lean = i === 4 ? -0.16 : 0.015 * ((i % 3) - 1), look: Look = { c: i % 2 ? 0xfff6e2 : 0xf2e4c4, r: 0.75 };
    k.soft([0.058, h, 0.022], [x + lean * -0.14, h / 2, 0.014], look, [0, 0, lean], 0.007);
    k.put(new THREE.CylinderGeometry(0.0, 0.041, 0.045, 4), look, [x - lean * 0.3, h + 0.022, 0.014], [0, Math.PI / 4, lean], [1, 1, 0.38]);
    for (const y of [0.1, 0.22]) k.ball(0.0055, [x, y, 0.028], IRON, 1, 6);
  }
  for (const y of [0.1, 0.22]) k.soft([0.53, 0.036, 0.02], [0, y, -0.008], { c: 0xc89a5c, r: 0.8 }, undefined, 0.006);
  yield;
  const rnd = dice(14);
  for (let i = 0; i < 34; i++) blade(k, [-0.25 + rnd() * 0.5, 0, 0.03 + rnd() * 0.035], [0.2, 0, (rnd() - 0.5) * 0.9], 0.05 + rnd() * 0.04, 0.007, i & 1 ? GREEN : { c: 0x7cc23e, r: 0.6 });
  return k.build();
}

function* fire() {
  const k = new Kit();
  for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.28 + 0.3; k.bar([Math.cos(a) * 0.15, 0.022, Math.sin(a) * 0.12], [-Math.cos(a) * 0.05, 0.07, -Math.sin(a) * 0.04], 0.022, i & 1 ? BARK : { c: 0x5a3820, r: 0.9 }, 9); }
  const flame = (w: number, h: number, bend: number) => (x: number, y: number, z: number) => {
    const u = ramp(0.03, h, y), c = bend * Math.sin(u * 3.4), r = w * Math.sqrt(Math.max(0, Math.sin(Math.PI * Math.min(1, u ** 0.62)))) * (1 - u * 0.25) + 0.002;
    return Math.max((Math.hypot(x - c, z * 1.15) - r) * 0.6, 0.03 - y, y - h);
  };
  const big = flame(0.105, 0.41, 0.03), left = flame(0.055, 0.27, -0.03), right = flame(0.05, 0.3, 0.035);
  yield* clay(k, (x, y, z) => melt(big(x, y, z), melt(left(x + 0.085, y, z - 0.02), right(x - 0.085, y, z - 0.02), 0.03), 0.03), [-0.17, 0.01, -0.13], [0.17, 0.43, 0.13], 0.0108, { c: 0xff6a12, r: 0.6, g: 1.0 });
  const g = paint(k.build(), (mix, _x, y) => { if (mix.r > 0.9) mix.lerp(new THREE.Color(0xe82808), ramp(0.14, 0.4, y) * 0.8); });
  const k2 = new Kit();
  yield* clay(k2, (x, y, z) => flame(0.062, 0.25, 0.018)(x, y, (z - 0.075) * 1.3), [-0.09, 0.02, 0.0], [0.09, 0.27, 0.15], 0.0098, { c: 0xffd23a, r: 0.6, g: 1.5 });
  eyes(k2, 0, 0.145, 0.122, 0.022, 0.014);
  k2.pipe([[-0.014, 0.112, 0.13], [0, 0.104, 0.133], [0.014, 0.112, 0.13]], 0.0035, BLACK, 5, 8);
  for (const [x, y] of [[-0.13, 0.33], [0.14, 0.36], [0.1, 0.42]] as const) k2.ball(0.009, [x, y, 0], { c: 0xffb02a, g: 2 }, 1, 7);
  return merge(g, k2.build());
}

function* flower() {
  const k = new Kit();
  k.lathe([[0, 0], [0.07, 0], [0.092, 0.095], [0.102, 0.1], [0.102, 0.118], [0.086, 0.118], [0, 0.108]], [0, 0, 0], { c: 0xc0602c, r: 0.8 }, 26);
  k.pipe([[0, 0.1, 0], [0.012, 0.18, 0], [0, 0.28, 0.01]], 0.011, GREEN, 8, 14);
  for (const s of [-1, 1]) blade(k, [0.006, 0.15 + (s > 0 ? 0.03 : 0), 0.005], [0.3, 0, s * 1.15], 0.13, 0.034, s > 0 ? GREEN : { c: 0x6dbc3c, r: 0.45, g: 0.05 });
  for (let ring = 0; ring < 2; ring++) for (let i = 0; i < 9; i++) {
    const a = ((i + ring * 0.5) / 9) * 6.28, r = ring ? 0.064 : 0.088;
    pad(k, [Math.cos(a) * r, 0.3 + Math.sin(a) * r, 0.022 + ring * 0.016], [0.25 * Math.sin(a), -0.25 * Math.cos(a), a], [0.06 - ring * 0.012, 0.031, 0.012], { c: ring ? 0xff7ab0 : 0xf0408a, r: 0.45, g: 0.08 }, 12);
  }
  yield;
  k.ball(0.044, [0, 0.3, 0.04], { c: 0xffc21e, r: 0.7, g: 0.12 }, [1, 1, 0.6], 18);
  eyes(k, 0, 0.308, 0.063, 0.016, 0.0095);
  k.pipe([[-0.013, 0.288, 0.066], [0, 0.281, 0.068], [0.013, 0.288, 0.066]], 0.0028, BLACK, 5, 8);
  return k.build();
}

function* leaf() {
  const k = new Kit(), L = (y: number) => { const u = ramp(0.09, 0.42, y); return 0.142 * Math.sin(Math.PI * Math.min(1, (1 - u) ** 0.62)) ** 0.8; };
  yield* clay(k, (x, y, z) => {
    const bend = 0.5 * (y - 0.24) ** 2 + 0.55 * x * x;
    let d = Math.max((Math.abs(x) - L(y)) * 0.6, Math.abs(z + bend) - 0.0115, y - 0.42, 0.085 - y);
    d = melt(d, limb(x, y, z, [0, 0.09, -0.012], [0, 0.4, -0.012], 0.0115, 0.004), 0.008);
    return melt(d, limb(x, y, z, [0.03, 0.005, 0.03], [0, 0.1, -0.012], 0.013, 0.01), 0.01);
  }, [-0.16, -0.012, -0.05], [0.16, 0.43, 0.05], 0.0088, { c: 0x43a82c, r: 0.35, g: 0.05 });
  return paint(k.build(), (mix, x, y) => {
    mix.lerp(new THREE.Color(0xc8e86a), ramp(0.012, 0.003, Math.abs(x)) * 0.75);
    if (Math.abs(Math.sin((y - Math.abs(x) * 0.75) * 88)) < 0.2 && y > 0.1) mix.lerp(new THREE.Color(0xa4d84e), 0.6);
    mix.lerp(new THREE.Color(0x2c8a2a), ramp(0.6, 1, Math.abs(x) / Math.max(0.01, L(y))) * 0.5);
  });
}

function* lock() {
  const k = new Kit(), BRASS: Look = { c: 0xe8a72a, r: 0.22, m: 0.55, g: 0.05 };
  k.pipe([[-0.076, 0.2, 0], [-0.076, 0.3, 0], [-0.045, 0.365, 0], [0, 0.382, 0], [0.045, 0.365, 0], [0.076, 0.3, 0], [0.076, 0.2, 0]], 0.0205, STEEL, 12, 40);
  yield* clay(k, (x, y, z) => carve(block(x, y - 0.12, z, 0.132, 0.115, 0.052, 0.034), Math.abs(block(x, y - 0.12, z, 0.105, 0.088, 0.09, 0.02)) - 0.0035, 0.006), [-0.15, -0.01, -0.07], [0.15, 0.25, 0.07], 0.0105, BRASS);
  k.cyl(0.024, 0.024, 0.008, [0, 0.14, 0.052], BLACK, [Math.PI / 2, 0, 0], 20);
  k.put(new THREE.CylinderGeometry(0.009, 0.018, 0.058, 10), BLACK, [0, 0.105, 0.051], [0, 0, 0], [1, 1, 0.35]);
  // the key is right there, but it is too small
  const G = STEEL;
  k.ring(0.018, 0.005, [0.17, 0.03, 0.1], G, [1.3, 0, 0], 16);
  k.bar([0.155, 0.02, 0.1], [0.09, 0.012, 0.11], 0.005, G, 6);
  for (const x of [0.094, 0.106]) k.soft([0.006, 0.006, 0.018], [x, 0.012, 0.12], G, undefined, 0.002);
  return k.build();
}

function* medicine() {
  const k = new Kit();
  k.lathe([[0, 0], [0.078, 0], [0.086, 0.01], [0.086, 0.19], [0.07, 0.225], [0.037, 0.245], [0.037, 0.27], [0, 0.27]], [-0.05, 0, 0], { c: 0x8a3c14, r: 0.08, g: 0.12 }, 30);
  k.lathe([[0.0875, 0.045], [0.089, 0.048], [0.089, 0.155], [0.0875, 0.158]], [-0.05, 0, 0], { c: 0xfffaf0, r: 0.8, g: 0.05 }, 30);
  k.lathe([[0, 0.335], [0.046, 0.33], [0.05, 0.32], [0.05, 0.258], [0, 0.258]], [-0.05, 0, 0], { c: 0xfffdf6, r: 0.35 }, 24);
  k.soft([0.02, 0.066, 0.012], [-0.05, 0.102, 0.088], RED, undefined, 0.004);
  k.soft([0.066, 0.02, 0.012], [-0.05, 0.102, 0.088], RED, undefined, 0.004);
  // a spoon of syrup and a strip of tablets
  yield;
  pad(k, [0.12, 0.125, 0.09], [0.2, 0, 0.1], [0.042, 0.014, 0.03], STEEL, 16);
  pad(k, [0.12, 0.132, 0.09], [0.1, 0, 0.1], [0.035, 0.009, 0.024], { c: 0xe0283a, r: 0.06, g: 0.2 }, 14);
  k.bar([0.155, 0.128, 0.085], [0.24, 0.16, 0.05], 0.006, STEEL, 7);
  k.soft([0.1, 0.006, 0.15], [0.12, 0.02, 0.04], STEEL, [0.12, 0.35, 0], 0.003);
  for (let i = 0; i < 6; i++) { const u = (i % 2) * 0.044 - 0.022, w = Math.floor(i / 2) * 0.044 - 0.044; k.ball(0.016, [0.12 + u * 0.94 + w * 0.34, 0.03 - w * 0.12, 0.04 + w * 0.94 - u * 0.34], i % 3 ? { c: 0xffffff, r: 0.3 } : { c: 0xffd23e, r: 0.3 }, [1, 0.6, 1], 12); }
  return k.build();
}

function* mirror() {
  const k = new Kit();
  yield* clay(k, (x, y, z) => { const r = Math.hypot(x / 0.8, y - 0.265) - 0.142; return Math.hypot(r, z) - 0.0175 + 0.004 * Math.sin(Math.atan2(y - 0.265, x) * 18); }, [-0.155, 0.09, -0.03], [0.155, 0.44, 0.03], 0.0088, GOLD);
  k.put(new THREE.CylinderGeometry(0.138, 0.138, 0.008, 40), { c: 0xc4d8ee, r: 0.06, m: 0.9, g: 0.12 }, [0, 0.265, 0], [Math.PI / 2, 0, 0], [0.8, 1, 1]);
  k.lathe([[0, 0], [0.085, 0], [0.09, 0.012], [0.03, 0.03], [0.016, 0.05], [0.02, 0.08], [0.014, 0.115], [0, 0.115]], [0, 0, 0], GOLD, 22);
  const c: V3 = [0.02, 0.29, 0.006], INK: Look = { c: 0x1a2030, r: 0.6 };
  for (let i = 0; i < 8; i++) { // cracks run out from one point
    const a = i * 0.785 + 0.3 * Math.sin(i * 5), l = 0.055 + 0.03 * Math.abs(Math.sin(i * 3)), m: V3 = [c[0] + Math.cos(a) * l * 0.55, c[1] + Math.sin(a) * l * 0.55, 0.006], e: V3 = [c[0] + Math.cos(a + 0.22) * l, c[1] + Math.sin(a + 0.22) * l, 0.006];
    k.bar(c, m, 0.0024, INK, 4); k.bar(m, e, 0.0018, INK, 4);
    if (i % 2) k.bar(m, [c[0] + Math.cos(a + 0.785) * l * 0.5, c[1] + Math.sin(a + 0.785) * l * 0.5, 0.006], 0.0016, INK, 4);
  }
  const rnd = dice(3); // and the pieces lie below
  for (let i = 0; i < 6; i++) { const a = rnd() * 3.4 - 0.1; k.put(new THREE.CylinderGeometry(0.024 + rnd() * 0.014, 0.024 + rnd() * 0.014, 0.006, 3), { c: 0xc4d8ee, r: 0.06, m: 0.9, g: 0.15 }, [Math.cos(a) * 0.15, 0.006 + i * 0.001, Math.sin(a) * 0.1 + 0.02], [0.1, rnd() * 6, 0]); }
  return k.build();
}

function* mountain() {
  const k = new Kit(), peak = (x: number, z: number, px: number, pz: number, h: number, w: number) => h - Math.hypot(x - px, (z - pz) * 1.15) * (h / w) + 0.018 * Math.sin(Math.atan2(z - pz, x - px) * 7 + h * 30) * Math.min(1, Math.hypot(x - px, z - pz) * 12);
  const top = (x: number, z: number) => -melt(melt(-peak(x, z, -0.02, 0, 0.42, 0.2), -peak(x, z, 0.13, 0.02, 0.27, 0.14), 0.03), -peak(x, z, -0.16, 0.03, 0.22, 0.12), 0.03);
  yield* clay(k, (x, y, z) => Math.max((y - top(x, z)) * 0.42, -y), [-0.29, -0.012, -0.19], [0.29, 0.44, 0.2], 0.0128, { c: 0x6b6f8c, r: 0.9 });
  return paint(k.build(), (mix, x, y, z, up) => {
    const jag = 0.018 * Math.sin(x * 70 + z * 40);
    if (y > 0.285 + jag) mix.set(0xffffff);
    else if (y < 0.1 + jag && up > 0.1) mix.set(0x4f9a3a);
    else mix.multiplyScalar(0.8 + 0.4 * ramp(-0.02, 0.02, Math.sin(y * 90 + x * 30) * 0.02));
  });
}

function* mud() {
  const k = new Kit(), rnd = dice(33), M: Look = { c: 0x6a4020, r: 0.12 };
  const blobs = Array.from({ length: 9 }, (_, i) => { const a = (i / 9) * 6.28; return [Math.cos(a) * (0.12 + rnd() * 0.04), Math.sin(a) * (0.1 + rnd() * 0.03), 0.045 + rnd() * 0.03] as const; });
  yield* clay(k, (x, y, z) => {
    let d = egg(x, y, z, 0.15, 0.035, 0.12);
    for (const b of blobs) d = melt(d, egg(x - b[0], y, z - b[1], b[2], 0.024, b[2]), 0.02);
    for (const [bx, bz, h] of [[-0.12, 0.05, 0.13], [0.13, 0.03, 0.16], [0.08, -0.08, 0.11], [-0.06, -0.09, 0.15]] as const) d = melt(d, limb(x, y, z, [bx, 0.01, bz], [bx * 1.3, h, bz * 1.3], 0.024, 0.008), 0.035);
    return meet(d, -y, 0.006);
  }, [-0.24, -0.01, -0.2], [0.24, 0.2, 0.2], 0.0108, M);
  for (const [x, y, z, r] of [[-0.19, 0.22, 0.06, 0.018], [0.2, 0.25, 0.03, 0.02], [0.12, 0.2, -0.1, 0.014], [-0.09, 0.25, -0.1, 0.016]] as const) k.ball(r, [x, y, z], M, [1, 1.2, 1], 12);
  // one slipper goes in, and does not come out
  const S: Look = { c: 0x2a7be0, r: 0.5 };
  k.soft([0.09, 0.2, 0.024], [0.0, 0.14, 0.0], S, [-0.28, 0.1, 0.12], 0.012, 3);
  k.soft([0.08, 0.19, 0.012], [0.003, 0.143, 0.012], { c: 0xfffaf0, r: 0.6 }, [-0.28, 0.1, 0.12], 0.006);
  for (const s of [-1, 1]) k.pipe([[-0.02, 0.215, 0.0], [s * 0.028 - 0.008, 0.175, 0.038], [s * 0.046, 0.12, 0.03]], 0.0085, S, 7, 12);
  return k.build();
}

function* nail() {
  const k = new Kit(), one = (x: number, z: number, h: number, lean: number, r: number) => {
    const t: V3 = [x + lean * h, h + 0.05, z];
    k.bar([x, 0.05, z], t, r, STEEL, 12);
    k.put(new THREE.CylinderGeometry(r * 2.5, r * 2.2, r * 0.9, 20), STEEL, [t[0] + lean * r, t[1] + r, z], [0, 0, -Math.atan(lean)]);
  };
  k.soft([0.42, 0.06, 0.16], [0, 0.03, 0], WOOD, undefined, 0.01);
  for (let i = -2; i <= 2; i++) k.soft([0.41, 0.003, 0.004], [0, 0.061, i * 0.028], { c: 0x6e4420, r: 0.9 }, undefined, 0.001);
  one(-0.035, 0.0, 0.27, 0.07, 0.018);
  one(-0.15, 0.03, 0.13, -0.18, 0.012);
  // the bent one
  k.pipe([[0.1, 0.05, 0.03], [0.1, 0.13, 0.03], [0.125, 0.185, 0.03], [0.185, 0.2, 0.03]], 0.0125, STEEL, 10, 22);
  k.put(new THREE.CylinderGeometry(0.031, 0.028, 0.011, 18), STEEL, [0.19, 0.2, 0.03], [0, 0, -1.4]);
  for (const [x, y, a] of [[-0.1, 0.37, 0.8], [-0.02, 0.4, 0], [0.065, 0.375, -0.75]] as const) k.put(new THREE.CapsuleGeometry(0.006, 0.026, 3, 6), { c: 0xffd21e, r: 0.3, g: 0.8 }, [x, y, 0], [0, 0, a]);
  yield;
  return k.build();
}

function* net() {
  const k = new Kit(), ROPE: Look = { c: 0xf2f0e4, r: 0.8, g: 0.08 }, R = 0.135, C: V3 = [-0.03, 0.29, 0];
  k.put(new THREE.TorusGeometry(R, 0.0105, 9, 40), { c: 0xe0842a, r: 0.45 }, C, [1.15, 0, 0]);
  const at = (a: number, u: number): V3 => { const r = R * Math.sqrt(1 - u * u * 0.94), z = Math.sin(a) * r; return [C[0] + Math.cos(a) * r, C[1] - u * 0.25 - z * 0.45 * (1 - u), z * 0.92 + 0.02 * u]; };
  const N = 14;
  for (let i = 0; i < N; i++) for (const s of [-1, 1]) k.pipe([0, 0.25, 0.5, 0.75, 1].map((u) => at((i / N) * 6.28 + s * u * 0.9, u)), 0.0028, ROPE, 4, 12);
  yield;
  k.bar([0.09, 0.265, 0.02], [0.25, 0.36, 0.07], 0.0125, WOOD, 10);
  // a small fish is not happy
  yield* clay(k, (x, y, z) => { let d = egg(x + 0.02, y - 0.13, z - 0.025, 0.062, 0.036, 0.024); for (const s of [-1, 1]) d = melt(d, limb(x, y, z, [-0.075, 0.13, 0.025], [-0.115, 0.13 + s * 0.03, 0.025], 0.012, 0.007), 0.015); return d; }, [-0.14, 0.08, -0.01], [0.06, 0.18, 0.06], 0.0075, { c: 0xff8a2a, r: 0.25, g: 0.1 });
  eye(k, [0.012, 0.142, 0.043], 0.011);
  pad(k, [-0.03, 0.012, 0], [0, 0, 0], [0.11, 0.012, 0.09], WATER, 18);
  return k.build();
}

function* paintpot() {
  const k = new Kit(), BLUE: Look = { c: 0x1f8ae8, r: 0.08, g: 0.1 };
  k.lathe([[0, 0], [0.115, 0], [0.12, 0.008], [0.12, 0.205], [0.127, 0.212], [0.12, 0.219], [0.11, 0.212], [0.11, 0.17], [0, 0.17]], [-0.02, 0, 0], STEEL, 34);
  k.cyl(0.11, 0.11, 0.01, [-0.02, 0.192, 0], BLUE, undefined, 30);
  k.lathe([[0.1212, 0.045], [0.1225, 0.048], [0.1225, 0.13], [0.1212, 0.133]], [-0.02, 0, 0], { c: 0xfffaf0, r: 0.7 }, 34);
  for (let i = 0; i < 6; i++) k.soft([0.028, 0.05, 0.008], [-0.02 + Math.sin(-0.62 + i * 0.25) * 0.123, 0.09, Math.cos(-0.62 + i * 0.25) * 0.123], { c: [0xe0281e, 0xff8a1e, 0xffd21e, 0x35a83e, 0x1f8ae8, 0x8a3cb0][i]!, r: 0.4 }, [0, -0.62 + i * 0.25, 0], 0.003);
  yield* clay(k, (x, y, z) => { // paint runs over the edge
    let d = 1;
    for (const [a, l, r] of [[1.0, 0.13, 0.018], [1.25, 0.075, 0.015], [0.72, 0.1, 0.014], [1.5, 0.05, 0.013]] as const) { const px = -0.02 + Math.cos(a) * 0.124, pz = Math.sin(a) * 0.124; d = melt(d, limb(x, y, z, [px, 0.212, pz], [px, 0.212 - l, pz], r * 0.8, r), 0.012); }
    return melt(d, Math.max(Math.abs(Math.hypot(x + 0.02, z) - 0.12) - 0.01, Math.abs(y - 0.216) - 0.006, 0.09 - z * 1.2), 0.012);
  }, [-0.06, 0.04, 0.04], [0.12, 0.24, 0.16], 0.0085, BLUE);
  const g = new Kit(); // the brush
  g.soft([0.026, 0.13, 0.014], [0, 0.17, 0], { c: 0xe0a04a, r: 0.45 }, undefined, 0.006);
  g.soft([0.06, 0.036, 0.022], [0, 0.088, 0], STEEL, undefined, 0.004);
  g.soft([0.056, 0.055, 0.018], [0, 0.045, 0], { c: 0x5a3820, r: 0.9 }, undefined, 0.005);
  g.soft([0.058, 0.036, 0.021], [0, 0.018, 0], BLUE, undefined, 0.009);
  const brush = g.build().applyMatrix4(new THREE.Matrix4().makeRotationZ(-0.6).setPosition(-0.02, 0.2, 0.0));
  return merge(k.build(), brush);
}

function* peanut() {
  const k = new Kit(), shell = (x: number, y: number, z: number) => {
    const d = melt(egg(x, y - 0.12, z, 0.092, 0.115, 0.086), egg(x, y - 0.29, z, 0.076, 0.1, 0.072), 0.05), a = Math.atan2(z, x);
    return d + 0.0042 * Math.max(0, Math.cos(a * 10)) + 0.0028 * Math.sin(y * 95) * Math.cos(a * 5);
  };
  yield* clay(k, (x, y, z) => shell(x, y, z), [-0.11, -0.005, -0.1], [0.11, 0.41, 0.1], 0.0105, { c: 0xd9a55c, r: 0.85 });
  const g = paint(k.build(), (mix, x, y, z) => mix.multiplyScalar(0.72 + 0.38 * ramp(-0.004, 0.004, Math.cos(Math.atan2(z, x) * 10) * 0.004 + 0.001 * Math.sin(y * 190))));
  g.applyMatrix4(new THREE.Matrix4().makeRotationZ(0.16).setPosition(-0.02, 0.01, 0));
  const k2 = new Kit();
  // an open half with two nuts
  yield* clay(k2, (x, y, z) => { const d = melt(egg(x - 0.11, y - 0.045, z - 0.1, 0.06, 0.045, 0.045), egg(x - 0.185, y - 0.045, z - 0.075, 0.052, 0.042, 0.04), 0.03); return carve(d, melt(egg(x - 0.11, y - 0.07, z - 0.1, 0.05, 0.045, 0.036), egg(x - 0.185, y - 0.07, z - 0.075, 0.042, 0.042, 0.031), 0.02), 0.006); }, [0.03, 0, 0.03], [0.25, 0.1, 0.16], 0.0085, { c: 0xe2b26c, r: 0.85 });
  for (const [x, z] of [[0.112, 0.1], [0.183, 0.076]] as const) pad(k2, [x, 0.062, z], [0, 0.35, 0], [0.034, 0.028, 0.025], { c: 0xb0502c, r: 0.45 }, 14);
  eyes(k2, -0.055, 0.3, 0.064, 0.026, 0.016);
  k2.pipe([[-0.078, 0.262, 0.056], [-0.052, 0.248, 0.062], [-0.026, 0.262, 0.058]], 0.004, { c: 0x5a2a14, r: 0.6 }, 5, 10);
  return merge(g, k2.build());
}

function* radio() {
  const k = new Kit(), BODY: Look = { c: 0xe04a2a, r: 0.3 };
  k.soft([0.4, 0.23, 0.11], [0, 0.135, 0], BODY, undefined, 0.035, 4);
  k.soft([0.37, 0.2, 0.02], [0, 0.135, 0.05], { c: 0xfff0d0, r: 0.5 }, undefined, 0.01);
  k.cyl(0.078, 0.078, 0.01, [-0.085, 0.135, 0.062], { c: 0x2a1a14, r: 0.9 }, [Math.PI / 2, 0, 0], 32);
  for (const r of [0.078, 0.058, 0.038, 0.018]) k.ring(r, 0.004, [-0.085, 0.135, 0.068], GOLD, undefined, 32);
  k.soft([0.14, 0.045, 0.008], [0.095, 0.19, 0.063], { c: 0xffd98a, r: 0.3, g: 0.9 }, undefined, 0.004);
  for (let i = 0; i < 9; i++) k.box([0.0025, i % 2 ? 0.012 : 0.02, 0.003], [0.04 + i * 0.0138, 0.19, 0.0685], { c: 0x5a2a14 });
  k.box([0.004, 0.04, 0.004], [0.112, 0.19, 0.0695], { c: 0xe0181e, g: 0.6 });
  for (const x of [0.055, 0.135]) { k.cyl(0.025, 0.028, 0.024, [x, 0.1, 0.07], { c: 0x2a1a14, r: 0.35 }, [Math.PI / 2, 0, 0], 20); k.box([0.004, 0.018, 0.004], [x, 0.11, 0.083], WHITE); }
  yield;
  k.pipe([[-0.15, 0.25, 0], [-0.14, 0.29, 0], [0, 0.3, 0], [0.14, 0.29, 0], [0.15, 0.25, 0]], 0.009, { c: 0x2a1a14, r: 0.5 }, 8, 26);
  k.bar([0.17, 0.25, -0.03], [0.24, 0.43, -0.05], 0.0035, STEEL, 6);
  k.ball(0.009, [0.24, 0.435, -0.05], STEEL, 1, 8);
  for (const s of [-1, 1]) k.soft([0.05, 0.022, 0.08], [s * 0.13, 0.011, 0], { c: 0x2a1a14, r: 0.7 }, undefined, 0.006);
  const note = (x: number, y: number, z: number, c: number) => { const L: Look = { c, r: 0.3, g: 0.45 }; pad(k, [x, y, z], [0, 0, 0.35], [0.021, 0.015, 0.012], L); k.bar([x + 0.018, y + 0.004, z], [x + 0.018, y + 0.075, z], 0.0045, L, 6); k.pipe([[x + 0.018, y + 0.075, z], [x + 0.036, y + 0.056, z], [x + 0.04, y + 0.036, z]], 0.005, L, 6, 10); };
  note(-0.2, 0.31, 0.05, 0xffd21e);
  note(-0.09, 0.355, 0.05, 0x35c8e8);
  return k.build();
}

/** A heap of small grains on a dome. */
const grains = (k: Kit, n: number, seed: number, R: number, H: number, y0: number, size: V3, looks: Look[]) => {
  const rnd = dice(seed), g = new THREE.SphereGeometry(1, 6, 4);
  for (let i = 0; i < n; i++) { const a = rnd() * 6.28, u = Math.sqrt(rnd()), r = u * R; k.put(g, looks[i % looks.length]!, [Math.cos(a) * r, y0 + H * Math.sqrt(1 - u * u * 0.98), Math.sin(a) * r], [rnd() * 3, rnd() * 3, rnd() * 3], size); }
};

function* rice() {
  const k = new Kit(), W: Look = { c: 0xfffdf6, r: 0.5, g: 0.12 };
  k.lathe([[0, 0], [0.13, 0], [0.19, 0.02], [0.215, 0.034], [0.205, 0.036], [0.13, 0.014], [0, 0.014]], [0, 0, 0], { c: 0x2f8a34, r: 0.4 }, 32); // a leaf plate
  k.lathe([[0.15, 0.012], [0.148, 0.06], [0.125, 0.12], [0.085, 0.165], [0.04, 0.185], [0, 0.19]], [0, 0, 0], { c: 0xf6f0e2, r: 0.7, g: 0.08 }, 28);
  yield;
  grains(k, 420, 19, 0.15, 0.178, 0.016, [0.0135, 0.0052, 0.0052], [W, W, { c: 0xfff4dc, r: 0.5, g: 0.1 }]);
  yield;
  pad(k, [0, 0.202, 0], [0, 0, 0], [0.05, 0.02, 0.05], { c: 0xffc21e, r: 0.12, g: 0.15 }, 16); // ghee
  for (const a of [0.5, 2.2, 4.1]) blade(k, [Math.cos(a) * 0.01, 0.216, Math.sin(a) * 0.01], [0.9, a, 0.3], 0.045, 0.014, GREEN);
  pad(k, [0.165, 0.045, 0.09], [0, 0.5, 0], [0.034, 0.022, 0.02], { c: 0xc8261e, r: 0.2, g: 0.05 }, 12); // pickle
  steam(k, 0, 0.25, 0, 3);
  return k.build();
}

function* root() {
  const k = new Kit(), rnd = dice(27), arms: [V3, V3, V3][] = [];
  for (let i = 0; i < 7; i++) { const a = (i / 7) * 6.28 + 0.35, r = 0.12 + rnd() * 0.05; arms.push([[Math.cos(a) * 0.03, 0.19, Math.sin(a) * 0.03], [Math.cos(a) * r * 0.85, 0.115 + rnd() * 0.03, Math.sin(a) * r * 0.7], [Math.cos(a) * r * 1.35, 0.012, Math.sin(a) * r * 1.05]]); }
  yield* clay(k, (x, y, z) => {
    let d = limb(x, y, z, [0, 0.17, 0], [0, 0.29, 0], 0.062, 0.042);
    for (const [a, b, c] of arms) { d = melt(d, limb(x, y, z, a, b, 0.032, 0.02), 0.03); d = melt(d, limb(x, y, z, b, c, 0.02, 0.008), 0.014); }
    return d + 0.0028 * Math.sin(y * 85 + x * 20);
  }, [-0.25, -0.005, -0.21], [0.25, 0.34, 0.21], 0.0112, { c: 0xb8824a, r: 0.85 });
  eyes(k, 0, 0.235, 0.052, 0.023, 0.0155);
  k.pipe([[-0.016, 0.2, 0.062], [0, 0.206, 0.064], [0.016, 0.2, 0.062]], 0.0038, { c: 0x4a2410, r: 0.6 }, 5, 8);
  k.bar([0, 0.31, 0], [0.005, 0.355, 0], 0.012, GREEN, 8);
  for (const s of [-1, 1]) blade(k, [0.005, 0.35, 0], [0.2, 0, s * 0.95], 0.1, 0.03, s > 0 ? GREEN : { c: 0x7cc83e, r: 0.45, g: 0.05 });
  return k.build();
}

function* rope() {
  const k = new Kit(), pts: V3[] = [];
  for (let i = 0; i <= 90; i++) { const u = i / 90, a = u * 6.28 * 4.4; pts.push([Math.cos(a) * (0.135 - 0.01 * Math.sin(u * 9)), 0.032 + u * 0.19, Math.sin(a) * 0.12]); }
  pts.push([0.02, 0.28, 0.1], [0.12, 0.33, 0.09], [0.19, 0.27, 0.12], [0.2, 0.15, 0.15], [0.205, 0.05, 0.17]);
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), f = curve.computeFrenetFrames(330, false), P = curve.getPoints(330);
  for (let s = 0; s < 3; s++) { // three strands, twisted
    const line = P.map((p, i) => { const a = i * 0.42 + (s * 6.283) / 3; return p.clone().addScaledVector(f.normals[i]!, Math.cos(a) * 0.013).addScaledVector(f.binormals[i]!, Math.sin(a) * 0.013); });
    k.put(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(line), 660, 0.0155, 5), { c: [0xd8a85a, 0xe6bd74, 0xc89546][s]!, r: 0.9 });
    yield;
  }
  k.ball(0.034, [0.205, 0.045, 0.17], { c: 0xd8a85a, r: 0.9 }, [1, 1, 1], 12);
  for (let i = 0; i < 7; i++) k.bar([0.205, 0.03, 0.17], [0.205 + Math.cos(i) * 0.026, 0.003, 0.17 + Math.sin(i) * 0.026], 0.0035, { c: 0xe6bd74, r: 0.9 }, 4);
  return k.build();
}

function* sack() {
  const k = new Kit();
  yield* clay(k, (x, y, z) => {
    let d = melt(egg(x, y - 0.14, z, 0.155, 0.16, 0.125), block(x, y - 0.06, z, 0.13, 0.06, 0.1, 0.05), 0.05);
    d = melt(d, limb(x, y, z, [0, 0.27, 0], [0, 0.32, 0], 0.04, 0.036), 0.05);
    d = melt(d, Math.max(egg(x, y - 0.375, z, 0.085 + 0.01 * Math.sin(Math.atan2(z, x) * 7), 0.045, 0.07)), 0.02);
    return meet(d + 0.004 * Math.sin(x * 38 + y * 22) * Math.sin(y * 31), -y, 0.012);
  }, [-0.18, -0.01, -0.15], [0.18, 0.43, 0.15], 0.0118, { c: 0xc79a5e, r: 0.98 });
  const g = paint(k.build(), (mix, x, y, z) => { const t = Math.sin(y * 420) * Math.sin((Math.atan2(z, x) * 0.14) * 420); mix.multiplyScalar(0.86 + 0.16 * Math.sign(t)); if (Math.abs(y - 0.15) < 0.012 || Math.abs(y - 0.115) < 0.007) mix.lerp(new THREE.Color(0x2a5fb0), 0.75); });
  const k2 = new Kit();
  for (const y of [0.298, 0.312]) k2.ring(0.043, 0.0095, [0, y, 0], { c: 0xe0402a, r: 0.8 }, [Math.PI / 2, 0, 0], 22);
  k2.pipe([[0.02, 0.305, 0.045], [0.05, 0.27, 0.07], [0.045, 0.23, 0.09]], 0.007, { c: 0xe0402a, r: 0.8 }, 6, 12);
  return merge(g, k2.build());
}

function* salt() {
  const k = new Kit(), W: Look = { c: 0xffffff, r: 0.6, g: 0.15 }, g = new Kit();
  g.lathe([[0, 0], [0.066, 0], [0.072, 0.01], [0.058, 0.16], [0, 0.16]], [0, 0, 0], { c: 0xdcecf4, r: 0.08, g: 0.12 }, 8);
  g.lathe([[0.062, 0.155], [0.064, 0.165], [0.058, 0.195], [0.035, 0.218], [0, 0.224]], [0, 0, 0], STEEL, 24);
  for (let i = 0; i < 7; i++) { const a = i * 1.047, r = i ? 0.022 : 0; g.ball(0.0055, [Math.cos(a) * r, i ? 0.2195 : 0.224, Math.sin(a) * r], BLACK, 1, 7); }
  g.soft([0.05, 0.06, 0.008], [0, 0.085, 0.062], { c: 0x1f62c4, r: 0.4 }, [-0.08, 0, 0], 0.003);
  const shaker = g.build().applyMatrix4(new THREE.Matrix4().makeRotationZ(2.2).setPosition(0.13, 0.36, 0));
  yield;
  k.lathe([[0.135, 0], [0.09, 0.05], [0.045, 0.1], [0.012, 0.13], [0, 0.132]], [-0.08, 0, 0.01], W, 26);
  const rnd = dice(44);
  for (let i = 0; i < 60; i++) { const u = rnd(), s = 0.004 + rnd() * 0.0035; k.box([s, s, s], [-0.075 + (rnd() - 0.5) * 0.035, 0.13 + u * 0.12, 0.01 + (rnd() - 0.5) * 0.035], W, [u * 5, u * 9, 0]); }
  for (let i = 0; i < 40; i++) { const a = rnd() * 6.28, r = 0.11 + rnd() * 0.07, s = 0.005 + rnd() * 0.004; k.box([s, s, s], [-0.08 + Math.cos(a) * r, 0.004, 0.01 + Math.sin(a) * r * 0.8], W, [rnd(), rnd() * 5, 0]); }
  return merge(shaker, k.build());
}

function* scarf() {
  const k = new Kit();
  yield* clay(k, (x, y, z) => {
    const a = Math.atan2(z, x), r = Math.hypot(x, z * 1.12), fold = 0.006 * Math.sin(a * 5 + y * 60);
    let d = Math.hypot(r - 0.108, (y - 0.3 - 0.018 * Math.sin(a)) * 0.95) - 0.052 - fold;
    d = melt(d, Math.hypot(r - 0.1, y - 0.235) - 0.044 - fold, 0.02);
    d = melt(d, egg(x - 0.055, y - 0.245, z - 0.115, 0.046, 0.05, 0.038), 0.02); // the knot
    d = melt(d, block(x - 0.075, y - 0.13, z - 0.125 + 0.01 * Math.sin(y * 30), 0.045, 0.11, 0.013, 0.012), 0.02);
    return melt(d, block(x - 0.012 - (0.24 - y) * 0.12, y - 0.155, z - 0.13, 0.04, 0.095, 0.012, 0.011), 0.016);
  }, [-0.18, 0.0, -0.17], [0.18, 0.38, 0.18], 0.0112, { c: 0xe0283a, r: 0.95 });
  const g = paint(k.build(), (mix, x, y, z) => { const a = Math.atan2(z, x), s = y > 0.21 ? Math.sin(a * 7 + y * 8) : Math.sin(y * 105); if (s > 0.62) mix.set(0xffe2a0); else if (s < -0.86) mix.set(0x1f5c4a); });
  const k2 = new Kit();
  for (let i = 0; i < 8; i++) k2.bar([0.037 + i * 0.011, 0.028, 0.125], [0.036 + i * 0.0115, 0.004, 0.127], 0.0042, { c: 0xffe2a0, r: 0.95 }, 5);
  for (let i = 0; i < 7; i++) k2.bar([-0.002 + i * 0.011, 0.065, 0.132], [-0.004 + i * 0.0115, 0.036, 0.136], 0.0042, { c: 0xffe2a0, r: 0.95 }, 5);
  // the neck it keeps warm
  k2.lathe([[0.085, 0.16], [0.068, 0.23], [0.062, 0.36], [0.064, 0.4], [0.05, 0.415], [0, 0.42]], [0, 0, 0], { c: 0xd9a878, r: 0.6 }, 22);
  k2.lathe([[0, 0], [0.09, 0], [0.095, 0.01], [0.06, 0.03], [0.05, 0.16], [0.085, 0.17]], [0, 0, 0], WOOD, 22);
  return merge(g, k2.build());
}

function* smoke() {
  const k = new Kit(), rnd = dice(31), puffs: [number, number, number, number][] = [];
  for (let i = 0; i < 11; i++) { const u = i / 10; puffs.push([0.05 * Math.sin(u * 5) + u * 0.07 - 0.03, 0.15 + u * 0.24, (rnd() - 0.5) * 0.05, 0.038 + u * 0.045 + rnd() * 0.012]); if (i > 4) puffs.push([0.05 * Math.sin(u * 5) + u * 0.07 - 0.03 + (i & 1 ? 0.075 : -0.075), 0.13 + u * 0.23, 0.02, 0.035 + u * 0.025]); }
  yield* clay(k, (x, y, z) => { let d = 1; for (const p of puffs) d = melt(d, ball(x - p[0], y - p[1], z - p[2], p[3]), 0.016); return d; }, [-0.2, 0.08, -0.13], [0.24, 0.5, 0.13], 0.0125, { c: 0xe6e4ea, r: 1, g: 0.12 });
  const g = paint(k.build(), (mix, _x, y, _z, up) => mix.lerp(new THREE.Color(0x77747e), ramp(0.3, -0.9, up) * 0.6 + ramp(0.25, 0.1, y) * 0.3));
  const k2 = new Kit(), CLAYPOT: Look = { c: 0xb8562a, r: 0.75 };
  k2.lathe([[0, 0], [0.055, 0], [0.06, 0.012], [0.03, 0.035], [0.035, 0.05], [0.085, 0.09], [0.09, 0.115], [0.082, 0.118], [0.07, 0.1], [0, 0.095]], [-0.03, 0, 0], CLAYPOT, 26);
  for (let i = 0; i < 9; i++) { const a = i * 0.7; k2.ball(0.018, [-0.03 + Math.cos(a) * 0.04, 0.108, Math.sin(a) * 0.04], i % 3 ? { c: 0x2a2220, r: 0.95 } : { c: 0xff5a1a, g: 1.6 }, 1, 8); }
  eyes(k2, 0.045, 0.375, 0.085, 0.026, 0.016);
  pad(k2, [0.045, 0.34, 0.094], [0, 0, 0], [0.011, 0.008, 0.006], { c: 0x4a4450, r: 0.6 });
  return merge(g, k2.build());
}

function* stone() {
  const k = new Kit(), rock = (x: number, y: number, z: number, rx: number, ry: number, rz: number, s: number) => egg(x, y, z, rx, ry, rz) + 0.0085 * Math.sin(x * 34 + s) * Math.sin(y * 41 + s * 2) + 0.005 * Math.sin(z * 53 + x * 29 + s);
  yield* clay(k, (x, y, z) => {
    let d = Math.max(rock(x, y - 0.075, z, 0.18, 0.095, 0.135, 1), -y);
    d = Math.min(d, rock(x + 0.015, y - 0.215, z - 0.005, 0.125, 0.068, 0.1, 3));
    return Math.min(d, rock(x - 0.012, y - 0.32, z, 0.078, 0.05, 0.066, 5));
  }, [-0.21, -0.01, -0.16], [0.21, 0.39, 0.16], 0.0118, { c: 0x8f8d92, r: 0.85 });
  const g = paint(k.build(), (mix, x, y, z, up) => { mix.multiplyScalar(0.78 + 0.22 * up + 0.1 * Math.sin(x * 160) * Math.sin(y * 140 + z * 90)); if (y > 0.275) mix.lerp(new THREE.Color(0xc8a48a), 0.35); if (y < 0.05 && up > 0.0) mix.lerp(new THREE.Color(0x5a8a3a), 0.6); });
  const k2 = new Kit();
  eyes(k2, 0.0, 0.225, 0.097, 0.034, 0.02);
  k2.bar([-0.025, 0.187, 0.1], [0.025, 0.187, 0.1], 0.0045, { c: 0x3a383c, r: 0.7 }, 6);
  for (const s of [-1, 1]) k2.bar([s * 0.014, 0.252, 0.1], [s * 0.055, 0.262, 0.088], 0.007, { c: 0x4c4a50, r: 0.8 }, 6);
  return merge(g, k2.build());
}

function* syringe() {
  const g = new Kit(), CLEAR: Look = { c: 0xe2f2fa, r: 0.06, g: 0.14 };
  g.lathe([[0, 0], [0.05, 0], [0.05, 0.2], [0.066, 0.2], [0.066, 0.212], [0, 0.212]], [0, 0, 0], CLEAR, 26);
  g.lathe([[0.0508, 0.004], [0.052, 0.006], [0.052, 0.12], [0.0508, 0.122]], [0, 0, 0], { c: 0x35c878, r: 0.08, g: 0.3 }, 26);
  for (let i = 0; i < 7; i++) g.soft([i % 2 ? 0.026 : 0.04, 0.0045, 0.006], [0, 0.03 + i * 0.024, 0.051], { c: 0x14304a, r: 0.6 }, undefined, 0.001);
  g.cyl(0.02, 0.02, 0.1, [0, 0.26, 0], { c: 0xfaf8f4, r: 0.4 }, undefined, 14);
  g.cyl(0.048, 0.048, 0.014, [0, 0.315, 0], { c: 0xfaf8f4, r: 0.4 }, undefined, 24);
  g.lathe([[0.02, 0], [0.014, -0.03], [0.006, -0.04], [0, -0.04]], [0, 0, 0], { c: 0xff8a2a, r: 0.35 }, 16);
  g.bar([0, -0.035, 0], [0, -0.125, 0], 0.0032, STEEL, 6);
  yield;
  const body = g.build().applyMatrix4(new THREE.Matrix4().makeRotationZ(-0.62).setPosition(-0.045, 0.145, 0));
  const k = new Kit();
  pad(k, [-0.13, 0.022, 0], [0, 0, 0], [0.012, 0.02, 0.012], { c: 0x35c878, r: 0.05, g: 0.4 }, 12);
  for (const [x, y] of [[-0.175, 0.07], [-0.19, 0.015], [-0.085, 0.01]] as const) k.ball(0.008, [x, y, 0], { c: 0x35c878, r: 0.05, g: 0.4 }, 1, 9);
  // cotton
  for (let i = 0; i < 6; i++) k.ball(0.028, [0.13 + Math.cos(i * 1.05) * 0.026, 0.028 + (i & 1) * 0.012, 0.09 + Math.sin(i * 1.05) * 0.022], WHITE, 1, 10);
  return merge(body, k.build());
}

function* tea() {
  const k = new Kit(), GLASS: Look = { c: 0xe8dcc4, r: 0.05, g: 0.1 }, CHAI: Look = { c: 0xb8682c, r: 0.12, g: 0.14 };
  k.lathe([[0, 0], [0.12, 0.002], [0.17, 0.02], [0.175, 0.028], [0.12, 0.012], [0, 0.01]], [0, 0, 0], STEEL, 32);
  k.lathe([[0, 0.012], [0.062, 0.012], [0.07, 0.03], [0.066, 0.07], [0.082, 0.19], [0, 0.19]], [-0.02, 0, 0], CHAI, 12);
  k.lathe([[0.082, 0.185], [0.0865, 0.232], [0.083, 0.234], [0.078, 0.19]], [-0.02, 0, 0], GLASS, 24);
  for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.28; k.bar([-0.02 + Math.cos(a) * 0.068, 0.06, Math.sin(a) * 0.068], [-0.02 + Math.cos(a) * 0.081, 0.18, Math.sin(a) * 0.081], 0.004, GLASS, 5); }
  k.lathe([[0.08, 0.19], [0.05, 0.196], [0, 0.197]], [-0.02, 0, 0], { c: 0xd8a064, r: 0.5, g: 0.1 }, 24);
  yield;
  for (const [x, y, z, r] of [[0.115, 0.036, 0.055, 0.2], [0.125, 0.056, 0.035, -0.35]] as const) { k.soft([0.085, 0.018, 0.05], [x, y, z], { c: 0xe0a04a, r: 0.8 }, [0, r, 0.05], 0.007); for (let i = -1; i <= 1; i++) k.ball(0.0035, [x + i * 0.022, y + 0.0095, z], { c: 0x9a5a20 }, 1, 6); }
  steam(k, -0.02, 0.255, 0, 3);
  return k.build();
}

function* thermometer() {
  const k = new Kit();
  yield* clay(k, (x, y, z) => melt(limb(x, y, z, [0, 0.08, 0], [0, 0.39, 0], 0.044, 0.042), ball(x, y - 0.07, z, 0.068), 0.02), [-0.08, -0.005, -0.08], [0.08, 0.445, 0.08], 0.0108, { c: 0xf2f8fc, r: 0.08, g: 0.12 });
  k.ball(0.05, [0, 0.07, 0.024], { c: 0xe8141e, r: 0.12, g: 0.4 }, [1, 1, 1], 20);
  k.bar([0, 0.08, 0.034], [0, 0.35, 0.034], 0.0135, { c: 0xe8141e, r: 0.12, g: 0.4 }, 10);
  for (let i = 0; i < 9; i++) k.soft([i % 2 ? 0.016 : 0.026, 0.0045, 0.005], [0.028, 0.15 + i * 0.026, 0.034], { c: 0x24344a, r: 0.6 }, [0, 0.5, 0], 0.001);
  eyes(k, 0, 0.082, 0.066, 0.019, 0.0125);
  k.pipe([[-0.013, 0.048, 0.071], [0, 0.054, 0.074], [0.013, 0.048, 0.071]], 0.0032, { c: 0x4a0408 }, 5, 8);
  // too hot: drops of sweat, waves of heat
  for (const [x, y] of [[-0.085, 0.13], [0.09, 0.1]] as const) { k.ball(0.012, [x, y, 0.03], WATER, 1, 10); k.put(new THREE.ConeGeometry(0.0105, 0.024, 9), WATER, [x, y + 0.017, 0.03]); }
  for (const s of [-1, 1]) for (let i = 0; i < 2; i++) { const x = s * (0.085 + i * 0.045); k.pipe([[x, 0.27, 0], [x + 0.014, 0.305, 0], [x - 0.014, 0.345, 0], [x, 0.38, 0]], 0.006, { c: 0xff6a1e, r: 0.4, g: 0.8 }, 6, 16); }
  return k.build();
}

function* thread() {
  const k = new Kit(), T = [0xe8203a, 0xf0485a];
  k.lathe([[0, 0], [0.115, 0], [0.12, 0.01], [0.12, 0.028], [0.07, 0.045], [0.05, 0.06], [0.05, 0.25], [0.07, 0.265], [0.12, 0.282], [0.12, 0.3], [0.115, 0.31], [0.024, 0.31], [0.024, 0.29], [0, 0.29]], [-0.03, 0, 0], { c: 0xe0a862, r: 0.6 }, 30);
  for (let i = 0; i < 15; i++) k.put(new THREE.TorusGeometry(0.088 + 0.008 * Math.sin((i / 14) * Math.PI), 0.0088, 6, 30), { c: T[i & 1]!, r: 0.65, g: 0.05 }, [-0.03, 0.056 + i * 0.0142, 0], [Math.PI / 2 + (i & 1 ? 0.04 : -0.04), 0, 0]);
  yield;
  k.pipe([[0.06, 0.2, 0.05], [0.13, 0.16, 0.09], [0.12, 0.07, 0.12], [0.18, 0.04, 0.1], [0.2, 0.14, 0.06], [0.185, 0.305, 0.03]], 0.0048, { c: 0xe8203a, r: 0.65, g: 0.05 }, 6, 44);
  k.put(new THREE.ConeGeometry(0.008, 0.3, 8), STEEL, [0.17, 0.19, 0.03], [Math.PI, 0, 0.06]);
  k.put(new THREE.TorusGeometry(0.011, 0.0035, 6, 14), STEEL, [0.161, 0.348, 0.03], [0, 0, 0.06], [0.7, 1.5, 1]);
  return k.build();
}

function* tree() {
  const k = new Kit(), rnd = dice(17), puffs = Array.from({ length: 13 }, (_, i) => { const a = i * 2.4, r = 0.03 + (i / 13) * 0.11; return [Math.cos(a) * r, 0.29 + 0.085 * Math.sin(i * 1.7) - r * 0.2, Math.sin(a) * r * 0.85, 0.06 + rnd() * 0.02] as const; });
  yield* clay(k, (x, y, z) => {
    let d = limb(x, y, z, [0, 0.0, 0], [0.005, 0.22, 0], 0.036, 0.024);
    for (let i = 0; i < 5; i++) { const a = i * 1.257; d = melt(d, limb(x, y, z, [0, 0.035, 0], [Math.cos(a) * 0.07, 0.004, Math.sin(a) * 0.07], 0.018, 0.009), 0.02); }
    return d;
  }, [-0.09, -0.01, -0.09], [0.09, 0.26, 0.09], 0.0098, BARK);
  const k2 = new Kit();
  yield* clay(k2, (x, y, z) => { let d = 1; for (const p of puffs) d = melt(d, ball(x - p[0], y - p[1], z - p[2], p[3]), 0.012); return d + 0.004 * Math.sin(x * 90) * Math.sin(y * 85) * Math.sin(z * 95); }, [-0.24, 0.12, -0.2], [0.24, 0.46, 0.2], 0.0122, { c: 0x3f9a2e, r: 0.7, g: 0.03 });
  const crown = paint(k2.build(), (mix, x, y, z, up) => mix.lerp(new THREE.Color(0x9ad84a), ramp(0, 1, up) * 0.5).multiplyScalar(0.75 + 0.35 * ramp(0.15, 0.42, y) + 0.08 * Math.sin(x * 120 + z * 100)));
  for (let i = 0; i < 7; i++) { const a = i * 0.9 - 0.5; k.ball(0.019, [Math.cos(a) * 0.15, 0.24 + 0.035 * Math.sin(i * 2.3), Math.abs(Math.sin(a)) * 0.12 + 0.07], { c: 0xffa21e, r: 0.35, g: 0.12 }, [0.85, 1.15, 0.85], 10); } // mangoes
  return merge(k.build(), crown);
}

function* tyre() {
  const k = new Kit(), RUB: Look = { c: 0x232326, r: 0.8 };
  yield* clay(k, (x, y, z) => {
    const a = Math.atan2(y - 0.205, x), r = Math.hypot(x, y - 0.205);
    let d = block(r - 0.148, z, 0, 0.056, 0.06, 1, 0.03);
    d += r > 0.19 ? 0.0055 * ramp(0.1, 0.35, Math.sin(a * 26 + Math.sign(z) * 1.2)) : 0;
    return carve(d, egg(x - 0.075, y - 0.325, z - 0.06, 0.032, 0.026, 0.05), 0.012); // the hole
  }, [-0.22, -0.01, -0.075], [0.22, 0.42, 0.075], 0.0108, RUB);
  const k2 = new Kit();
  k2.ring(0.17, 0.0035, [0, 0.205, 0.058], { c: 0xf2f2ea, r: 0.7 }, undefined, 44);
  // the air comes out
  for (let i = 0; i < 3; i++) { const y = 0.335 + (i - 1) * 0.03; k2.pipe([[0.1, 0.33 + (i - 1) * 0.012, 0.075], [0.15, y + 0.012, 0.09], [0.19, y - 0.004, 0.1], [0.23, y + 0.012, 0.11]], 0.007, { c: 0xffffff, r: 0.6, g: 0.4 }, 7, 16); }
  k2.bar([0.075, 0.33, 0.03], [0.055, 0.36, 0.1], 0.006, STEEL, 7);
  k2.cyl(0.016, 0.016, 0.006, [0.054, 0.362, 0.104], STEEL, [1.2, 0, 0.3], 14);
  k2.soft([0.06, 0.04, 0.008], [-0.105, 0.09, 0.063], { c: 0xe0402a, r: 0.7 }, [0, 0, 0.7], 0.004); // an old patch
  return merge(k.build(), k2.build());
}

function* vine() {
  const k = new Kit(), rnd = dice(23), W: Look = { c: 0xd8b078, r: 0.8 };
  for (const x of [-0.15, 0, 0.15]) k.soft([0.02, 0.42, 0.016], [x, 0.21, -0.02], W, undefined, 0.005);
  for (const y of [0.09, 0.22, 0.35]) k.soft([0.36, 0.018, 0.014], [0, y, -0.012], W, undefined, 0.005);
  const line: V3[] = [[-0.08, 0, 0.01], [-0.15, 0.08, 0.02], [-0.06, 0.16, 0.02], [0.08, 0.17, 0.02], [0.15, 0.25, 0.02], [0.05, 0.31, 0.02], [-0.07, 0.32, 0.02], [-0.13, 0.4, 0.02]];
  k.pipe(line, 0.0095, { c: 0x4c8a26, r: 0.6 }, 8, 60);
  const c = new THREE.CatmullRomCurve3(line.map((p) => new THREE.Vector3(...p)));
  for (let i = 0; i < 17; i++) {
    const p = c.getPoint(0.06 + (i / 17) * 0.92), a = (i & 1 ? 1 : -1) * (0.7 + rnd()) + (i > 11 ? 0.6 : 0);
    for (const s of [-0.55, 0, 0.55]) blade(k, [p.x, p.y, p.z + 0.008], [0.35, 0, a + s], s ? 0.052 : 0.07, 0.019, { c: [0x3f9a2a, 0x5cb636, 0x7cc83e][i % 3]!, r: 0.45, g: 0.05 });
  }
  yield;
  const curl = (x: number, y: number, s: number) => k.pipe(Array.from({ length: 12 }, (_, i): V3 => { const a = i * 0.75, r = 0.028 * (1 - i / 14); return [x + s * (0.03 + Math.cos(a) * r), y + Math.sin(a) * r, 0.03]; }), 0.0036, { c: 0x7cc83e, r: 0.5 }, 5, 40);
  curl(0.16, 0.27, 1); curl(-0.15, 0.4, -1); curl(-0.15, 0.1, -1);
  for (const [x, y] of [[0.065, 0.13], [-0.085, 0.275]] as const) for (let r = 0; r < 4; r++) for (let i = 0; i <= 3 - r; i++) k.ball(0.0165, [x + (i - (3 - r) / 2) * 0.027, y - r * 0.024, 0.045 + (i & 1) * 0.012], { c: 0x7a2c9a, r: 0.18, g: 0.08 }, 1, 11);
  return k.build();
}

function* wheat() {
  const k = new Kit(), rnd = dice(29), STRAW: Look = { c: 0xe8b83e, r: 0.7, g: 0.05 };
  for (let i = 0; i < 13; i++) {
    const a = (i - 6) * 0.085, z = (rnd() - 0.5) * 0.06, h = 0.3 + rnd() * 0.05 - Math.abs(a) * 0.08, base: V3 = [-a * 0.16, 0.01, z * 0.6], tip: V3 = [Math.sin(a) * h * 1.15, h * Math.cos(a), z];
    k.bar(base, tip, 0.0052, STRAW, 5);
    const dx = Math.sin(a * 1.25), dy = Math.cos(a * 1.25);
    for (let j = 0; j < 6; j++) for (const s of [-1, 1]) { const u = j * 0.0155; pad(k, [tip[0] + dx * u + s * dy * 0.0095, tip[1] + dy * u - s * dx * 0.0095, z + (j & 1) * 0.004], [0, 0, -a * 1.25 - s * 0.45], [0.0085, 0.0145, 0.0085], { c: j & 1 ? 0xf2c64a : 0xdca22e, r: 0.6, g: 0.08 }, 7); }
    for (const s of [-1, 0, 1]) k.bar([tip[0] + dx * 0.08, tip[1] + dy * 0.08, z], [tip[0] + dx * 0.13 + s * dy * 0.016, tip[1] + dy * 0.13 - s * dx * 0.016, z], 0.0016, STRAW, 3);
    if (i % 4 === 0) yield;
  }
  for (const y of [0.13, 0.145]) k.ring(0.034, 0.009, [0, y, 0], { c: 0xd8281e, r: 0.7 }, [Math.PI / 2, 0, 0], 20);
  for (const s of [-1, 1]) pad(k, [s * 0.034, 0.142, 0.042], [0, 0, s * -0.5], [0.032, 0.016, 0.009], { c: 0xd8281e, r: 0.7 });
  return k.build();
}

export const THINGS = {
  ash, axe, bamboo, bandage, bed, boat, book, bowl, box, branch, calendar, car, coin, comb, door, fan, fence, fire, flower, leaf, lock, medicine, mirror, mountain, mud, nail, net,
  paint: paintpot, peanut, radio, rice, root, rope, sack, salt, scarf, smoke, stone, sugarcane, sword, syringe, tea, thermometer, thread, tree, tyre, vine, wheat,
} satisfies Record<string, Maker>;
