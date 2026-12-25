// The one thing on the skyline that says which city this is. Far away, simple, lit from below.
// Built in its own frame: +X is right and +Z is towards the player. It is about 13 m tall and 65 m away.
import * as THREE from "three/webgpu";
import type { Landmark } from "./cities";
import { Kit, type BakedLamp, type Look, type V3 } from "./kit";

type Hole = { x: number; w: number; h: number; y?: number; pointed?: boolean };

/** A wall with arches cut through it. */
function arches(k: Kit, w: number, h: number, d: number, holes: Hole[], look: Look, at: V3, turn = 0): void {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, 0).lineTo(w / 2, 0).lineTo(w / 2, h).lineTo(-w / 2, h).closePath();
  for (const o of holes) {
    const p = new THREE.Path(), r = o.w / 2, y = o.y ?? 0.001, spring = y + o.h - r * (o.pointed ? 1.15 : 1);
    p.moveTo(o.x - r, y);
    p.lineTo(o.x - r, spring);
    if (o.pointed) { p.quadraticCurveTo(o.x - r * 0.9, spring + r * 0.75, o.x, y + o.h); p.quadraticCurveTo(o.x + r * 0.9, spring + r * 0.75, o.x + r, spring); }
    else p.absarc(o.x, spring, r, Math.PI, 0, true);
    p.lineTo(o.x + r, y);
    p.closePath();
    s.holes.push(p);
  }
  k.put(new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: 10 }).translate(0, 0, -d / 2), look, at, [0, turn, 0]);
}

function dome(k: Kit, r: number, at: V3, look: Look, tip: Look, onion = 0.12): void {
  k.lathe([[r * 0.86, 0], [r * (1 + onion), r * 0.42], [r * 0.92, r * 0.82], [r * 0.52, r * 1.18], [r * 0.12, r * 1.42], [0, r * 1.5]], at, look, 20);
  k.cyl(0, r * 0.07, r * 0.6, [at[0], at[1] + r * 1.75, at[2]], tip, undefined, 6);
}

const GOLD: Look = { c: 0xffc23a, r: 0.3, m: 0.4, g: 0.12 };

