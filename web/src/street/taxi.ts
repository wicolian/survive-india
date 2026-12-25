// The old yellow taxi of Kolkata: round, heavy, polished every morning. It points to +Z.
// The driver stands beside it with one hand on the wing. When he leaves, he gets in.
import * as THREE from "three/webgpu";
import { makeWheel, type Meter, type Ride } from "./auto";
import type { City } from "./cities";
import { Kit, dice, recolour, type V3 } from "./kit";
import { applyLivery, type Materials } from "./materials";
import { block, carve, egg, limb, meet, melt, now, sculpting, slowly } from "./sculpt";
import { board, letter, type Sign, type Signs } from "./signs";

const MX = -0.24, MZ = -0.62; // the middle of the car
const R = 0.27, WX = 0.6;
const WHEELS: V3[] = [[MX + WX, R, MZ + 1.06], [MX - WX, R, MZ + 1.06], [MX + WX, R, MZ - 0.98], [MX - WX, R, MZ - 0.98]];
const SEAT = 0x5a2f22;
const CHROME = { c: 0xe2e4e8, r: 0.14, m: 1 }, BLACK = { c: 0x14110f, r: 0.55 };

function shell(wx: number, y: number, wz: number): number {
  const x = wx - MX, z = wz - MZ, ax = Math.abs(x);
  let d = block(x, y - 0.57, z, 0.66, 0.29, 1.56, 0.17);
  d = melt(d, egg(x, y - 0.66, z - 0.98, 0.5, 0.3, 0.72), 0.1); // bonnet
  d = melt(d, limb(ax, y, z, [0.53, 0.66, 1.4], [0.55, 0.68, 0.45], 0.165, 0.1), 0.07); // front wings
  d = melt(d, limb(ax, y, z, [0.55, 0.58, -0.7], [0.53, 0.56, -1.3], 0.16, 0.15), 0.08); // back wings
  d = melt(d, egg(x, y - 0.68, z + 1.12, 0.52, 0.27, 0.52), 0.1); // boot
  d = meet(d, z - 1.585, 0.06); // a flat face for the grille
  let top = block(x, y - 1.08, z + 0.16, 0.555, 0.34, 0.8, 0.25);
  top = meet(meet(top, (z - 0.62 + (y - 0.9) * 0.62) * 0.85, 0.07), (-z - 0.98 + (y - 0.9) * 0.5) * 0.89, 0.07); // both screens lean
  d = melt(d, top, 0.05);
  // hollow, then windows cut through
  d = carve(d, meet(block(x, y - 1.06, z + 0.16, 0.48, 0.285, 0.72, 0.2), (z - 0.53 + (y - 0.9) * 0.62) * 0.85, 0.05), 0.03);
  for (const [c, w] of [[0.11, 0.255], [-0.5, 0.24]] as const) d = carve(d, block(ax - 0.5, y - 1.125, z - c - (y - 1.1) * -0.12, 0.2, 0.135, w, 0.06), 0.012);
  d = carve(d, block(x, y - 1.14, z - 0.7, 0.44, 0.135, 0.42, 0.07), 0.012);
  d = carve(d, block(x, y - 1.15, z + 1.05, 0.4, 0.115, 0.36, 0.07), 0.012);
  for (const wz0 of [1.06, -0.98]) {
    const ring = Math.sqrt((y - R) ** 2 + (z - wz0) ** 2);
    d = melt(d, meet(meet(ring - 0.36, Math.abs(ax - 0.585) - 0.08, 0.05), 0.24 - y, 0.03), 0.06);
    d = carve(d, Math.max(ring - 0.31, 0.42 - ax), 0.015);
  }
  return d;
}

