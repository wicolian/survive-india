// The two market carts of Bengaluru: a fruit cart and a flower cart. They point to +Z, like every ride.
// The seller stands on the road side of the cart. When the player loses the deal, the seller pushes the cart away.
import * as THREE from "three/webgpu";
import type { Meter, Ride } from "./auto";
import type { City } from "./cities";
import { blade } from "./clay";
import { Kit, dice, type Look, type V3 } from "./kit";
import type { Materials } from "./materials";
import { board, letter, type Sign, type Signs } from "./signs";

export type Goods = "fruit" | "flowers";

const MX = 0.36, MZ = -0.1, W = 0.8, L = 1.66, TOP = 0.76; // the table: middle, size, height
const R = 0.27;
const WHEELS: V3[] = [[MX + 0.43, R, MZ + 0.56], [MX - 0.43, R, MZ + 0.56], [MX + 0.43, R, MZ - 0.56], [MX - 0.43, R, MZ - 0.56]];
const WOOD: Look = { c: 0x8a5a30, r: 0.8 }, DARK: Look = { c: 0x4f2f18, r: 0.85 }, STEEL: Look = { c: 0xb9bdc4, r: 0.3, m: 0.8 }, IRON: Look = { c: 0x23211f, r: 0.6, m: 0.3 };
const BRASS: Look = { c: 0xe0b04a, r: 0.25, m: 0.9 };

/** A bicycle wheel. The angle turns around X. */
function wheel(): THREE.BufferGeometry {
  const k = new Kit(), side: V3 = [0, Math.PI / 2, 0];
  k.put(new THREE.TorusGeometry(R - 0.021, 0.021, 8, 34), { c: 0x15130f, r: 0.9 }, [0, 0, 0], side);
  k.put(new THREE.TorusGeometry(R - 0.045, 0.01, 6, 34), STEEL, [0, 0, 0], side);
  k.cyl(0.028, 0.028, 0.1, [0, 0, 0], STEEL, [0, 0, Math.PI / 2], 10);
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2, s = i % 2 ? 0.032 : -0.032;
    k.bar([s, Math.cos(a + 0.2) * 0.026, Math.sin(a + 0.2) * 0.026], [0, Math.cos(a) * (R - 0.05), Math.sin(a) * (R - 0.05)], 0.0032, STEEL, 4);
  }
  return k.build();
}

function frame(k: Kit, paint: Look, trim: Look): void {
  const at = (x: number, y: number, z: number): V3 => [MX + x, y, MZ + z];
  for (const z of [-0.56, 0.56]) k.bar(at(-0.42, R, z), at(0.42, R, z), 0.016, IRON, 8);
  for (const x of [-0.3, 0.3]) {
    k.soft([0.05, 0.05, L - 0.1], at(x, 0.5, 0), DARK, undefined, 0.01);
    for (const z of [-0.56, 0.56]) k.bar(at(x, R, z), at(x, 0.7, z * 0.96), 0.02, IRON, 7);
  }
  // planks, then the painted side boards with a round top rail
  for (let i = 0; i < 6; i++) k.soft([W / 6 - 0.008, 0.032, L], at(-W / 2 + (i + 0.5) * (W / 6), TOP - 0.02, 0), i % 2 ? WOOD : { ...WOOD, c: 0x7a4c28 }, undefined, 0.008);
  for (const s of [-1, 1]) {
    k.soft([0.03, 0.2, L + 0.03], at(s * (W / 2), TOP - 0.075, 0), paint, undefined, 0.01);
    k.soft([0.046, 0.026, L + 0.06], at(s * (W / 2), TOP + 0.03, 0), trim, undefined, 0.012);
    k.soft([W + 0.02, 0.2, 0.03], at(0, TOP - 0.075, s * (L / 2)), paint, undefined, 0.01);
    k.soft([W + 0.05, 0.026, 0.046], at(0, TOP + 0.03, s * (L / 2)), trim, undefined, 0.012);
  }
  // the bar that is pushed
  for (const x of [-0.26, 0.26]) k.pipe([at(x, 0.66, -0.76), at(x, 0.76, -1.0), at(x, 0.94, -1.14)], 0.015, STEEL, 7);
  k.bar(at(-0.31, 0.94, -1.14), at(0.31, 0.94, -1.14), 0.02, { c: 0x1b1715, r: 0.6 }, 9);
  k.ball(0.034, at(0.24, 0.985, -1.13), BRASS, [1, 0.7, 1], 12); // a bell
  // the steel plate of the scale
  k.soft([0.27, 0.03, 0.21], [0.6, TOP + 0.045, 0.52], STEEL, [0, 0.72, 0], 0.012);
}

