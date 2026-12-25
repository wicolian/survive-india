// Props that are alive, or look at you as if they were.
import * as THREE from "three/webgpu";
import { BLACK, clay, eye, eyes, type Maker, merge, pad, paint, ramp, WHITE } from "./clay";
import { dice, Kit, type Look, type V3 } from "./kit";
import { ball, carve, egg, limb, meet, melt, type Slow } from "./sculpt";

const PINK: Look = { c: 0xf2a0a0, r: 0.5 };

interface Beast {
  coat: number; belly: number; fat?: number; leg?: number;
  head: V3; snout: V3; nose: number; muzzle?: number;
  hoof?: number;
  brush?: (mix: THREE.Color, x: number, y: number, z: number, up: number) => void;
  more: (k: Kit, h: V3) => void;
}

/** Four legs, a round body that goes back to the left, and a big head that looks at you. */
function* beast(o: Beast): Slow<THREE.BufferGeometry> {
  const fat = o.fat ?? 1, L = o.leg ?? 0.1, H: V3 = [0.075, L + 0.2, 0.075];
  const f = (x: number, y: number, z: number) => {
    let d = limb(x, y, z, [-0.125, L + 0.062, -0.06], [0.045, L + 0.07, 0.0], 0.082 * fat, 0.078 * fat);
    d = melt(d, limb(x, y, z, [0.045, L + 0.09, 0.01], [H[0], H[1] - 0.02, H[2] - 0.02], 0.062, 0.055), 0.05);
    for (const [lx, lz] of [[-0.165, -0.02], [-0.12, -0.115], [0.03, 0.06], [0.085, -0.03]] as const)
      d = melt(d, meet(limb(x, y, z, [lx, L + 0.03, lz], [lx, 0.01, lz + 0.008], 0.038, 0.03), -y, 0.01), 0.03);
    d = melt(d, egg(x - H[0], y - H[1], z - H[2], ...o.head), 0.02);
    return melt(d, egg(x - H[0], y - H[1] + o.head[1] * 0.34, z - H[2] - o.head[2] * 0.72, ...o.snout), 0.035);
  };
  const k = new Kit();
  yield* clay(k, f, [-0.24, -0.01, -0.2], [0.2, H[1] + 0.12, 0.24], 0.0112, { c: o.coat, r: 0.7 });
  const belly = new THREE.Color(o.belly), hoof = new THREE.Color(o.hoof ?? o.belly), muzzle = new THREE.Color(o.muzzle ?? o.belly);
  const g = paint(k.build(), (mix, x, y, z, up) => {
    o.brush?.(mix, x, y, z, up);
    mix.lerp(belly, ramp(0.2, 0.9, -up) * (y > L * 0.8 && y < L + 0.12 ? 0.8 : 0));
    if (y < 0.035) mix.lerp(hoof, 1);
    mix.lerp(muzzle, ramp(0.45, 0.62, (z - H[2]) / o.head[2]) * ramp(0.35, 0.1, (y - H[1]) / o.head[1]));
  });
  const k2 = new Kit(), front = H[2] + o.head[2] * 0.72 + o.snout[2], low = H[1] - o.head[1] * 0.34;
  pad(k2, [H[0], low + o.snout[1] * 0.45, front - 0.012], [0, 0, 0], [0.018, 0.012, 0.012], { c: o.nose, r: 0.25 });
  o.more(k2, H);
  return merge(g, k2.build());
}

function* cat() {
  return yield* beast({
    coat: 0xf08a2c, belly: 0xfff0dc, head: [0.098, 0.082, 0.082], snout: [0.042, 0.03, 0.026], nose: 0xe86a7c,
    brush(mix, x, y, z) { if (Math.sin((x * 0.9 + z * 0.4) * 62) > 0.45 && y > 0.11) mix.lerp(new THREE.Color(0xb9540f), 0.8); },
    more(k, [x, y, z]) {
      for (const s of [-1, 1]) {
        k.put(new THREE.ConeGeometry(0.036, 0.075, 4), { c: 0xf08a2c, r: 0.7 }, [x + s * 0.06, y + 0.088, z], [0, 0.78, -s * 0.24], [1, 1, 0.6]);
        k.put(new THREE.ConeGeometry(0.022, 0.05, 4), PINK, [x + s * 0.059, y + 0.083, z + 0.012], [0.1, 0.78, -s * 0.24], [1, 1, 0.6]);
        for (let i = -1; i <= 1; i++) k.bar([x + s * 0.03, y - 0.03, z + 0.083], [x + s * 0.125, y - 0.025 + i * 0.022, z + 0.07], 0.0016, WHITE, 4);
      }
      eyes(k, x, y + 0.012, z + 0.066, 0.038, 0.023);
      k.pipe([[-0.19, 0.17, -0.09], [-0.245, 0.22, -0.09], [-0.225, 0.32, -0.07], [-0.165, 0.36, -0.06], [-0.14, 0.32, -0.06]], 0.018, { c: 0xf08a2c, r: 0.7 }, 9, 26);
    },
  });
}

