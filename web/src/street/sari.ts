// What Savitha wears: a sari with a gold border, a bun with jasmine, gold at the ears, glass on the wrists.
// She has the same bones as the drivers. Only the clothes, the hair and the small things are hers.
import * as THREE from "three/webgpu";
import { clay, merge, paint, ramp } from "./clay";
import { Kit, type Look, type V3 } from "./kit";
import { carve, egg, limb, meet, melt, type Shape, type Slow } from "./sculpt";

export interface Sari {
  head: THREE.BufferGeometry;
  chest: THREE.BufferGeometry;
  legs: THREE.BufferGeometry;
  wrist: THREE.BufferGeometry;
}

const GOLD: Look = { c: 0xf0b63c, r: 0.2, m: 0.85, g: 0.06 };
const HAIR: Look = { c: 0x120c0a, r: 0.3 };

function hair(x: number, y: number, z: number): number {
  const ax = Math.abs(x);
  let d = egg(x, y - 0.034, z + 0.02, 0.169, 0.186, 0.184);
  d += 0.0016 * Math.sin((ax * 0.55 + y * 0.5) * 230 + z * 40); // combed back from the middle
  d = carve(d, limb(x, y, z, [0, 0.24, 0.15], [0, 0.235, -0.03], 0.017, 0.012), 0.012); // the parting
  // two waves that frame the brow and run back over the ears
  d = melt(d, limb(ax, y, z, [0.035, 0.172, 0.118], [0.135, 0.095, 0.082], 0.034, 0.034), 0.03);
  d = melt(d, limb(ax, y, z, [0.135, 0.095, 0.082], [0.162, 0.035, -0.02], 0.032, 0.03), 0.03);
  const line = 0.66 * (y - 0.112 - ax * 0.12) - 0.75 * (z - 0.126) + Math.max(0, ax - 0.1) * 0.3;
  d = Math.max(d, -line - 0.012);
  d = Math.max(d, -0.115 - y);
  return melt(d, egg(x, y - 0.0, z + 0.205, 0.092, 0.092, 0.07), 0.012); // the bun
}

function buds(k: Kit, points: V3[], thick: number): void {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), n = Math.round(curve.getLength() / 0.0135), p = new THREE.Vector3();
  for (let i = 0; i <= n; i++) {
    curve.getPointAt(i / n, p);
    for (let j = 0; j < 3; j++) {
      const a = (j / 3) * 6.28 + i * 0.95, green = i % 8 === 3 && j === 0;
      k.ball(green ? 0.007 : 0.0105, [p.x + Math.cos(a) * thick, p.y + Math.sin(a * 1.3) * 0.004, p.z + Math.sin(a) * thick], { c: green ? 0x5a8f34 : 0xfffbee, r: 0.7, g: 0.12 }, 1, 6);
    }
  }
}