/** Cloth panels from the middle to the rim, with a wavy edge. Seen from both sides. */
function umbrella(k: Kit, mid: V3, r: number, high: number, tilt: V3, looks: Look[]): void {
  const sides = 8, across = 5, rows = 7;
  for (let i = 0; i < sides; i++) for (const face of [1, -1]) {
    const pos: number[] = [], index: number[] = [];
    for (let j = 0; j <= rows + 1; j++) for (let a = 0; a <= across; a++) {
      const u = a / across, t = Math.min(1, j / rows), ang = ((i + u) / sides) * Math.PI * 2;
      const sag = 1 - 0.075 * Math.sin(Math.PI * u) * t; // the cloth pulls in between two ribs
      const rr = r * t * sag, y = high * (1 - t ** 1.7) - (j > rows ? 0.085 + 0.03 * Math.abs(Math.sin(u * Math.PI * 2)) : 0) - face * -0.004;
      pos.push(Math.cos(ang) * rr, y, Math.sin(ang) * rr);
    }
    for (let j = 0; j <= rows; j++) for (let a = 0; a < across; a++) {
      const p = j * (across + 1) + a, q = p + across + 1;
      if (face > 0) index.push(p, p + 1, q, p + 1, q + 1, q); else index.push(p, q, p + 1, p + 1, q, q + 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(index);
    g.computeVertexNormals();
    const look = looks[i % looks.length]!;
    k.put(g, face > 0 ? look : { ...look, g: 0.2 }, mid, tilt); // the lamp shines through the cloth
  }
  k.ball(0.03, [mid[0], mid[1] + high + 0.02, mid[2]], BRASS, [1, 1.5, 1], 10);
}

function bulb(k: Kit, p: V3, from: V3): void {
  k.bar(from, [p[0], p[1] + 0.07, p[2]], 0.004, IRON, 4);
  k.cyl(0.017, 0.02, 0.05, [p[0], p[1] + 0.05, p[2]], { c: 0x2a2622, r: 0.6 }, undefined, 10);
  k.ball(0.036, p, { c: 0xffe2b0, r: 0.3, g: 5 }, [1, 1.15, 1], 14);
}

const BENT = 0.095;
function bananaShape(): THREE.BufferGeometry {
  const seg = 7, ring = 6, pos: number[] = [], index: number[] = [];
  for (let j = 0; j <= seg; j++) {
    const u = j / seg, a = (u - 0.5) * 1.5, rr = 0.0235 * Math.min(1, 0.3 + 3.2 * u, 0.22 + 4.2 * (1 - u));
    const cy = Math.sin(a) * BENT * 1.25, cz = (1 - Math.cos(a)) * BENT * 1.25;
    for (let i = 0; i < ring; i++) {
      const b = (i / ring) * Math.PI * 2;
      pos.push(Math.cos(b) * rr, cy - Math.sin(b) * rr * Math.sin(a), cz + Math.sin(b) * rr * Math.cos(a));
    }
  }
  for (let j = 0; j < seg; j++) for (let i = 0; i < ring; i++) {
    const p = j * ring + i, q = j * ring + ((i + 1) % ring);
    index.push(p, p + ring, q, q, p + ring, q + ring);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g.translate(0, -BENT * 0.85, 0); // it hangs from its stalk
}

const YELLOWS = [0xffcf1f, 0xffc414, 0xf7b90c, 0xffd844];
/** One hand of bananas. `lie` turns it on its back. */
function bananas(k: Kit, one: THREE.BufferGeometry, at: V3, turn: number, lie: number, size: number, rnd: () => number, n = 7, green = false): void {
  const m = new THREE.Matrix4(), base = new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(lie, turn, 0, "YXZ")), new THREE.Vector3(size, size, size));
  for (let i = 0; i < n; i++) {
    const u = i / (n - 1) - 0.5, row = i % 2;
    m.compose(new THREE.Vector3(u * 0.085, 0, row * 0.022), new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.32 - row * 0.2, 0, u * 0.75)), new THREE.Vector3(1, 1 + rnd() * 0.12, 1)).premultiply(base);
    k.put(one.clone().applyMatrix4(m), { c: green ? 0x9dbb2c : YELLOWS[Math.floor(rnd() * 4)]!, r: 0.5, g: 0.05 });
  }
  const top = new THREE.Vector3(0, 0.004, 0.01).applyMatrix4(base);
  k.ball(0.024 * size, top.toArray() as V3, { c: 0x7d6a22, r: 0.8 }, [1.7, 0.8, 1], 8);
}