function* tiger() {
  const ink = new THREE.Color(0x1c1210);
  return yield* beast({
    coat: 0xf58a1e, belly: 0xfff4e2, fat: 1.12, head: [0.105, 0.092, 0.085], snout: [0.052, 0.038, 0.03], nose: 0xc8465a,
    brush(mix, x, y, z) {
      const head = y > 0.225 && z > 0.0, a = head ? Math.sin((y * 1.4 - Math.abs(x - 0.075) * 0.9) * 74) : Math.sin((x + z * 0.35 + 0.02 * Math.sin(y * 50)) * 58);
      if (a > 0.5 && !(head && Math.abs(x - 0.075) < 0.045 && y < 0.33)) mix.lerp(ink, 0.94);
    },
    more(k, [x, y, z]) {
      for (const s of [-1, 1]) {
        pad(k, [x + s * 0.082, y + 0.075, z - 0.012], [0, 0, 0], [0.032, 0.032, 0.016], { c: 0x1c1210, r: 0.7 });
        pad(k, [x + s * 0.08, y + 0.073, z], [0, 0, 0], [0.02, 0.02, 0.012], WHITE);
        for (let i = -1; i <= 1; i++) k.bar([x + s * 0.04, y - 0.04, z + 0.088], [x + s * 0.13, y - 0.035 + i * 0.022, z + 0.075], 0.0016, WHITE, 4);
        k.soft([0.013, 0.024, 0.01], [x + s * 0.02, y - 0.069, z + 0.086], WHITE, undefined, 0.004);
        k.bar([x + s * 0.02, y + 0.052, z + 0.07], [x + s * 0.055, y + 0.062, z + 0.06], 0.007, { c: 0x1c1210, r: 0.7 }, 6); // angry brows
      }
      eyes(k, x, y + 0.02, z + 0.072, 0.036, 0.02);
      k.pipe([[-0.2, 0.18, -0.09], [-0.26, 0.17, -0.09], [-0.285, 0.25, -0.08], [-0.25, 0.32, -0.07]], 0.017, { c: 0xf58a1e, r: 0.7 }, 9, 24);
      k.ball(0.022, [-0.248, 0.325, -0.07], { c: 0x1c1210, r: 0.7 }, 1, 10);
    },
  });
}

const horns = (k: Kit, [x, y, z]: V3, wide: number, high: number, c: number) => {
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) {
    const u = i / 5, a = (t: number): V3 => [x + s * (0.035 + wide * Math.sin(t * 1.9)), y + 0.065 + high * t * t, z - 0.01 + 0.02 * t];
    k.bar(a(u * 0.85), a(u * 0.85 + 0.17), 0.0165 * (1 - u * 0.75), { c, r: 0.35 }, 9);
  }
};
const flop = (k: Kit, [x, y, z]: V3, c: number) => {
  for (const s of [-1, 1]) { pad(k, [x + s * 0.108, y + 0.022, z - 0.012], [0.2, 0, s * -0.25], [0.045, 0.02, 0.012], { c, r: 0.7 }); pad(k, [x + s * 0.108, y + 0.02, z - 0.003], [0.2, 0, s * -0.25], [0.032, 0.012, 0.01], PINK); }
};

function* cow() {
  const spots: V3[] = [[-0.1, 0.24, 0.0], [-0.17, 0.17, -0.02], [-0.02, 0.2, 0.08], [0.11, 0.34, 0.12], [-0.05, 0.14, 0.05]], ink = new THREE.Color(0x3a2418);
  return yield* beast({
    coat: 0xfffaf0, belly: 0xffeedd, muzzle: 0xf4aeb0, hoof: 0x3a2a20, fat: 1.18, head: [0.08, 0.084, 0.075], snout: [0.056, 0.04, 0.042], nose: 0xc77a7c,
    brush(mix, x, y, z) { for (const s of spots) if (Math.hypot(x - s[0], y - s[1], z - s[2]) < 0.047 + 0.008 * Math.sin(x * 90 + y * 70)) mix.copy(ink); },
    more(k, h) {
      const [x, y, z] = h;
      horns(k, h, 0.032, 0.05, 0xe8d8b0);
      flop(k, h, 0xfffaf0);
      eyes(k, x, y + 0.022, z + 0.06, 0.036, 0.021);
      for (const s of [-1, 1]) k.ball(0.007, [x + s * 0.018, y - 0.022, z + 0.096], { c: 0x7a3c40, r: 0.5 }, 1, 8);
      k.pipe([[-0.2, 0.2, -0.08], [-0.24, 0.16, -0.07], [-0.235, 0.08, -0.06]], 0.008, { c: 0xfffaf0, r: 0.7 }, 6, 14);
      k.ball(0.02, [-0.235, 0.065, -0.06], { c: 0x3a2418, r: 0.8 }, [0.8, 1.3, 0.8], 10);
      // the bell on a red string
      k.ring(0.062, 0.006, [0.062, 0.235, 0.04], { c: 0xc8261e, r: 0.6 }, [1.15, 0.25, 0], 20);
      k.lathe([[0, 0.03], [0.012, 0.028], [0.016, 0.01], [0.024, 0], [0, 0]], [0.078, 0.155, 0.103], { c: 0xe8b03a, r: 0.25, m: 0.6, g: 0.05 }, 14);
    },
  });
}