export function* makeSari(torso: Shape, cloth: number, border: number): Slow<Sari> {
  // ---- head
  const h = new Kit();
  yield* clay(h, hair, [-0.21, -0.13, -0.29], [0.21, 0.26, 0.2], 0.0138, HAIR);
  const ring: V3[] = [];
  for (let i = 0; i <= 16; i++) { const a = (i / 16) * Math.PI * 2; ring.push([Math.cos(a) * 0.1, Math.sin(a) * 0.1, -0.185]); }
  buds(h, ring, 0.013);
  // the string of jasmine falls in front of her left shoulder
  buds(h, [[0.09, 0.04, -0.19], [0.165, -0.04, -0.13], [0.186, -0.13, -0.06], [0.176, -0.215, 0.005]], 0.012);
  buds(h, [[-0.08, 0.07, -0.185], [-0.15, 0.0, -0.14], [-0.168, -0.075, -0.1]], 0.012);
  for (const s of [-1, 1]) {
    // jhumka: a stud, a bell, small beads
    const x = s * 0.187, y = -0.062, z = 0.004;
    h.ball(0.0125, [x, y, z + 0.012], GOLD, 1, 10);
    h.lathe([[0, 0.02], [0.012, 0.018], [0.023, 0.002], [0.026, -0.008], [0.021, -0.008], [0, 0.004]], [x, y - 0.034, z + 0.01], GOLD, 16);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.28; h.ball(0.0042, [x + Math.cos(a) * 0.022, y - 0.047, z + 0.01 + Math.sin(a) * 0.022], i % 2 ? GOLD : { c: 0xc21832, r: 0.2 }, 1, 6); }
  }
  h.ball(0.0062, [0.037, -0.046, 0.172], { c: 0xfff1c8, r: 0.05, m: 0.6, g: 0.5 }, 1, 8); // the nose pin

  // ---- the cloth over her chest: from the right hip to the left shoulder, then down her back
  const c = new Kit();
  const across = (x: number, y: number) => x * 0.8 - (y - 0.25) * 0.6;
  const width = (y: number) => 0.155 - ramp(0.1, 0.46, y) * 0.075;
  const pallu: Shape = (x, y, z) => {
    const q = across(x, y), w = width(y);
    const fold = 0.0036 * Math.sin(q * 118) * ramp(0.0, 0.16, y + 0.06);
    const over = torso(x, y, z) - 0.0125 - fold;
    const front = Math.max(Math.abs(q + 0.012) - w, -z - 0.03);
    const back = Math.max(Math.abs(x - 0.12) - 0.075, z + 0.02, 0.02 - y);
    const waist = Math.abs(y - 0.015) - 0.085; // the cloth goes once around her
    return Math.max(meet(over, Math.min(front, back, waist), 0.012), -(torso(x, y, z) + 0.004));
  };
  yield* clay(c, pallu, [-0.25, -0.1, -0.19], [0.26, 0.52, 0.23], 0.0125, { c: cloth, r: 0.62, g: 0.03 });
  const trim = new THREE.Color(border), deep = new THREE.Color(cloth).multiplyScalar(0.62), dot = new THREE.Color(border).lerp(new THREE.Color(cloth), 0.25);
  const chest = paint(c.build(), (mix, x, y, z) => {
    const q = across(x, y) + 0.012, w = width(y), band = z > -0.03 && y > 0.1;
    mix.lerp(deep, 0.35 * (0.5 - 0.5 * Math.sin(q * 118)) * (band ? 1 : 0.4));
    if (band && Math.abs(q) > w - 0.03) mix.copy(trim);
    else if (band && Math.hypot(((q * 26 + 50) % 1) - 0.5, ((y * 20) % 1) - 0.5) < 0.2) mix.copy(dot);
  });
  const c2 = new Kit();
  // a black bead chain with a gold drop
  const chain: V3[] = [[-0.082, 0.468, 0.03], [-0.07, 0.425, 0.098], [-0.038, 0.38, 0.137], [0, 0.357, 0.147], [0.038, 0.38, 0.137], [0.07, 0.425, 0.098], [0.082, 0.468, 0.03]];
  c2.pipe(chain, 0.0042, { c: 0x17110f, r: 0.35 }, 6, 40);
  for (let i = 1; i < 6; i++) c2.ball(0.0068, chain[i]!, GOLD, 1, 8);
  c2.ball(0.0125, [0, 0.345, 0.15], GOLD, [1, 1.1, 0.6], 10);
  const gold = c2.build();

  // ---- the lower half: long, straight, with the folds in the middle
  const l = new Kit();
  const prof: [number, number][] = [[0.155, 0.06], [0.178, 0.0], [0.192, -0.12], [0.187, -0.32], [0.193, -0.5], [0.205, -0.632], [0.198, -0.64]];
  const g = new THREE.LatheGeometry(new THREE.SplineCurve(prof.map(([x, y]) => new THREE.Vector2(x, y))).getPoints(18).reverse(), 96), p = g.getAttribute("position");
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(x, z), low = ramp(0.05, -0.2, y);
    const pleat = Math.sin(a * 26) * 0.0085 * ramp(0.75, 0.35, Math.abs(a)) * low + Math.sin(a * 9 + y * 6) * 0.004 * low;
    const s = 1 + pleat / Math.hypot(x, z);
    p.setXYZ(i, x * s, y, z * s * 0.8);
  }
  g.computeVertexNormals();
  l.put(g, { c: cloth, r: 0.62, g: 0.03 });
  const legs = paint(l.build(), (mix, x, y, z) => {
    if (y < -0.575) mix.copy(trim); else if (y < -0.56) mix.copy(deep);
    else mix.lerp(deep, 0.3 * (0.5 - 0.5 * Math.sin(Math.atan2(x, z) * 26)));
  });

  // ---- glass bangles between two of gold
  const w = new Kit();
  [GOLD, { c: 0x1f8a3c, r: 0.12, g: 0.1 }, { c: 0xc2182e, r: 0.12, g: 0.1 }, { c: 0x1f8a3c, r: 0.12, g: 0.1 }, GOLD].forEach((look, i) => w.ring(0.0365, 0.0036, [0, -0.028 - i * 0.0092, 0], look, [Math.PI / 2, 0, 0], 20));
  return { head: h.build(), chest: merge(chest, gold), legs, wrist: w.build() };
}