/** Round fruit in a pyramid. */
function heap(k: Kit, at: V3, nx: number, nz: number, r: number, colours: number[], rnd: () => number, extra?: (p: V3) => void): void {
  for (let level = 0; nx - level > 0 && nz - level > 0; level++)
    for (let i = 0; i < nx - level; i++) for (let j = 0; j < nz - level; j++) {
      const p: V3 = [at[0] + (i - (nx - level - 1) / 2) * r * 2.02, at[1] + r + level * r * 1.45, at[2] + (j - (nz - level - 1) / 2) * r * 2.02];
      const edge = level === 0 && i > 0 && j > 0 && i < nx - 1 && j < nz - 1;
      if (edge) continue; // nobody sees the fruit inside the heap
      k.ball(r * (0.97 + rnd() * 0.06), p, { c: colours[Math.floor(rnd() * colours.length)]!, r: 0.42 }, [1, 0.94, 1], 11);
      extra?.(p);
    }
}

function basket(k: Kit, at: V3, r: number, h: number): void {
  k.lathe([[r * 0.82, 0], [r, h], [r * 1.05, h + 0.008], [r * 0.95, h], [r * 0.78, 0.01], [0, 0.01]], at, { c: 0xb98242, r: 0.85 }, 22);
  for (let i = 0; i < 3; i++) k.ring(r * (0.86 + i * 0.075), 0.007, [at[0], at[1] + h * (0.2 + i * 0.32), at[2]], { c: i % 2 ? 0x8a5a28 : 0xd09a56, r: 0.85 }, [Math.PI / 2, 0, 0], 22);
}