function* bull() {
  return yield* beast({
    coat: 0x5a3322, belly: 0x7a4a34, muzzle: 0xd9b49a, hoof: 0x17100c, fat: 1.3, leg: 0.085, head: [0.088, 0.086, 0.078], snout: [0.058, 0.042, 0.042], nose: 0x2a1814,
    brush(mix, x, y) { if (y > 0.2 && x < 0.03) mix.multiplyScalar(0.72); },
    more(k, h) {
      const [x, y, z] = h;
      k.ball(0.06, [0.0, 0.245, -0.02], { c: 0x44261a, r: 0.7 }, [1.1, 1, 1], 14); // the hump
      horns(k, h, 0.088, 0.085, 0xf2e6c4);
      flop(k, h, 0x5a3322);
      eyes(k, x, y + 0.02, z + 0.066, 0.036, 0.018);
      for (const s of [-1, 1]) {
        k.bar([x + s * 0.014, y + 0.036, z + 0.082], [x + s * 0.056, y + 0.054, z + 0.068], 0.009, { c: 0x2a1610, r: 0.8 }, 6);
        k.ball(0.009, [x + s * 0.02, y - 0.024, z + 0.097], { c: 0x2a1814, r: 0.5 }, 1, 8);
        k.ball(0.024, [x + s * 0.05, y - 0.065, z + 0.135], { c: 0xffffff, r: 0.9, g: 0.3 }, [1.3, 0.9, 1], 10); // steam from the nose
      }
      k.ring(0.018, 0.004, [x, y - 0.052, z + 0.1], { c: 0xffd15a, r: 0.2, m: 0.7 }, [0.3, 0, 0], 16);
    },
  });
}

function* horse() {
  const mane: Look = { c: 0x2a1610, r: 0.75 };
  return yield* beast({
    coat: 0xa8602c, belly: 0xb8733c, muzzle: 0xf2dfc6, hoof: 0x2a1a12, leg: 0.135, fat: 0.95, head: [0.058, 0.082, 0.062], snout: [0.044, 0.046, 0.062], nose: 0x5a3020,
    brush(mix, x, y, z) { if (z > 0.11 && Math.abs(x - 0.075) < 0.014 && y > 0.3) mix.set(0xfff6e6); },
    more(k, [x, y, z]) {
      for (let i = 0; i < 7; i++) { const u = i / 6; k.ball(0.03 - u * 0.004, [x - 0.045 * u - 0.006, y + 0.085 - u * 0.12, z - 0.02 - u * 0.055], mane, [0.8, 1, 1], 10); }
      k.ball(0.022, [x, y + 0.082, z + 0.022], mane, [0.8, 1.3, 0.8], 10);
      for (const s of [-1, 1]) {
        k.put(new THREE.ConeGeometry(0.016, 0.055, 8), { c: 0xa8602c, r: 0.7 }, [x + s * 0.036, y + 0.098, z - 0.008], [0, 0, -s * 0.18]);
        k.ball(0.006, [x + s * 0.017, y - 0.028, z + 0.103], BLACK, 1, 8);
      }
      eyes(k, x, y + 0.026, z + 0.045, 0.036, 0.019);
      k.pipe([[-0.2, 0.22, -0.08], [-0.255, 0.21, -0.08], [-0.265, 0.12, -0.07], [-0.24, 0.05, -0.06]], 0.021, mane, 8, 22);
      k.ring(0.05, 0.005, [x, y - 0.028, z + 0.05], { c: 0xc8261e, r: 0.5 }, [0, 0, 0], 20);
    },
  });
}