const BUILD: Record<Exclude<Landmark, "metro">, (k: Kit, lamps: BakedLamp[]) => void> = {
  // India Gate
  gate(k) {
    const S: Look = { c: 0xe6c294, r: 0.9 }, D: Look = { c: 0xb98f64, r: 0.9 };
    arches(k, 8.6, 9.6, 3.6, [{ x: 0, w: 3.7, h: 7.4 }], S, [0, 0.9, 0]);
    k.box([9.6, 0.9, 4.6], [0, 0.45, 0], D);
    for (const e of [-1, 1]) {
      k.box([0.5, 3.4, 3.8], [e * 3.1, 3.2, 0], D);
      k.box([2.0, 0.3, 4.0], [e * 3.1, 6.1, 0], S);
      k.box([1.3, 2.2, 0.1], [e * 3.1, 7.6, 1.82], D);
    }
    k.box([9.3, 0.5, 4.2], [0, 9.1, 0], S);
    k.box([8.9, 1.3, 3.9], [0, 10.6, 0], S);
    k.box([6.2, 0.55, 0.1], [0, 10.6, 1.98], D);
    k.box([9.6, 0.4, 4.5], [0, 11.4, 0], S);
    k.box([6.4, 0.7, 3.2], [0, 11.95, 0], S);
    k.box([4.2, 0.7, 2.4], [0, 12.6, 0], S);
    k.cyl(1.2, 0.8, 0.5, [0, 13.2, 0], D, undefined, 20);
  },
  // Charminar
  charminar(k) {
    const S: Look = { c: 0xf0dcb2, r: 0.9 }, D: Look = { c: 0xc9a878, r: 0.9 };
    const hole: Hole = { x: 0, w: 3.5, h: 5.2, pointed: true };
    for (const e of [-1, 1]) {
      arches(k, 7, 6.6, 0.7, [hole], S, [0, 0, e * 3.2]);
      arches(k, 7, 6.6, 0.7, [hole], S, [e * 3.2, 0, 0], Math.PI / 2);
      arches(k, 6.6, 1.9, 0.4, [-2.5, -1.5, -0.5, 0.5, 1.5, 2.5].map((x) => ({ x, w: 0.62, h: 1.3, y: 0.2, pointed: true })), S, [0, 6.9, e * 3.05]);
      arches(k, 6.6, 1.9, 0.4, [-2.5, -1.5, -0.5, 0.5, 1.5, 2.5].map((x) => ({ x, w: 0.62, h: 1.3, y: 0.2, pointed: true })), S, [e * 3.05, 6.9, 0], Math.PI / 2);
    }
    k.box([7.3, 0.35, 7.3], [0, 6.75, 0], D);
    k.box([7.3, 0.35, 7.3], [0, 8.95, 0], D);
    k.box([5.6, 1.7, 5.6], [0, 7.8, 0], { c: 0xffb765, g: 0.7 });
    for (let i = -6; i <= 6; i++) for (const e of [-1, 1]) k.box([0.3, 0.45, 0.2], [i * 0.52, 9.3, e * 3.4], S);
    for (const x of [-1, 1]) for (const z of [-1, 1]) {
      const p = (y: number): V3 => [x * 3.5, y, z * 3.5];
      k.cyl(0.6, 0.78, 9, p(4.5), S, undefined, 14);
      k.cyl(0.46, 0.56, 4.4, p(11), S, undefined, 14);
      for (const y of [6.8, 9, 11, 12.7]) { k.cyl(0.9, 0.62, 0.4, p(y), D, undefined, 14); k.cyl(0.92, 0.92, 0.16, p(y + 0.28), S, undefined, 14); }
      dome(k, 0.62, p(13.1), S, GOLD);
    }
  },
  // Chennai Central: red brick, white stone, the clock tower
  central(k) {
    const R: Look = { c: 0xb23a2a, r: 0.9 }, W: Look = { c: 0xf6eee0, r: 0.85 }, DARK: Look = { c: 0x40211c, r: 0.9 }, LIT: Look = { c: 0xffc070, g: 0.8 };
    k.box([30, 5.6, 5], [2, 2.8, -1], R);
    for (const y of [2.7, 5.5]) k.box([30.3, 0.28, 5.3], [2, y, -1], W);
    for (let i = -7; i <= 8; i++) {
      const x = i * 1.8 + 1;
      if (Math.abs(x) < 2) continue;
      for (const y of [0.4, 3.1]) { k.box([1.0, 1.7, 0.1], [x, y + 0.9, 1.52], W); k.box([0.74, 1.5, 0.1], [x, y + 0.85, 1.56], (i + y) % 3 < 1 ? DARK : LIT); }
    }
    for (const x of [-9, 11, 17]) {
      k.box([2.6, 7.6, 3], [x, 3.8, 0.4], R);
      for (const y of [5.5, 7.6]) k.box([2.9, 0.3, 3.3], [x, y, 0.4], W);
      k.put(new THREE.ConeGeometry(2.1, 2.4, 4), R, [x, 8.9, 0.4], [0, Math.PI / 4, 0]);
    }
    k.box([3.2, 10.4, 3.2], [0, 5.2, 0.8], R);
    for (const y of [2.7, 5.5, 8, 10.4]) k.box([3.6, 0.32, 3.6], [0, y, 0.8], W);
    for (const e of [-1, 1]) k.box([0.34, 10.4, 0.34], [e * 1.5, 5.2, 2.3], W);
    k.cyl(1.05, 1.05, 0.12, [0, 9.2, 2.45], { c: 0xfff4d8, g: 1.1 }, [Math.PI / 2, 0, 0], 28);
    k.ring(1.08, 0.1, [0, 9.2, 2.5], W, undefined, 28);
    k.box([0.09, 0.75, 0.05], [0, 9.5, 2.56], DARK);
    k.box([0.55, 0.09, 0.05], [0.25, 9.2, 2.56], DARK);
    k.box([1.5, 1.9, 0.1], [0, 6.8, 2.42], W);
    k.box([1.1, 1.6, 0.1], [0, 6.75, 2.46], LIT);
    k.put(new THREE.ConeGeometry(2.4, 3.2, 4), { c: 0x8e2c20, r: 0.9 }, [0, 12.1, 0.8], [0, Math.PI / 4, 0]);
    for (const x of [-1, 1]) for (const z of [-1, 1]) k.put(new THREE.ConeGeometry(0.34, 1.3, 6), W, [x * 1.55, 11.1, 0.8 + z * 1.55]);
  },
  // Howrah Bridge
  bridge(k, lamps) {
    const S: Look = { c: 0xa9b0ba, r: 0.6, m: 0.2 };
    const A = -4.6, B = 21, DECK = 3.4, TOP = 13;
    const top = (x: number) => {
      const mid = (A + B) / 2, half = (B - A) / 2;
      if (x < A) return DECK + (TOP - DECK) * Math.max(0, 1 - (A - x) / 15) ** 1.25;
      if (x > B) return DECK + (TOP - DECK) * Math.max(0, 1 - (x - B) / 15) ** 1.25;
      return DECK + 3.2 + (TOP - DECK - 3.2) * Math.abs((x - mid) / half) ** 1.7;
    };
    const xs: number[] = [];
    for (let i = 0; i <= 6; i++) xs.push(A - 15 + i * 2.5);
    for (let i = 1; i <= 10; i++) xs.push(A + ((B - A) * i) / 10);
    for (let i = 1; i <= 6; i++) xs.push(B + i * 2.5);
    for (const z of [-1.5, 1.5]) {
      for (let i = 0; i < xs.length; i++) {
        const x = xs[i]!, y = top(x), n = xs[i + 1];
        if (y > DECK + 0.3) k.bar([x, DECK, z], [x, y, z], x === A || x === B ? 0.3 : 0.1, S, 5);
        if (n === undefined) continue;
        k.bar([x, y, z], [n, top(n), z], 0.17, S, 5);
        if (Math.max(y, top(n)) > DECK + 1) k.bar(top(n) > y ? [x, DECK, z] : [x, y, z], top(n) > y ? [n, top(n), z] : [n, DECK, z], 0.075, S, 5);
      }
    }
    for (const x of [A, B]) { for (const y of [6, 8.5, 11, 13]) k.bar([x, y, -1.5], [x, y, 1.5], 0.12, S, 5); for (const z of [-1.5, 1.5]) k.box([1.5, DECK, 1.2], [x, DECK / 2, z], { c: 0x8a8278, r: 0.9 }); }
    k.box([62, 0.5, 4], [(A + B) / 2, DECK, 0], S);
    for (let x = -24; x < 40; x += 2.6) { k.ball(0.13, [x, DECK + 0.9, 2.1], { c: 0xffd9a0, g: 3 }, 1, 6); k.box([0.05, 0.7, 0.05], [x, DECK + 0.5, 2.1], S); }
    for (const x of [A, B]) lamps.push({ p: [x, 4.5, 5], c: 0xc070ff, power: 26, reach: 12 }, { p: [x + 5, 4, 5], c: 0xff80b0, power: 16, reach: 11 });
  },
  // Gateway of India
  gateway(k) {
    const S: Look = { c: 0xd9b27c, r: 0.9 }, D: Look = { c: 0xa9804e, r: 0.9 };
    arches(k, 12, 8.6, 4, [{ x: 0, w: 3.6, h: 6.6, pointed: true }, { x: -4.3, w: 1.8, h: 4.2, pointed: true }, { x: 4.3, w: 1.8, h: 4.2, pointed: true }], S, [0, 0.5, 0]);
    k.box([12.8, 0.5, 4.8], [0, 0.25, 0], D);
    k.box([12.6, 0.4, 4.6], [0, 9.1, 0], D);
    for (let i = -9; i <= 9; i++) k.box([0.36, 0.5, 0.3], [i * 0.64, 9.5, 2.1], S);
    for (const x of [-2.6, 2.6]) for (const z of [-1.5, 1.5]) {
      k.cyl(0.62, 0.7, 11.2, [x, 5.6, z], S, undefined, 8);
      k.cyl(0.95, 0.65, 0.35, [x, 11.2, z], D, undefined, 8);
      dome(k, 0.72, [x, 11.4, z], S, GOLD);
    }
    k.cyl(2.2, 2.4, 0.9, [0, 9.7, 0], S, undefined, 20);
    dome(k, 1.9, [0, 10, 0], S, GOLD, 0.04);
  },
  // The fishing nets of Fort Kochi, and a lighthouse
  nets(k) {
    const W: Look = { c: 0x5a4636, r: 0.95 }, N: Look = { c: 0xe8dcc0, r: 0.9, g: 0.05 };
    for (const [x0, s] of [[-3.2, 1], [6.4, 0.9], [14, 0.8]] as const) {
      const p = (x: number, y: number, z = 0): V3 => [x0 + x * s, y * s, z * s];
      for (const z of [-1, 1]) k.bar(p(-4, 0, z), p(-0.6, 8, 0), 0.13, W, 5);
      const tips: V3[] = [p(-2.4, 9.6, 2.4), p(4.2, 9.0, 2.4), p(4.2, 9.0, -2.4), p(-2.4, 9.6, -2.4)], hub = p(0.8, 12.4);
      k.bar(p(-0.6, 8), hub, 0.11, W, 5);
      for (const t of tips) k.pipe([hub, [(hub[0] + t[0]) / 2, (hub[1] + t[1]) / 2 + 0.9, (hub[2] + t[2]) / 2], t], 0.07, W, 5);
      // the net hangs between the four tips
      const n = 9, at = (i: number, j: number): V3 => {
        const u = i / n, v = j / n, q = (a: number) => (tips[0]![a]! * (1 - u) + tips[1]![a]! * u) * (1 - v) + (tips[3]![a]! * (1 - u) + tips[2]![a]! * u) * v;
        return [q(0), q(1) - 3.4 * s * (4 * u * (1 - u)) ** 0.7 * (4 * v * (1 - v)) ** 0.7 - 0.3 * Math.sin(Math.PI * u) - 0.3 * Math.sin(Math.PI * v), q(2)];
      };
      for (let i = 0; i <= n; i++) for (let j = 0; j < n; j++) { k.bar(at(i, j), at(i, j + 1), 0.022, N, 3); k.bar(at(j, i), at(j + 1, i), 0.022, N, 3); }
    }
    k.cyl(0.9, 1.4, 10, [-11, 5, -4], { c: 0xf6eee0, r: 0.8 }, undefined, 16);
    for (const y of [2.2, 5.6, 9]) k.cyl(1.22 - y * 0.035, 1.27 - y * 0.035, 1.3, [-11, y, -4], { c: 0xc4342a, r: 0.8 }, undefined, 16);
    k.cyl(0.7, 0.7, 1.2, [-11, 10.7, -4], { c: 0xffe2a0, g: 2.5 }, undefined, 12);
    k.put(new THREE.ConeGeometry(1.1, 1, 12), { c: 0xc4342a, r: 0.8 }, [-11, 11.8, -4]);
  },
  // Teen Darwaza: three gates in one wall
  threegates(k) {
    const S: Look = { c: 0xdba564, r: 0.92 }, D: Look = { c: 0xa87440, r: 0.92 };
    arches(k, 17, 7.6, 3.4, [{ x: 0, w: 3.6, h: 5.8, pointed: true }, { x: -5.3, w: 2.8, h: 5, pointed: true }, { x: 5.3, w: 2.8, h: 5, pointed: true }], S, [0, 0, 0]);
    for (const y of [6.3, 7.7]) k.box([17.4, 0.3, 3.8], [0, y, 0], D);
    for (let i = -13; i <= 13; i++) k.put(new THREE.ConeGeometry(0.3, 0.9, 4), S, [i * 0.64, 8.25, 1.6], [0, Math.PI / 4, 0]);
    for (const x of [-8.6, -2.7, 2.7, 8.6]) {
      k.cyl(0.75, 0.95, 9, [x, 4.5, 1.7], S, undefined, 10);
      for (const y of [2, 4, 6.4, 9]) k.cyl(1.05, 0.9, 0.3, [x, y, 1.7], D, undefined, 10);
      dome(k, 0.8, [x, 9.1, 1.7], S, GOLD);
    }
    for (const x of [-4, 4]) {
      k.cyl(0.55, 0.8, 5, [x, 10, -1], S, undefined, 12);
      for (const y of [9.4, 11, 12.5]) k.cyl(0.95, 0.65, 0.35, [x, y, -1], D, undefined, 12);
      dome(k, 0.6, [x, 12.6, -1], S, GOLD);
    }
  },
  // The Golden Temple over the white marble
  goldentemple(k) {
    const G: Look = { c: 0xffc23a, r: 0.32, m: 0.35, g: 0.28 }, W: Look = { c: 0xfaf6ee, r: 0.6 }, D: Look = { c: 0xb87d10, r: 0.5, g: 0.1 };
    arches(k, 9, 3.4, 9, [], W, [0, 0.4, 0]);
    k.box([26, 0.5, 14], [0, 0.2, 0], W);
    for (let i = -3; i <= 3; i++) k.box([0.8, 2, 0.1], [i * 1.25, 1.7, 4.55], i ? { c: 0xffd890, g: 0.7 } : D);
    k.box([9.3, 0.3, 9.3], [0, 3.9, 0], G);
    k.box([8.6, 3, 8.6], [0, 5.5, 0], G);
    for (let i = -3; i <= 3; i++) k.box([0.7, 1.7, 0.1], [i * 1.15, 5.4, 4.32], D);
    k.box([9.4, 0.35, 9.4], [0, 7.1, 0], G);
    k.box([4.6, 1.7, 4.6], [0, 8.1, 0], G);
    for (let i = -1; i <= 1; i++) k.box([0.7, 1.1, 0.1], [i * 1.3, 8.0, 2.32], D);
    k.box([5.2, 0.25, 5.2], [0, 9.05, 0], G);
    dome(k, 1.95, [0, 9.1, 0], G, GOLD, 0.16);
    for (const x of [-1, 1]) for (const z of [-1, 1]) {
      k.cyl(0.55, 0.55, 1.2, [x * 4.1, 7.8, z * 4.1], G, undefined, 8);
      dome(k, 0.7, [x * 4.1, 8.4, z * 4.1], G, GOLD, 0.16);
      dome(k, 0.36, [x * 2.2, 9.2, z * 2.2], G, GOLD, 0.16);
    }
    for (const x of [-12, 12]) { k.cyl(0.5, 0.6, 9, [x, 4.5, -3], W, undefined, 10); dome(k, 0.7, [x, 9, -3], W, GOLD); }
  },
  // A Kalinga temple: the tall curved tower, the stepped hall
  deula(k) {
    const S: Look = { c: 0xc98f5e, r: 0.95 }, D: Look = { c: 0x94613a, r: 0.95 };
    const tower = (x: number, z: number, h: number, w: number) => {
      const n = 15;
      for (let i = 0; i < n; i++) {
        const u = i / n, s = w * (i < 4 ? 1 : 1 - 0.42 * (Math.max(0, u - 0.27) / 0.73) ** 2.4), y = u * h;
        k.box([s, h / n - 0.07, s], [x, y + h / n / 2, z], i % 4 === 3 ? D : S);
        k.box([s * 0.34, h / n - 0.02, s * 1.09], [x, y + h / n / 2, z], S);
        k.box([s * 1.09, h / n - 0.02, s * 0.34], [x, y + h / n / 2, z], S);
      }
      k.cyl(w * 0.24, w * 0.24, h * 0.03, [x, h * 1.015, z], D, undefined, 16);
      k.lathe([[0, 0], [w * 0.36, 0.02], [w * 0.42, h * 0.03], [w * 0.36, h * 0.06], [w * 0.1, h * 0.075], [0, h * 0.08]], [x, h * 1.03, z], S, 22);
      k.lathe([[0, 0], [w * 0.1, 0.05], [w * 0.13, w * 0.14], [w * 0.04, w * 0.24], [0, w * 0.34]], [x, h * 1.1, z], GOLD, 12);
      k.bar([x, h * 1.1, z], [x, h * 1.27, z], 0.03, D, 4);
      k.box([w * 0.3, w * 0.16, 0.03], [x + w * 0.16, h * 1.25, z], { c: 0xd8262e, r: 0.8 });
    };
    tower(0, 0, 11.6, 4.4);
    const hall = (x: number, w: number, h: number) => {
      k.box([w, h, w], [x, h / 2, 0], S);
      k.box([w * 0.3, h * 0.62, 0.1], [x, h * 0.32, w / 2 + 0.02], { c: 0xffb050, g: 0.6 });
      for (let i = 0; i < 7; i++) k.box([w * (1.1 - i * 0.13), 0.3, w * (1.1 - i * 0.13)], [x, h + 0.18 + i * 0.36, 0], i % 2 ? D : S);
      k.lathe([[0, 0], [0.5, 0.05], [0.6, 0.25], [0.4, 0.45], [0, 0.6]], [x, h + 2.7, 0], S, 14);
    };
    hall(5, 4.6, 3.8);
    hall(10, 4, 3);
    tower(-6.4, -2, 5.6, 2.2);
    tower(-10, 1, 3.8, 1.6);
    k.box([34, 1.5, 0.5], [0, 0.75, 5], S);
  },
};

export function makeLandmark(kind: Landmark): THREE.BufferGeometry | null {
  if (kind === "metro") return null;
  const k = new Kit(), lamps: BakedLamp[] = [];
  BUILD[kind](k, lamps);
  // lights on the ground, all along the front
  for (const x of [-8, -2.5, 2.5, 8, 14]) lamps.push({ p: [x, 0.6, 9], c: 0xffb060, power: 46, reach: 17 });
  return k.build(lamps);
}