function fruitCart(roof: Kit): THREE.BufferGeometry {
  const k = new Kit(), rnd = dice(41), one = bananaShape();
  frame(k, { c: 0x157a5a, r: 0.5 }, { c: 0xf2b21a, r: 0.5 });
  const Y = TOP + 0.004;
  // straw, then the bananas: the thing on sale takes the middle
  for (let i = 0; i < 70; i++) { const a = rnd() * 6.3; k.bar([0.36 + (rnd() - 0.5) * 0.62, Y + 0.006 + rnd() * 0.012, -0.12 + (rnd() - 0.5) * 0.72], [0.36 + (rnd() - 0.5) * 0.62 + Math.cos(a) * 0.02, Y + 0.012, -0.12 + (rnd() - 0.5) * 0.72 + Math.sin(a) * 0.02], 0.0024, { c: 0xd8b566, r: 0.9 }, 3); }
  for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) bananas(k, one, [0.5 - j * 0.24, Y + 0.13 + j * 0.03 + rnd() * 0.01, -0.43 + i * 0.2], 0.95 + (rnd() - 0.5) * 0.4, -0.75, 1.5, rnd, 7, i === 2 && j === 1);
  for (let i = 0; i < 2; i++) bananas(k, one, [0.42, Y + 0.23, -0.34 + i * 0.2], 0.85 + (rnd() - 0.5) * 0.5, -0.7, 1.45, rnd);
  // oranges left, apples and a basket of grapes right
  heap(k, [0.14, Y, 0.53], 4, 4, 0.041, [0xff8a14, 0xf97a0a, 0xff9a2a], rnd, (p) => k.ball(0.006, [p[0], p[1] + 0.038, p[2]], { c: 0x4a7a1c }, 1, 5));
  heap(k, [0.5, Y, -0.68], 5, 4, 0.043, [0xc8202a, 0xd8352e, 0xb51a24, 0xe06a3a], rnd, (p) => k.bar([p[0], p[1] + 0.034, p[2]], [p[0] + 0.005, p[1] + 0.052, p[2]], 0.0028, DARK, 4));
  basket(k, [0.1, Y, -0.74], 0.12, 0.09);
  for (let i = 0; i < 60; i++) { const a = i * 2.4, r = 0.1 * Math.sqrt((i % 30) / 30); k.ball(0.021, [0.1 + Math.cos(a) * r, Y + 0.1 + (1 - r / 0.12) * 0.07 + rnd() * 0.01, -0.74 + Math.sin(a) * r], { c: rnd() < 0.5 ? 0x5a2478 : 0x43185e, r: 0.3 }, 1, 8); }
  // two pineapples
  for (const [x, z, s] of [[0.37, 0.66, 1], [0.31, 0.3, 0.92]] as const) {
    k.ball(0.062 * s, [x, Y + 0.085 * s, z], { c: 0xd99a22, r: 0.7 }, [1, 1.36, 1], 16);
    for (let i = 0; i < 46; i++) { const t = (i + 0.5) / 46, y = 1 - 2 * t, q = Math.sqrt(1 - y * y), a = i * 2.4; k.ball(0.0095 * s, [x + Math.cos(a) * q * 0.062 * s, Y + 0.085 * s + y * 0.083 * s, z + Math.sin(a) * q * 0.062 * s], { c: i % 3 ? 0xb8741a : 0x8a7a1e, r: 0.7 }, 1, 5); }
    for (let i = 0; i < 13; i++) { const a = i * 2.4, o = i / 13; blade(k, [x, Y + 0.155 * s, z], [0.9 - o * 0.75, a, 0], (0.1 + o * 0.05) * s, 0.013 * s, { c: i % 2 ? 0x4c9a3a : 0x2f7a35, r: 0.6 }); }
  }
  // a cut watermelon, to show how red it is
  k.put(new THREE.SphereGeometry(0.098, 20, 12, 0, Math.PI), { c: 0x2f7a35, r: 0.4 }, [0.62, Y + 0.098, 0.26], [0, 0.85 + Math.PI, 0]);
  const cut = (r: number, c: number, out: number) => k.put(new THREE.CircleGeometry(r, 28), { c, r: 0.35, g: 0.05 }, [0.62 + Math.sin(0.85) * out, Y + 0.098, 0.26 + Math.cos(0.85) * out], [0, 0.85, 0]);
  cut(0.098, 0xdfeeb8, 0);
  cut(0.085, 0xe8283a, 0.006);
  for (let i = 0; i < 14; i++) { const a = i * 2.4, q = 0.022 + (i % 3) * 0.02, r = Math.cos(a) * q; k.ball(0.0045, [0.62 + Math.cos(0.85) * r + Math.sin(0.85) * 0.007, Y + 0.098 + Math.sin(a) * q, 0.26 - Math.sin(0.85) * r + Math.cos(0.85) * 0.007], { c: 0x1a0d08, r: 0.3 }, 1, 5); }
  // the pole, the umbrella, a whole stem of bananas on a hook
  k.bar([-0.02, 0.5, -0.86], [0.06, 2.42, -0.5], 0.02, STEEL, 9);
  umbrella(roof, [0.07, 2.1, -0.36], 1.06, 0.36, [0.1, 0.2, -0.06], [{ c: 0xe8472e, r: 0.85, g: 0.05 }, { c: 0xfff0d0, r: 0.85, g: 0.05 }]);
  const S: V3 = [0.47, 1.86, -0.78];
  k.bar([S[0], 2.08, S[2]], [S[0], S[1], S[2]], 0.005, IRON, 5);
  k.pipe([S, [S[0] + 0.012, 1.6, S[2]], [S[0], 1.3, S[2] + 0.01]], 0.017, { c: 0x6f7a2a, r: 0.8 }, 7);
  for (let row = 0; row < 5; row++) for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2 + row * 1.05; bananas(k, one, [S[0] + Math.sin(a) * 0.04, 1.8 - row * 0.105, S[2] + Math.cos(a) * 0.04], a, -0.75, 1.0 - row * 0.05, rnd, 5, row === 4); }
  bulb(k, [0.3, 1.8, 0.12], [0.25, 2.2, 0.02]);
  return k.build();
}