function* bird(): Slow<THREE.BufferGeometry> {
  // a parakeet of the city trees: round, green, red beak, and it waves
  const LEAF: Look = { c: 0x58c02c, r: 0.42, g: 0.05 }, WING: Look = { c: 0x2f9a34, r: 0.42 }, BEAK: Look = { c: 0xf0382c, r: 0.25, g: 0.08 };
  const k = new Kit();
  yield* clay(k, (x, y, z) => {
    let d = egg(x, y - 0.165, z, 0.092, 0.11, 0.085);
    d = melt(d, egg(x - 0.012, y - 0.315, z - 0.02, 0.082, 0.078, 0.076), 0.045);
    return melt(d, limb(x, y, z, [-0.03, 0.1, -0.05], [-0.15, 0.03, -0.12], 0.04, 0.02), 0.05);
  }, [-0.19, 0.0, -0.16], [0.12, 0.41, 0.12], 0.0112, LEAF);
  const g = paint(k.build(), (mix, x, y, z) => {
    mix.lerp(new THREE.Color(0xd9ef6a), ramp(0.0, 0.07, z) * ramp(0.26, 0.2, y) * 0.85); // a lighter front
    mix.lerp(new THREE.Color(0xf0708c), ramp(0.012, 0.004, Math.abs(y - 0.247)));
    mix.lerp(new THREE.Color(0x16181c), ramp(0.01, 0.003, Math.abs(y - 0.262)));
  });
  const k2 = new Kit();
  yield* clay(k2, (x, y, z) => melt(egg(x - 0.014, y - 0.315, z - 0.1, 0.03, 0.03, 0.032), limb(x, y, z, [0.014, 0.312, 0.122], [0.014, 0.274, 0.128], 0.02, 0.006), 0.014), [-0.03, 0.255, 0.055], [0.06, 0.355, 0.155], 0.0075, BEAK);
  eyes(k2, 0.012, 0.343, 0.082, 0.041, 0.024);
  for (let i = 0; i < 3; i++) pad(k2, [0.112 + i * 0.017, 0.262 - i * 0.034, -0.01], [0, 0, -0.62 - i * 0.24], [0.022, 0.085 - i * 0.013, 0.018], WING); // the wing that waves
  pad(k2, [-0.088, 0.165, 0.012], [0.1, 0, -0.16], [0.02, 0.082, 0.056], WING);
  for (const [i, c] of [0x2f9a34, 0x1f86c8, 0x58c02c].entries()) k2.bar([-0.1, 0.055 - i * 0.004, -0.085 + i * 0.012], [-0.215 - i * 0.018, 0.012 + i * 0.006, -0.16 + i * 0.022], 0.0125, { c, r: 0.45 }, 8);
  for (let i = -1; i <= 1; i++) k2.bar([0.01, 0.385, 0.01], [0.01 + i * 0.022, 0.425 - Math.abs(i) * 0.008, -0.004], 0.0065, LEAF, 6);
  for (const s of [-1, 1]) for (let i = -1; i <= 1; i++) k2.bar([s * 0.036, 0.055, 0.03], [s * 0.038 + i * 0.022, 0.008, 0.082], 0.0085, { c: 0xe88a48, r: 0.6 }, 6);
  return merge(g, k2.build());
}

function* crow() {
  const INK: Look = { c: 0x1a1b26, r: 0.35 };
  const k = new Kit();
  yield* clay(k, (x, y, z) => {
    let d = limb(x, y, z, [-0.05, 0.15, -0.03], [0.03, 0.2, 0.02], 0.072, 0.066);
    d = melt(d, egg(x - 0.06, y - 0.3, z - 0.045, 0.066, 0.064, 0.066), 0.05);
    return melt(d, limb(x, y, z, [-0.08, 0.14, -0.05], [-0.2, 0.08, -0.12], 0.045, 0.02), 0.04);
  }, [-0.24, 0.03, -0.16], [0.15, 0.39, 0.13], 0.0108, INK);
  const g = paint(k.build(), (mix, x, y) => mix.lerp(new THREE.Color(0x6a6d78), ramp(0.05, 0.0, Math.abs(y - 0.235)) * (x > -0.02 ? 0.8 : 0))); // the grey collar of an Indian crow
  const k2 = new Kit();
  k2.put(new THREE.ConeGeometry(0.026, 0.1, 10), { c: 0x2a2a30, r: 0.3 }, [0.066, 0.302, 0.145], [1.62, 0, 0], [0.8, 1, 1.05]);
  k2.put(new THREE.ConeGeometry(0.018, 0.07, 10), { c: 0x38383e, r: 0.3 }, [0.066, 0.276, 0.128], [1.95, 0, 0], [0.8, 1, 0.7]); // mouth open: caw
  eyes(k2, 0.06, 0.318, 0.092, 0.033, 0.018);
  pad(k2, [0.105, 0.185, -0.01], [0.3, 0.1, 0.35], [0.018, 0.085, 0.052], INK);
  pad(k2, [-0.05, 0.185, 0.055], [0.2, -0.5, 0.9], [0.022, 0.095, 0.045], INK);
  for (const s of [-1, 1]) {
    const x = 0.0 + s * 0.035;
    k2.bar([x, 0.11, 0.0], [x + 0.004, 0.012, 0.012], 0.0065, { c: 0x4a4038, r: 0.6 }, 6);
    for (let i = -1; i <= 1; i++) k2.bar([x + 0.004, 0.008, 0.012], [x + 0.004 + i * 0.024, 0.006, 0.05], 0.005, { c: 0x4a4038, r: 0.6 }, 5);
  }
  return merge(g, k2.build());
}