function fittings(): THREE.BufferGeometry {
  const k = new Kit(), at = (x: number, y: number, z: number): V3 => [MX + x, y, MZ + z];
  // floor, seats, wheel
  k.box([1.1, 0.06, 1.7], at(0, 0.4, -0.1), { c: 0x1a1512, r: 0.9 });
  for (const [z, w] of [[-0.02, 1], [-0.62, 1.02]] as const) {
    k.soft([w, 0.16, 0.42], at(0, 0.56, z), { c: SEAT, r: 0.5 }, undefined, 0.06, 3);
    k.soft([w, 0.46, 0.13], at(0, 0.82, z - 0.24), { c: SEAT, r: 0.5 }, [-0.15, 0, 0], 0.06, 3);
    for (const e of [-0.25, 0, 0.25]) k.soft([0.014, 0.42, 0.02], at(e, 0.83, z - 0.168), { c: 0x2b1510, r: 0.7 }, [-0.15, 0, 0], 0.006);
  }
  k.soft([1.02, 0.14, 0.12], at(0, 0.93, 0.5), { c: 0x1b1714, r: 0.7 }, undefined, 0.04);
  k.ring(0.17, 0.012, at(-0.24, 0.98, 0.33), BLACK, [-0.45, 0, 0], 26);
  k.bar(at(-0.24, 0.98, 0.33), at(-0.24, 0.86, 0.52), 0.016, BLACK, 6);
  k.bar(at(-0.4, 0.98, 0.33), at(-0.08, 0.98, 0.33), 0.008, CHROME, 5);
  // a small god and marigolds on the shelf
  k.soft([0.07, 0.1, 0.02], at(0.05, 1.05, 0.5), { c: 0xffc23a, r: 0.3, g: 0.4 }, [-0.2, 0, 0], 0.01);
  const rnd = dice(17);
  for (let i = 0; i <= 26; i++) {
    const u = i / 26, x = -0.42 + 0.84 * u;
    k.ball(0.019, at(x, 1.285 - Math.abs(Math.sin(u * Math.PI * 3)) * 0.05, 0.43 + 0.02 * Math.sin(u * Math.PI)), { c: rnd() < 0.62 ? 0xff8a00 : 0xffc400, r: 0.85 }, [1, 0.82, 1], 7);
  }
  // the face: grille, lamps, bumper
  k.put(new THREE.CylinderGeometry(0.2, 0.2, 0.05, 32), { c: 0x0d0c0b, r: 0.7 }, at(0, 0.62, 1.575), [Math.PI / 2, 0, 0], [1.86, 1, 0.66]);
  k.put(new THREE.TorusGeometry(0.2, 0.022, 8, 30), CHROME, at(0, 0.62, 1.6), undefined, [1.86, 0.66, 1]);
  for (let i = -3; i <= 3; i++) k.soft([0.7 * Math.sqrt(1 - (i / 4.3) ** 2), 0.015, 0.03], at(0, 0.62 + i * 0.033, 1.6), CHROME, undefined, 0.007);
  for (const s of [-1, 1]) {
    k.lathe([[0, -0.04], [0.09, -0.04], [0.112, 0], [0.104, 0.02], [0.092, 0.012]], at(s * 0.53, 0.69, 1.555), CHROME, 26, [Math.PI / 2, 0, 0]);
    k.lathe([[0.094, 0.004], [0.07, 0.022], [0.036, 0.032], [0, 0.036]], at(s * 0.53, 0.69, 1.555), { c: 0xffedc4, r: 0.12, g: 1.3 }, 22, [Math.PI / 2, 0, 0]);
    k.ball(0.042, at(s * 0.53, 0.52, 1.56), { c: 0xff7a12, r: 0.25, g: 0.7 }, [1.2, 0.8, 0.6], 12);
    k.soft([0.1, 0.17, 0.04], at(s * 0.53, 0.64, -1.57), { c: 0xff2414, r: 0.3, g: 1.6 }, undefined, 0.02);
    k.soft([0.09, 0.15, 0.05], at(s * 0.3, 0.42, 1.68), CHROME, undefined, 0.02);
    // window line, handles, step
    k.pipe([at(s * 0.645, 0.815, 0.4), at(s * 0.652, 0.815, -0.1), at(s * 0.645, 0.815, -0.72)], 0.011, CHROME, 6);
    for (const z of [-0.2, -0.78]) k.soft([0.02, 0.024, 0.13], at(s * 0.672, 0.755, z + 0.08), CHROME, undefined, 0.009);
    for (const z of [0.4, -0.215, -0.82]) k.box([0.02, 0.34, 0.008], at(s * 0.661, 0.6, z), { c: 0x7a5600, r: 0.8 });
    k.bar(at(s * 0.655, 0.35, 0.62), at(s * 0.655, 0.35, -0.6), 0.02, CHROME, 7);
  }
  k.pipe([at(-0.7, 0.42, 1.42), at(-0.62, 0.42, 1.62), at(0, 0.42, 1.7), at(0.62, 0.42, 1.62), at(0.7, 0.42, 1.42)], 0.042, CHROME, 10, 34);
  k.pipe([at(-0.7, 0.44, -1.42), at(-0.6, 0.44, -1.64), at(0, 0.44, -1.7), at(0.6, 0.44, -1.64), at(0.7, 0.44, -1.42)], 0.042, CHROME, 10, 34);
  k.pipe([at(0, 0.965, 1.02), at(0, 0.94, 1.3), at(0, 0.83, 1.52)], 0.012, CHROME, 6); // the line down the bonnet
  k.soft([0.03, 0.05, 0.1], at(0, 0.985, 1.3), CHROME, undefined, 0.012);
  // wipers, one mirror on the far wing
  for (const x of [-0.3, 0.12]) k.bar(at(x, 1.0, 0.565), at(x + 0.2, 1.2, 0.45), 0.006, BLACK, 5);
  k.bar(at(-0.62, 0.86, 0.62), at(-0.7, 0.98, 0.62), 0.009, CHROME, 6);
  k.soft([0.13, 0.1, 0.035], at(-0.71, 1.02, 0.62), CHROME, undefined, 0.016);
  // the board on the roof, and the foot of the meter
  k.soft([0.74, 0.2, 0.09], at(0, 1.515, 0.14), { c: 0x8e1b15, r: 0.5 }, undefined, 0.03);
  for (const e of [-0.28, 0.28]) k.bar(at(e, 1.38, 0.14), at(e, 1.45, 0.14), 0.015, BLACK, 6);
  return k.build();
}