const WHITE_BUD = 0xfffbee;
/** A string of flowers between points. Marigolds are balls, jasmine is a rope of small buds. */
function string(k: Kit, points: V3[], kind: "marigold" | "jasmine" | "rose", rnd: () => number, tint = 0): void {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), long = curve.getLength(), p = new THREE.Vector3();
  const gap = kind === "jasmine" ? 0.0165 : 0.034, n = Math.max(2, Math.round(long / gap));
  for (let i = 0; i <= n; i++) {
    curve.getPointAt(i / n, p);
    if (kind === "jasmine") {
      const green = i % 9 === 4;
      for (let j = 0; j < 3; j++) { const a = (j / 3) * 6.28 + i * 0.9; k.ball(green ? 0.008 : 0.0115, [p.x + Math.cos(a) * 0.011, p.y + (rnd() - 0.5) * 0.005, p.z + Math.sin(a) * 0.011], { c: green ? 0x4c8a2c : WHITE_BUD, r: 0.7, g: 0.1 }, 1, 5); }
    } else k.ball(0.0225, [p.x, p.y, p.z], { c: kind === "rose" ? 0xc01838 : tint ? 0xffc414 : rnd() < 0.12 ? 0xffab10 : 0xff7f0a, r: 0.9, g: 0.05 }, [1, 0.78, 1], 7);
  }
}