function* peacock() {
  const BLUE: Look = { c: 0x1450c8, r: 0.28 };
  const k = new Kit();
  // the fan first
  for (let ring = 0; ring < 3; ring++) {
    const n = 9 + ring * 2, r = 0.15 + ring * 0.055;
    for (let i = 0; i < n; i++) {
      const a = (i / (n - 1) - 0.5) * 2.75, x = Math.sin(a) * r, y = 0.13 + Math.cos(a) * r, z = -0.07 - ring * 0.012, t = -a;
      pad(k, [x * 0.82, 0.13 + (y - 0.13) * 0.82, z - 0.004], [0, 0, t], [0.024, 0.062, 0.006], { c: ring & 1 ? 0x1f8a3c : 0x35a83e, r: 0.4 }, 10);
      pad(k, [x, y, z + 0.003], [0, 0, t], [0.02, 0.024, 0.007], { c: 0xe0a62a, r: 0.35, g: 0.06 }, 10);
      pad(k, [x, y, z + 0.008], [0, 0, t], [0.0135, 0.0165, 0.006], { c: 0x18b8c8, r: 0.3, g: 0.12 }, 9);
      pad(k, [x, y - 0.002, z + 0.013], [0, 0, t], [0.0075, 0.009, 0.004], { c: 0x141a7a, r: 0.3 }, 8);
    }
    yield;
  }
  yield* clay(k, (x, y, z) => {
    let d = egg(x, y - 0.12, z + 0.005, 0.066, 0.072, 0.075);
    d = melt(d, limb(x, y, z, [0, 0.15, 0.025], [0, 0.26, 0.05], 0.044, 0.026), 0.04);
    return melt(d, egg(x, y - 0.285, z - 0.058, 0.037, 0.035, 0.038), 0.02);
  }, [-0.09, 0.03, -0.1], [0.09, 0.335, 0.12], 0.0098, BLUE);
  k.put(new THREE.ConeGeometry(0.012, 0.042, 8), { c: 0xe8d6a0, r: 0.4 }, [0, 0.28, 0.108], [1.65, 0, 0]);
  eyes(k, 0, 0.294, 0.083, 0.02, 0.0125);
  for (let i = -2; i <= 2; i++) { const a = i * 0.24; k.bar([0, 0.315, 0.055], [Math.sin(a) * 0.05, 0.315 + Math.cos(a) * 0.05, 0.05], 0.002, { c: 0x1450c8 }, 4); k.ball(0.0085, [Math.sin(a) * 0.054, 0.315 + Math.cos(a) * 0.054, 0.05], { c: 0x18b8c8, r: 0.3, g: 0.2 }, 1, 8); }
  for (const s of [-1, 1]) { k.bar([s * 0.028, 0.06, 0.01], [s * 0.03, 0.01, 0.015], 0.0055, { c: 0xb88a50, r: 0.6 }, 6); pad(k, [s * 0.03, 0.007, 0.03], [0, 0, 0], [0.018, 0.006, 0.026], { c: 0xb88a50, r: 0.6 }); }
  return k.build();
}