function decals(city: City): Sign[] {
  const [top, low, ink] = city.vehicle.board;
  const door = (s: 1 | -1): Sign => ({
    w: 0.36, h: 0.13, at: [MX + s * 0.684, 0.56, MZ - 0.45], rot: [0, (s * Math.PI) / 2, 0], glow: 0.04,
    draw: (c, w, h) => letter(c, city.side, w / 2, h * 0.5, w * 0.94, h * 0.62, "#1c4f9a"),
  });
  return [
    {
      w: 0.7, h: 0.165, at: [MX, 1.515, MZ + 0.187], glow: 0.5,
      draw: (c, w, h) => { board(c, w, h, [top, low], ink, 0.4); letter(c, city.board, w / 2, h * 0.56, w * 0.84, h * 0.6, ink); },
    },
    {
      w: 0.36, h: 0.09, at: [MX, 0.4, MZ + 1.752], glow: 0.08,
      draw: (c, w, h) => { board(c, w, h, "#f7c600", "#111", 0.3); letter(c, city.plate, w / 2, h * 0.55, w * 0.86, h * 0.56, "#141414"); },
    },
    door(1), door(-1),
  ];
}

function panes(): THREE.BufferGeometry {
  const k = new Kit(), GLASS = { c: 0xffffff }, at = (x: number, y: number, z: number): V3 => [MX + x, y, MZ + z];
  k.leaf(0.98, 0.32, GLASS, at(0, 1.14, 0.44), [-0.55, 0, 0]);
  k.leaf(0.9, 0.28, GLASS, at(0, 1.15, -0.85), [0.46, Math.PI, 0]);
  return k.build();
}

const carving = () => sculpting(shell, [MX - 0.76, 0.18, MZ - 1.72], [MX + 0.76, 1.5, MZ + 1.72], 0.027);
let clay: THREE.BufferGeometry | null = null;
let pace: () => Promise<void>, carved: Promise<void> | null = null;
/** The body takes the longest. Carve it in the background before the taxi is needed. A second call only sets a new pace. */
export function prepareTaxi(breath: () => Promise<void>): Promise<void> {
  pace = breath;
  return (carved ??= clay ? Promise.resolve() : slowly(carving(), () => pace()).then((g) => { clay ??= g; }));
}

export function makeTaxi(mats: Materials, meter: Meter, signs: Signs): Ride {
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  const cast = (o: THREE.Mesh) => { o.castShadow = o.receiveShadow = true; return o; };
  body.add(cast(new THREE.Mesh((clay ??= now(carving())), mats.paint)));
  const fit = cast(new THREE.Mesh(fittings(), mats.kit));
  body.add(fit);
  const glass = new THREE.Mesh(panes(), mats.glass);
  glass.renderOrder = 4;
  body.add(glass);
  const wheels = new THREE.InstancedMesh(makeWheel(0xd8dade).scale(1.15, R / 0.225, R / 0.225), mats.kit, 4);
  cast(wheels);
  wheels.frustumCulled = false;
  root.add(wheels);
  const charm = new THREE.Group();
  body.add(charm);

  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, "YXZ"), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  const spin = (angle: number, steer: number) => {
    WHEELS.forEach((w, i) => wheels.setMatrixAt(i, m.compose(v.set(...w), q.setFromEuler(e.set(angle, i < 2 ? steer : 0, 0)), one)));
    wheels.instanceMatrix.needsUpdate = true;
  };
  spin(0, 0);
  return {
    root, body, charm, spin,
    gripLeft: new THREE.Vector3(MX - 0.12, 1.03, MZ + 0.31),
    gripRight: new THREE.Vector3(MX - 0.36, 1.03, MZ + 0.31),
    seat: new THREE.Vector3(MX - 0.22, 0.45, MZ - 0.02), // low, so that his face is in the window and not behind the roof
    stand: new THREE.Vector3(0.76, 0.69, 0.12),
    lean: new THREE.Vector3(0.4, 0.87, 0.5),
    lamps: [[MX + 0.53, 0.69, MZ + 1.66], [MX - 0.53, 0.69, MZ + 1.66]],
    shade: [MX, MZ, 0.6, 1.5],
    dress(city) {
      applyLivery(city.vehicle);
      signs.paint(decals(city));
      recolour(fit.geometry, [[SEAT, city.vehicle.seat]]);
      body.add(meter.group, signs.mesh);
      meter.group.position.set(0.33, 1.045, 0.8);
      meter.group.rotation.set(-0.06, 0.5, 0, "YXZ");
    },
  };
}