function flowerCart(roof: Kit): THREE.BufferGeometry {
  const k = new Kit(), rnd = dice(23), Y = TOP + 0.004;
  frame(k, { c: 0x8a1f5c, r: 0.5 }, { c: 0xf2b21a, r: 0.5 });
  // three bamboo posts and a striped cloth roof. The front corner stays open: his face is there
  const BAMBOO: Look = { c: 0xc79a4c, r: 0.6 }, x0 = MX - 0.36, x1 = MX + 0.36, z0 = MZ - 0.79, z1 = MZ + 0.79;
  for (const [x, z] of [[x0, z0], [x1, z0], [x0, z1]] as const) {
    k.bar([x, 0.7, z], [x, 2.02, z], 0.017, BAMBOO, 8);
    for (let y = 0.95; y < 2; y += 0.27) k.ring(0.018, 0.0035, [x, y, z], { c: 0x94692a, r: 0.7 }, [Math.PI / 2, 0, 0], 10);
  }
  k.bar([x0, 1.62, z1], [x0 + 0.34, 1.96, z1], 0.012, BAMBOO, 7);
  for (const x of [x0, x1]) k.bar([x, 1.98, z0 - 0.06], [x, 1.98, z1 + 0.06], 0.014, BAMBOO, 7);
  for (const z of [z0, z1]) k.bar([x0 - 0.06, 1.97, z], [x1 + 0.06, 1.97, z], 0.014, BAMBOO, 7);
  const rows = 12;
  for (let i = 0; i < rows; i++) {
    const w = (L + 0.12) / rows, look: Look = i % 2 ? { c: 0xfff1d4, r: 0.85, g: 0.07 } : { c: 0xd83a7c, r: 0.85, g: 0.07 }, z = MZ - (L + 0.12) / 2 + (i + 0.5) * w;
    for (const s of [-1, 1]) {
      roof.box([0.47, 0.008, w], [MX + s * 0.215, 2.09, z], look, [0, 0, s * -0.32]);
      roof.soft([0.008, 0.1, w * 0.97], [MX + s * 0.44, 1.975, z], look, undefined, 0.004);
    }
  }
  // garlands: a curtain behind the seller's side stays open, the ends are full
  const hang = (x: number, z: number, long: number, kind: "marigold" | "jasmine" | "rose", tint = 0) => {
    string(k, [[x, 1.95, z], [x + 0.004, 1.95 - long / 2, z], [x, 1.95 - long, z]], kind, rnd, tint);
    k.ball(0.03, [x, 1.93 - long, z], { c: kind === "jasmine" ? 0xff8a14 : 0xc01838, r: 0.85 }, [1, 1.1, 1], 9);
  };
  const KINDS = ["jasmine", "marigold", "jasmine", "rose", "marigold"] as const;
  for (let i = 0; i < 9; i++) hang(x0 + 0.045 + i * 0.079, z0, 0.62 + 0.16 * Math.abs(Math.sin(i * 1.9)), KINDS[i % 5]!, i % 3);
  for (let i = 0; i < 4; i++) hang(x1, z0 + 0.09 + i * 0.09, 0.56 - i * 0.1, KINDS[(i + 1) % 5]!, i % 2);
  for (const [i, x] of [x0 + 0.02, x0 + 0.1].entries()) hang(x, z1, 0.6 - i * 0.12, i ? "marigold" : "jasmine", 1);
  // swags along the front edge of the roof
  for (let i = 0; i < 5; i++) { const a = z0 + ((z1 - z0) * i) / 5, b = a + (z1 - z0) / 5; string(k, [[x1 + 0.09, 1.93, a], [x1 + 0.1, 1.855, (a + b) / 2], [x1 + 0.09, 1.93, b]], i % 2 ? "jasmine" : "marigold", rnd, 1); }
  // on the table: a coil of jasmine on a wet leaf in the middle, baskets of loose flowers around it
  k.lathe([[0, 0.004], [0.2, 0.006], [0.215, 0.02], [0.2, 0.014], [0, 0.012]], [0.5, Y, 0.02], BRASS, 30);
  const coil: V3[] = [];
  for (let i = 0; i <= 64; i++) { const u = i / 64, a = u * Math.PI * 2 * 4.2, r = 0.168 - 0.125 * u; coil.push([0.5 + Math.cos(a) * r, Y + 0.03 + u * 0.075, 0.02 + Math.sin(a) * r]); }
  string(k, coil, "jasmine", rnd);
  const loose = (x: number, z: number, r: number, colours: number[], size: number) => {
    basket(k, [x, Y, z], r, 0.085);
    const n = Math.round((r / size) ** 2 * 1.7);
    for (let i = 0; i < n; i++) { const q = Math.sqrt((i + 0.5) / n), a = i * 2.4; k.ball(size, [x + Math.cos(a) * r * 0.93 * q, Y + 0.085 + (1 - q * q) * 0.075 + rnd() * 0.012, z + Math.sin(a) * r * 0.93 * q], { c: colours[Math.floor(rnd() * colours.length)]!, r: 0.9, g: 0.04 }, [1, 0.75, 1], 7); }
  };
  loose(0.6, -0.36, 0.125, [0xff7f0a, 0xff8f14, 0xffa31a], 0.026);
  loose(0.6, -0.68, 0.125, [0xffc414, 0xffd23a, 0xffb80a], 0.026);
  loose(0.26, -0.52, 0.125, [0xc01838, 0xd8294a, 0xa81030], 0.022);
  loose(0.17, 0.5, 0.12, [0xf6a8c4, 0xffd0de, 0xee7aa6], 0.024);
  loose(0.17, -0.12, 0.1, [WHITE_BUD, 0xf2ecd8, 0xfffbee], 0.014);
  // banana leaf and a ball of thread, for the packing
  k.ball(0.035, [0.3, Y + 0.035, 0.66], { c: 0xf4efe0, r: 0.9 }, [1, 0.85, 1], 12);
  for (const [x, z, a] of [[0.4, 0.4, 1.3], [0.36, 0.36, 1.9]] as const) k.leaf(0.13, 0.4, { c: 0x3f9a34, r: 0.5 }, [x, Y + 0.012 + a * 0.004, z], [-Math.PI / 2, 0, a]);
  bulb(k, [0.3, 1.8, 0.2], [0.3, 2.1, 0.2]);
  return k.build();
}