function* fish() {
  const k = new Kit(), top = new THREE.Color(0x5a7486), rose = new THREE.Color(0xf08a6a);
  yield* clay(k, (x, y, z) => {
    let d = egg(x - 0.02, y - 0.2, z, 0.165, 0.092, 0.052);
    d = melt(d, limb(x, y, z, [-0.12, 0.2, 0], [-0.19, 0.2, 0], 0.03, 0.022), 0.05);
    for (const s of [-1, 1]) d = melt(d, limb(x, y, z, [-0.19, 0.2, 0], [-0.265, 0.2 + s * 0.085, 0], 0.02, 0.013), 0.025);
    return melt(d, limb(x, y, z, [0.03, 0.28, 0], [-0.05, 0.315, 0], 0.014, 0.008), 0.03);
  }, [-0.3, 0.06, -0.07], [0.21, 0.35, 0.07], 0.0108, { c: 0xdfe8ee, r: 0.22, m: 0.25 });
  const g = paint(k.build(), (mix, x, y) => {
    mix.lerp(top, ramp(0.2, 0.27, y) * 0.85);
    if (x < 0.07 && x > -0.13 && Math.hypot(((x * 46) % 1 + 1) % 1 - 0.5, (((y * 46 + Math.floor(x * 46) * 0.5) % 1) + 1) % 1 - 0.5) > 0.44) mix.multiplyScalar(0.72);
    if (x < -0.18 || y > 0.292) mix.lerp(rose, 0.85);
  });
  const k2 = new Kit();
  for (const s of [-1, 1]) { eye(k2, [0.12, 0.222, s * 0.037], 0.021, [0.2, 0.1, s * 0.97]); pad(k2, [0.0, 0.165, s * 0.055], [s * 0.5, 0, 0.5], [0.045, 0.022, 0.008], { c: 0xf08a6a, r: 0.4 }); }
  k2.ring(0.017, 0.007, [0.184, 0.19, 0], { c: 0xf0a090, r: 0.4 }, [0, Math.PI / 2, 0], 14);
  // a splash carries it
  for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.28; pad(k2, [Math.cos(a) * 0.07 - 0.02, 0.03 + (i % 3) * 0.012, Math.sin(a) * 0.05], [Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5], [0.016, 0.045, 0.016], { c: 0x7cc8ec, r: 0.08, g: 0.15 }); }
  pad(k2, [-0.02, 0.014, 0], [0, 0, 0], [0.13, 0.016, 0.095], { c: 0x49a8dc, r: 0.06, g: 0.1 }, 18);
  k2.bar([-0.02, 0.02, 0], [-0.0, 0.12, 0], 0.026, { c: 0x8ad0f0, r: 0.08, g: 0.15 }, 10);
  return merge(g, k2.build());
}

function* snake() {
  const k = new Kit(), body: V3[] = [];
  for (let i = 0; i <= 40; i++) { const u = i / 40, a = u * 13.2, r = 0.135 - u * 0.055; body.push([Math.cos(a) * r, 0.034 + u * 0.085, Math.sin(a) * r * 0.9]); }
  const up: V3[] = [body[40]!, [0.02, 0.165, -0.02], [0.0, 0.23, -0.03], [0, 0.29, 0.0], [0, 0.34, 0.045]];
  yield* clay(k, (x, y, z) => {
    let d = 1;
    for (let i = 0; i < 40; i++) d = Math.min(d, limb(x, y, z, body[i]!, body[i + 1]!, 0.034 * Math.min(1, 0.3 + i * 0.06), 0.034 * Math.min(1, 0.36 + i * 0.06)));
    for (let i = 0; i < 4; i++) d = melt(d, limb(x, y, z, up[i]!, up[i + 1]!, 0.032, 0.03), 0.02);
    d = melt(d, egg(x, y - 0.285, z + 0.004, 0.088, 0.078, 0.022), 0.03); // the hood
    return melt(d, egg(x, y - 0.352, z - 0.058, 0.043, 0.032, 0.052), 0.02);
  }, [-0.19, -0.01, -0.17], [0.19, 0.4, 0.17], 0.0112, { c: 0x5d7a2c, r: 0.35 });
  const g = paint(k.build(), (mix, x, y, z) => {
    if (y < 0.13 && Math.sin(Math.atan2(z, x) * 9 + y * 60) > 0.35) mix.set(0x33491a);
    if (y > 0.19 && z > 0.0 && Math.abs(x) < 0.03 && y < 0.33) mix.lerp(new THREE.Color(Math.sin(y * 230) > 0 ? 0xf2e2a0 : 0xd8b860), 0.9);
  });
  const k2 = new Kit();
  eyes(k2, 0, 0.368, 0.082, 0.024, 0.015);
  k2.bar([0, 0.34, 0.105], [0, 0.334, 0.14], 0.004, { c: 0xe0283a, r: 0.4 }, 5);
  for (const s of [-1, 1]) { k2.bar([0, 0.334, 0.14], [s * 0.014, 0.33, 0.162], 0.003, { c: 0xe0283a, r: 0.4 }, 5); k2.ring(0.016, 0.005, [s * 0.042, 0.29, -0.032], { c: 0xf2e2a0, r: 0.5 }, undefined, 14); }
  return merge(g, k2.build());
}