function decals(city: City): Sign[] {
  const [top, low, ink] = city.vehicle.board;
  const plate = (w: number, h: number, words: string, at: V3, rot: V3): Sign => ({
    w, h, at, rot, glow: 0.16,
    draw: (c, a, b) => { board(c, a, b, [top, low], ink, 0.3); letter(c, words, a / 2, b * 0.56, a * 0.86, b * 0.62, ink); },
  });
  return [
    plate(1.0, 0.165, city.side, [MX + W / 2 + 0.018, TOP - 0.078, MZ], [0, Math.PI / 2, 0]),
    plate(0.7, 0.165, city.board, [MX, TOP - 0.078, MZ + L / 2 + 0.018], [0, 0, 0]),
  ];
}

export function makeCart(goods: Goods, mats: Materials, meter: Meter, signs: Signs): Ride {
  const root = new THREE.Group(), body = new THREE.Group(), charm = new THREE.Group();
  root.add(body);
  body.add(charm);
  const cast = (o: THREE.Mesh) => { o.castShadow = o.receiveShadow = true; return o; };
  const over = new Kit();
  body.add(cast(new THREE.Mesh(goods === "fruit" ? fruitCart(over) : flowerCart(over), mats.kit)), new THREE.Mesh(over.build(), mats.kit)); // the roof gives no shadow: the street lamp must reach the face
  const wheels = new THREE.InstancedMesh(wheel(), mats.kit, 4);
  cast(wheels);
  wheels.frustumCulled = false;
  root.add(wheels);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  const spin = (angle: number) => {
    WHEELS.forEach((w, i) => wheels.setMatrixAt(i, m.compose(v.set(...w), q.setFromEuler(e.set(angle, 0, 0)), one)));
    wheels.instanceMatrix.needsUpdate = true;
  };
  spin(0);
  return {
    root, body, charm, spin,
    gripLeft: new THREE.Vector3(MX + 0.17, 0.96, MZ - 1.14),
    gripRight: new THREE.Vector3(MX - 0.17, 0.96, MZ - 1.14),
    seat: new THREE.Vector3(MX, 0.69, MZ - 1.46),
    stand: new THREE.Vector3(-0.3, 0.69, -0.36),
    lean: new THREE.Vector3(-0.07, 0.83, -0.06),
    walks: 3.4,
    sells: goods,
    bulb: [0.42, 1.68, 0.34, 2.6],
    lamps: [[0.3, 1.8, goods === "fruit" ? 0.12 : 0.2]],
    shade: [MX, MZ, 0.36, 0.76],
    dress(city) {
      signs.paint(decals(city));
      body.add(meter.group, signs.mesh);
      meter.group.position.set(0.6, TOP + 0.165, 0.52);
      meter.group.rotation.set(-0.12, 0.72, 0, "YXZ");
    },
  };
}