function* beetle() {
  const k = new Kit(), SHELL: Look = { c: 0x7a1f8a, r: 0.12, m: 0.35, g: 0.05 };
  yield* clay(k, (x, y, z) => {
    let d = egg(x, y - 0.13, z + 0.04, 0.135, 0.105, 0.15);
    d = meet(d, 0.075 - y, 0.02);
    return carve(d, Math.hypot(x, y - 0.235) - 0.007 + Math.max(0, z - 0.1), 0.012); // the line between the wings
  }, [-0.16, 0.05, -0.21], [0.16, 0.25, 0.13], 0.0105, SHELL);
  const g = paint(k.build(), (mix, x, y, z) => { for (const [a, b] of [[0.07, 0.03], [0.075, -0.07], [0.05, -0.14]] as const) if (Math.hypot(Math.abs(x) - a, z - b) < 0.024 && y > 0.1) mix.set(0xffc23a); });
  const k2 = new Kit(), INK: Look = { c: 0x241226, r: 0.3 };
  k2.ball(0.066, [0, 0.12, 0.115], INK, [1.2, 0.95, 0.9], 18);
  eyes(k2, 0, 0.142, 0.158, 0.04, 0.03);
  k2.pipe([[-0.018, 0.098, 0.172], [0, 0.09, 0.178], [0.018, 0.098, 0.172]], 0.004, PINK, 5, 8);
  for (const s of [-1, 1]) {
    k2.pipe([[s * 0.03, 0.18, 0.13], [s * 0.05, 0.25, 0.15], [s * 0.09, 0.275, 0.17]], 0.006, INK, 6, 14);
    k2.ball(0.015, [s * 0.092, 0.276, 0.171], INK, 1, 10);
    for (const z of [-0.12, -0.02, 0.08]) { k2.bar([s * 0.09, 0.08, z], [s * 0.165, 0.09, z * 1.25], 0.011, INK, 7); k2.bar([s * 0.165, 0.09, z * 1.25], [s * 0.195, 0.008, z * 1.45], 0.009, INK, 7); }
  }
  return merge(g, k2.build());
}

function* ghost() {
  const k = new Kit();
  yield* clay(k, (x, y, z) => {
    const a = Math.atan2(z, x), hem = 0.014 * Math.sin(a * 6);
    let d = limb(x, y, z, [0, 0.29, 0], [0, 0.03, 0], 0.112, 0.142 + hem);
    for (const s of [-1, 1]) d = melt(d, limb(x, y, z, [s * 0.09, 0.22, 0.03], [s * 0.185, 0.285, 0.07], 0.04, 0.03), 0.04);
    d = meet(d, 0.035 + 0.02 * Math.sin(a * 6 + 1) - y, 0.012);
    return carve(d, egg(x, y - 0.0, z, 0.12, 0.08, 0.12), 0.02);
  }, [-0.24, -0.02, -0.18], [0.24, 0.42, 0.18], 0.0118, { c: 0xf4f6ff, r: 0.55, g: 0.24 });
  for (const s of [-1, 1]) { pad(k, [s * 0.042, 0.31, 0.099], [0, 0, 0], [0.02, 0.028, 0.012], BLACK); k.ball(0.007, [s * 0.042 + 0.006, 0.32, 0.111], { c: 0xffffff, g: 1.5 }, 1, 8); pad(k, [s * 0.075, 0.272, 0.086], [0, s * 0.6, 0], [0.017, 0.01, 0.006], { c: 0xffa8b8, r: 0.6 }); }
  pad(k, [0, 0.252, 0.113], [0, 0, 0], [0.026, 0.033, 0.01], { c: 0x2a1030, r: 0.4 });
  pad(k, [0, 0.234, 0.121], [0.3, 0, 0], [0.015, 0.012, 0.006], { c: 0xf0607a, r: 0.4 });
  return k.build();
}

function* ear() {
  const k = new Kit(), S: Look = { c: 0xb8784c, r: 0.5 };
  yield* clay(k, (x, y, z) => {
    const w = 0.115 - 0.045 * ramp(0.24, 0.06, y);
    let d = egg(x, y - 0.21, z, w, 0.185, 0.05);
    d = melt(d, egg(x - 0.0, y - 0.06, z - 0.005, 0.055, 0.052, 0.042), 0.03); // lobe
    d = carve(d, egg(x + 0.012, y - 0.225, z - 0.052, w * 0.72, 0.125, 0.045), 0.02);
    const a = Math.atan2(y - 0.2, x + 0.01), r = Math.hypot(x + 0.01, y - 0.2);
    d = melt(d, Math.hypot(r - 0.056, z - 0.018) - 0.013 + (a > 1.9 || a < -2.2 ? 0.03 : 0), 0.016);
    return carve(d, egg(x + 0.03, y - 0.175, z - 0.03, 0.026, 0.03, 0.045), 0.012);
  }, [-0.14, -0.005, -0.065], [0.14, 0.41, 0.07], 0.0098, S);
  const g = paint(k.build(), (mix, x, y, z) => { if (z < 0.022 && z > -0.02 && Math.hypot((x + 0.012) / 0.08, (y - 0.225) / 0.125) < 1) mix.lerp(new THREE.Color(0x8a4c34), 0.55); });
  const k2 = new Kit();
  // a gold ring, and somebody shouts into it
  k2.ring(0.03, 0.007, [0, 0.02, 0.04], { c: 0xffc83a, r: 0.18, m: 0.7, g: 0.1 }, undefined, 20);
  for (let i = 0; i < 3; i++) {
    const r = 0.05 + i * 0.04, pts: V3[] = [-0.6, -0.2, 0.2, 0.6].map((a): V3 => [-0.13 - Math.cos(a) * r, 0.21 + Math.sin(a) * r, 0.04]);
    k2.pipe(pts, 0.0085, { c: 0x2aa8e8, r: 0.3, g: 0.35 }, 7, 14);
  }
  return merge(g, k2.build());
}

function* crowd() {
  const k = new Kit(), rnd = dice(41), shirts = [0xe0402c, 0x2a7be0, 0xf2b21e, 0x2f9a4a, 0x8a3cb0, 0xf0f0ea, 0xe86aa0], skins = [0x8a5432, 0x6e4026, 0xa86c42];
  const rows: V3[] = [[-0.1, 0, 0.085], [0.0, 0, 0.11], [0.1, 0, 0.08], [-0.15, 0, -0.01], [-0.05, 0, 0.01], [0.055, 0, 0.0], [0.155, 0, -0.015], [-0.09, 0, -0.09], [0.01, 0, -0.1], [0.105, 0, -0.095]];
  rows.forEach(([x, , z], i) => {
    const h = 0.17 + rnd() * 0.05 + (z < -0.05 ? 0.07 : z < 0.05 ? 0.035 : 0), skin: Look = { c: skins[i % 3]!, r: 0.6 }, shirt: Look = { c: shirts[i % 7]!, r: 0.7 };
    k.lathe([[0, 0], [0.034, 0], [0.036, h * 0.3], [0.045, h * 0.55], [0.036, h * 0.82], [0.014, h * 0.9], [0, h * 0.9]], [x, 0, z], shirt, 14);
    k.ball(0.036, [x, h + 0.018, z], skin, 1, 14);
    k.ball(0.0375, [x, h + 0.029, z - 0.006], { c: 0x120c0a, r: 0.4 }, [1, 0.86, 1], 14);
    for (const s of [-1, 1]) k.ball(0.0058, [x + s * 0.013, h + 0.018, z + 0.034], BLACK, 1, 6);
    if (i === 1 || i === 4 || i === 8) for (const s of [-1, 1]) k.bar([x + s * 0.038, h * 0.75, z], [x + s * 0.062, h + 0.07, z + 0.01], 0.0105, skin, 7); // hands up
  });
  yield;
  return k.build();
}

function* smile() {
  const k = new Kit();
  yield* clay(k, (x, y, z) => {
    let d = ball(x, y - 0.2, z, 0.17);
    const mouth = meet(egg(x, y - 0.185, z - 0.15, 0.1, 0.092, 0.07), y - 0.185, 0.012);
    return carve(d, mouth, 0.012);
  }, [-0.19, 0.01, -0.19], [0.19, 0.39, 0.19], 0.0115, { c: 0xffc928, r: 0.28, g: 0.06 });
  const g = paint(k.build(), (mix, x, y, z) => { if (y < 0.187 && z > 0.05 && Math.hypot(x, y - 0.2, z) < 0.158) mix.set(0x6a1420); });
  const k2 = new Kit();
  k2.soft([0.15, 0.026, 0.03], [0, 0.172, 0.135], WHITE, undefined, 0.01);
  pad(k2, [0, 0.112, 0.11], [-0.4, 0, 0], [0.05, 0.022, 0.03], { c: 0xf0586a, r: 0.35 });
  for (const s of [-1, 1]) {
    pad(k2, [s * 0.056, 0.255, 0.143], [-0.35, s * 0.35, 0], [0.019, 0.032, 0.014], BLACK);
    k2.ball(0.007, [s * 0.056 + 0.006, 0.27, 0.156], { c: 0xffffff, g: 1.5 }, 1, 8);
    pad(k2, [s * 0.115, 0.2, 0.118], [0, s * 0.75, 0], [0.026, 0.018, 0.01], { c: 0xff8a5a, r: 0.5 });
  }
  return merge(g, k2.build());
}

export const BEASTS = { cat, tiger, cow, bull, horse, bird, crow, peacock, fish, snake, beetle, ghost, ear, crowd, smile } satisfies Record<string, Maker>;
