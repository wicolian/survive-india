// The corner: two rows of shops, a tea stall, the bus stop for Majestic, lamps, wires, trees, the metro line.
// Everything here stands still, so it is joined into a few meshes and its lamp light is baked per vertex.
import * as THREE from "three/webgpu";
import {
  attribute, cameraProjectionMatrix, cameraViewMatrix, float, positionGeometry, positionLocal, positionWorld, saturate, sin, smoothstep, uv, vec2, vec3, vec4,
} from "three/tsl";
import { Kit, dice, type BakedLamp, type Look, type V3 } from "./kit";
import { FAR_FRONT, FAR_KERB, KERB, PAVE } from "./layout";
import { shared, type Materials, type N } from "./materials";
import { board, letter, paintSigns, type Sign } from "./signs";

const SODIUM = 0xff9a3c, WARM = 0xffc070, TUBE = 0xdfeaff;
const NEAR_FRONT = 4.6;

export interface LampPost { x: number; z: number; arm: number }
export const LAMPS: LampPost[] = [
  { x: FAR_KERB - 0.35, z: 2.5, arm: 1 }, { x: FAR_KERB - 0.35, z: -14.6, arm: 1 }, { x: FAR_KERB - 0.35, z: -24, arm: 1 }, { x: FAR_KERB - 0.35, z: -37, arm: 1 },
  { x: KERB + 0.4, z: -6.5, arm: -1 }, { x: KERB + 0.4, z: -18, arm: -1 }, { x: KERB + 0.4, z: -31, arm: -1 },
];
export const LAMP_H = 4.9;
export const lampHead = (l: LampPost): V3 => [l.x + l.arm * 1.05, LAMP_H, l.z];

export const STALL: V3 = [-7.55, PAVE, -10.4];

interface Shop {
  z: number; w: number; floors: number; wall: number; trim: number;
  sign: string; bg: string | [string, string]; ink: string; shade?: string; lit: number; light: number; goods: number[]; awning?: number;
}

const FAR: Shop[] = [
  { z: 5.4, w: 4.6, floors: 1, wall: 0xd9a066, trim: 0x7a4a2a, sign: "ಕಿರಾಣಿ ಅಂಗಡಿ", bg: "#f2c230", ink: "#a5161a", lit: 0.5, light: WARM, goods: [0xe04a2f, 0xf0c030, 0x3a8f4a, 0xf2ead8], awning: 0x2c6e9b },
  { z: 0.8, w: 4.3, floors: 2, wall: 0x7fb0a8, trim: 0xf0e6cf, sign: "ಟೈಲರ್", bg: "#f5efe0", ink: "#1d3d8f", lit: 0.35, light: TUBE, goods: [0x8c2f5b, 0x2f5b8c, 0xd0a030, 0xe8e0d0] },
  { z: -3.5, w: 4.0, floors: 1, wall: 0xe58f7b, trim: 0xfff0d8, sign: "ಬೆಂಗಳೂರು ಬೇಕರಿ", bg: ["#d8245c", "#8e1038"], ink: "#fff3cf", shade: "#5a0722", lit: 1, light: WARM, goods: [0xf0b860, 0xc87830, 0xfff0d0, 0xe85a70], awning: 0xc8324a },
  { z: -19.2, w: 5.2, floors: 1, wall: 0x5f9a9a, trim: 0xf0e2c4, sign: "ಉಪಾಹಾರ ದರ್ಶಿನಿ", bg: ["#ffd23f", "#f59a12"], ink: "#8e1212", lit: 1.1, light: TUBE, goods: [0xf4f4f0, 0xd0d4d8, 0xe8a040, 0xf4f4f0] },
  { z: -24.4, w: 4.2, floors: 1, wall: 0x9b7fb8, trim: 0xf0e6cf, sign: "ಮೊಬೈಲ್ ರಿಪೇರಿ", bg: "#0a0f24", ink: "#5ff0ff", lit: 1.1, light: TUBE, goods: [0x40c0ff, 0xff50a0, 0xf0f0f0, 0x30d080] },
  { z: -28.6, w: 7.4, floors: 3, wall: 0xc9bfae, trim: 0x6a7f94, sign: "ಸೀರೆ ಅಂಗಡಿ", bg: ["#6a1b7a", "#3a0b48"], ink: "#ffd98a", lit: 1, light: WARM, goods: [0xd02060, 0xf0a020, 0x2080a0, 0x8020a0] },
  { z: -36.0, w: 8.0, floors: 2, wall: 0xb98a6a, trim: 0xe8dcc4, sign: "ಸೈಕಲ್ ಶಾಪ್", bg: "#c22a1a", ink: "#ffffff", lit: 0.6, light: TUBE, goods: [0x404040, 0xc04030, 0x3060a0, 0xd0d0d0] },
];
const NEAR: Shop[] = [
  { z: -4.2, w: 4.4, floors: 1, wall: 0xa9c98a, trim: 0xfaf0d8, sign: "ಹಣ್ಣಿನ ಅಂಗಡಿ", bg: "#fff2cf", ink: "#c2350f", lit: 1, light: WARM, goods: [0xff9a20, 0xffd23f, 0xd03020, 0x6fae3a], awning: 0x2f8f5b },
  { z: -8.6, w: 4.6, floors: 2, wall: 0xe8dcc8, trim: 0x2d6f9e, sign: "ಔಷಧಿ ಅಂಗಡಿ", bg: ["#ffffff", "#dff3e6"], ink: "#0f7a3c", lit: 1.1, light: TUBE, goods: [0xffffff, 0x80d0b0, 0x60a0e0, 0xf0f0f0] },
  { z: -13.2, w: 4.2, floors: 1, wall: 0xc96f4f, trim: 0xf7e2b8, sign: "ಮೈಸೂರು ಕಾಫಿ", bg: ["#5a2c12", "#341504"], ink: "#ffd99a", lit: 1, light: WARM, goods: [0x7a4320, 0xd9a860, 0xf2e6d0, 0x3f2412], awning: 0x7a1f1f },
  { z: -17.4, w: 7.6, floors: 3, wall: 0x9fb7c4, trim: 0xf0e6cf, sign: "ಜಯ ಸ್ವೀಟ್ಸ್", bg: ["#ff7a1a", "#d8480a"], ink: "#fff6d8", shade: "#7a2404", lit: 1, light: WARM, goods: [0xffc040, 0xf08040, 0xfff0c0, 0x80c060] },
  { z: -25.0, w: 12, floors: 2, wall: 0xcfa98a, trim: 0x7a5a48, sign: "ಹೊಸ ಮೈಸೂರು ಟೈಲರ್", bg: "#f5efe0", ink: "#3a1d6a", lit: 0.6, light: TUBE, goods: [0x8c2f5b, 0x2f5b8c, 0xd0a030, 0xe8e0d0] },
];

const FLOOR_H = 3.05;

export interface Corner {
  group: THREE.Group;
  /** Soft light halos. The first `still` belong to lamps, the rest are free for headlights. */
  halos: Halos;
  steam: THREE.Vector3;
  extras: THREE.Object3D[];
}

export interface Halos {
  mesh: THREE.Mesh;
  still: number;
  place: (i: number, x: number, y: number, z: number, size: number, power: number, color?: THREE.Color) => void;
  flush: () => void;
}

export function makeCorner(mats: Materials): Corner {
  const group = new THREE.Group();
  const k = new Kit();
  const leaf = new Kit();
  const signs: Sign[] = [];
  const lamps: BakedLamp[] = [];
  const halo: { p: V3; size: number; c: number; power: number }[] = [];
  const rnd = dice(2026);

  for (const l of LAMPS) {
    const [x, y, z] = lampHead(l);
    lamps.push({ p: [x, y - 0.1, z], c: SODIUM, power: 5.5, reach: 11 });
    halo.push({ p: [x, y - 0.12, z], size: 1.7, c: SODIUM, power: 0.85 }, { p: [x, y - 0.12, z], size: 0.42, c: 0xffe2b0, power: 1.2 });
    const POLE: Look = { c: 0x4a4d52, r: 0.5, m: 0.5 };
    k.cyl(0.05, 0.085, LAMP_H, [l.x, LAMP_H / 2, l.z], POLE, undefined, 10);
    k.cyl(0.13, 0.15, 0.5, [l.x, 0.3, l.z], { c: 0xd8a21c, r: 0.7 }, undefined, 10);
    k.pipe([[l.x, LAMP_H - 0.1, l.z], [l.x + l.arm * 0.25, LAMP_H + 0.16, l.z], [l.x + l.arm * 0.95, LAMP_H + 0.05, l.z]], 0.032, POLE, 6);
    k.soft([0.42, 0.09, 0.17], [x, y - 0.02, z], POLE, [0, 0, -l.arm * 0.12], 0.04);
    k.soft([0.3, 0.03, 0.13], [x, y - 0.075, z], { c: 0xffc27a, r: 0.4, g: 7 }, [0, 0, -l.arm * 0.12], 0.012);
  }

  const row = (shops: Shop[], front: number, dir: 1 | -1) => {
    for (const s of shops) {
      const zc = s.z - s.w / 2, h = s.floors * FLOOR_H + 0.35, deep = 6;
      const X = (d: number) => front + dir * d; // d: metres out of the wall, towards the road
      const wall: Look = { c: s.wall, r: 0.92 }, trim: Look = { c: s.trim, r: 0.85 };
      const open = s.w * 0.78;
      lamps.push({ p: [X(0.7), 2.2, zc], c: s.light, power: 3.4 * s.lit, reach: 5 });
      // ground floor: two side walls, a beam, and a lit room behind the opening
      const side = (s.w - open) / 2;
      for (const e of [-1, 1]) k.box([0.4, 2.5, side], [X(-0.2), PAVE + 1.25, zc + e * (open + side) / 2], wall, undefined, 3);
      k.box([0.4, FLOOR_H - 2.5, s.w], [X(-0.2), PAVE + 2.5 + (FLOOR_H - 2.5) / 2, zc], wall, undefined, 4);
      const room: Look = { c: s.light === TUBE ? 0xc4d2de : 0xf0c890, r: 0.9, g: 0.5 * s.lit };
      k.box([0.1, 2.5, open], [X(-1.7), PAVE + 1.25, zc], room);
      for (const e of [-1, 1]) k.box([1.4, 2.5, 0.05], [X(-1.0), PAVE + 1.25, zc + (e * open) / 2], { ...room, g: 0.32 * s.lit });
      k.box([1.5, 0.05, open], [X(-1.0), PAVE + 2.5, zc], { ...room, g: 0.7 * s.lit });
      k.box([1.5, 0.05, open], [X(-1.0), PAVE + 0.03, zc], { c: 0x6a5a4c, r: 0.7, g: 0.12 * s.lit });
      // shelves full of things
      for (let r = 0; r < 4; r++) {
        const y = PAVE + 0.72 + r * 0.44;
        k.box([0.34, 0.03, open - 0.1], [X(-1.45), y, zc], { c: 0x7a5a3a, r: 0.8, g: 0.15 * s.lit });
        for (let z = -open / 2 + 0.2; z < open / 2 - 0.15; z += 0.17 + rnd() * 0.12) {
          const gh = 0.14 + rnd() * 0.18;
          k.box([0.16, gh, 0.1 + rnd() * 0.06], [X(-1.4), y + gh / 2 + 0.015, zc + z], { c: s.goods[Math.floor(rnd() * s.goods.length)]!, r: 0.6, g: 0.42 * s.lit });
        }
      }
      // counter
      k.soft([0.5, 0.86, open * 0.8], [X(-0.3), PAVE + 0.43, zc - open * 0.08], { c: s.trim, r: 0.5, g: 0.05 }, undefined, 0.03);
      k.soft([0.56, 0.05, open * 0.84], [X(-0.3), PAVE + 0.88, zc - open * 0.08], { c: 0xc8ccd0, r: 0.25, m: 0.4 }, undefined, 0.02);
      for (let i = 0; i < 5; i++) {
        const z = zc - open * 0.08 + (i - 2) * open * 0.15;
        k.cyl(0.085, 0.085, 0.24, [X(-0.25), PAVE + 1.03, z], { c: s.goods[i % s.goods.length]!, r: 0.2, g: 0.2 * s.lit }, undefined, 10);
        k.cyl(0.075, 0.075, 0.05, [X(-0.25), PAVE + 1.17, z], { c: 0xc4342a, r: 0.4 }, undefined, 10);
      }
      // a tube light or bulb in the room
      k.box([0.05, 0.05, open * 0.5], [X(-0.7), PAVE + 2.4, zc], { c: s.light, r: 0.4, g: 4 * s.lit });
      halo.push({ p: [X(0.1), PAVE + 2.1, zc], size: 2.1, c: s.light, power: 0.2 * s.lit });
      // sign
      const sw = s.w * 0.94, sh = 0.82, sy = PAVE + 3.0;
      k.soft([0.14, sh + 0.12, sw + 0.12], [X(0.12), sy, zc], { c: 0x2a2320, r: 0.7 }, undefined, 0.03);
      signs.push({
        w: sw, h: sh, at: [X(0.2), sy, zc], rot: [0, (dir * Math.PI) / 2, 0], glow: 0.5,
        draw: (c, w, hh) => { board(c, w, hh, s.bg, s.ink, 0.8); letter(c, s.sign, w / 2, hh * 0.55, w * 0.84, hh * 0.62, s.ink, s.shade ? { shade: s.shade } : {}); },
      });
      // small lamps that light the sign from above
      for (const e of [-0.3, 0.3]) {
        k.pipe([[X(0.1), sy + 0.5, zc + e * s.w], [X(0.4), sy + 0.66, zc + e * s.w], [X(0.52), sy + 0.52, zc + e * s.w]], 0.014, { c: 0x222222 }, 5);
        k.ball(0.05, [X(0.52), sy + 0.5, zc + e * s.w], { c: 0xffd9a0, r: 0.4, g: 4 }, 1, 8);
      }
      if (s.awning !== undefined) {
        for (let i = 0; i < 10; i++) {
          const aw = (s.w * 0.92) / 10;
          k.box([1.15, 0.03, aw], [X(0.62), PAVE + 2.36, zc - s.w * 0.46 + aw * (i + 0.5)], { c: i % 2 ? 0xf4ead4 : s.awning, r: 0.85 }, [0, 0, -dir * 0.3], 1);
          k.box([0.02, 0.15, aw], [X(1.17), PAVE + 2.12, zc - s.w * 0.46 + aw * (i + 0.5)], { c: i % 2 ? 0xf4ead4 : s.awning, r: 0.85 });
        }
      }
      // body, upper floors
      k.box([deep, h - FLOOR_H - 0.0, s.w], [X(-deep / 2), PAVE + FLOOR_H + (h - FLOOR_H) / 2, zc], wall, undefined, 5);
      k.box([deep - 1.8, FLOOR_H, s.w], [X(-1.8 - (deep - 1.8) / 2), PAVE + FLOOR_H / 2, zc], wall);
      k.box([0.35, 0.12, s.w + 0.1], [X(0.08), PAVE + h, zc], trim);
      k.box([0.3, 0.1, s.w + 0.04], [X(0.12), PAVE + FLOOR_H + 0.52, zc], trim);
      for (let f = 1; f < s.floors; f++) {
        const y = PAVE + f * FLOOR_H + 1.72, count = Math.max(2, Math.round(s.w / 1.9));
        for (let i = 0; i < count; i++) {
          const z = zc + ((i + 0.5) / count - 0.5) * s.w * 0.94;
          const on = rnd() < 0.62;
          k.box([0.1, 1.24, 1.0], [X(0.02), y, z], trim);
          k.box([0.1, 1.08, 0.84], [X(0.045), y, z], on ? { c: rnd() < 0.7 ? 0xffc677 : 0xd6e6ff, r: 0.4, g: 0.9 + rnd() * 0.7 } : { c: 0x26304a, r: 0.12 });
          for (let b = -2; b <= 2; b++) k.box([0.02, 1.1, 0.02], [X(0.11), y, z + b * 0.17], { c: 0x3a3330, r: 0.6 });
          k.box([0.5, 0.06, 1.2], [X(0.22), y + 0.7, z], trim);
          if (rnd() < 0.35) {
            k.soft([0.3, 0.36, 0.62], [X(0.24), y - 0.92, z + 0.1], { c: 0xdcdad2, r: 0.6 }, undefined, 0.03);
            k.cyl(0.13, 0.13, 0.02, [X(0.4), y - 0.92, z + 0.05], { c: 0x3a3a3a, r: 0.7 }, [0, 0, Math.PI / 2], 14);
          }
        }
        if (f === 1 && s.w > 4.2) { // washing on a line
          const y2 = y - 0.55;
          for (let i = 0; i < 5; i++) k.box([0.02, 0.36 + rnd() * 0.25, 0.3], [X(0.62), y2 - 0.2, zc - 0.9 + i * 0.38], { c: [0xd04a3a, 0xf4ead4, 0x3a78b0, 0xe8b030, 0x7a3a8a][i]!, r: 0.95 }, [0, 0, 0.05 * (i - 2)]);
          k.bar([X(0.62), y2, zc - 1.2], [X(0.62), y2, zc + 1.0], 0.008, { c: 0x222222 }, 4);
        }
      }
      // roof life: a black water tank, a dish, rods left for the floor that will come one day
      if (rnd() < 0.8) {
        const z = zc + (rnd() - 0.5) * s.w * 0.4;
        k.cyl(0.5, 0.52, 0.86, [X(-1.5), PAVE + h + 0.62, z], { c: 0x15161a, r: 0.45 }, undefined, 18);
        k.cyl(0.2, 0.5, 0.18, [X(-1.5), PAVE + h + 1.13, z], { c: 0x15161a, r: 0.45 }, undefined, 18);
        k.box([1, 0.18, 1], [X(-1.5), PAVE + h + 0.1, z], trim);
      }
      for (let i = 0; i < 4; i++) k.bar([X(-0.2), PAVE + h, zc + (i % 2 ? 1 : -1) * s.w * 0.44 + (i > 1 ? 0.12 : 0)], [X(-0.2), PAVE + h + 0.5 + rnd() * 0.3, zc + (i % 2 ? 1 : -1) * s.w * 0.44 + (i > 1 ? 0.12 : 0)], 0.012, { c: 0x6a3a26, r: 0.9 }, 4);
      k.pipe([[X(0.06), PAVE + 0.1, zc + s.w * 0.48], [X(0.06), PAVE + h, zc + s.w * 0.48]], 0.035, { c: 0xb8b2a4, r: 0.6 }, 6);
    }
  };
  row(FAR, FAR_FRONT, 1);
  row(NEAR, NEAR_FRONT, -1);

  // ---- the garden wall between the shops: a quiet place behind the driver, with sky over it
  {
    const from = -7.5, to = -19.2, len = from - to, zc = (from + to) / 2, x = FAR_FRONT - 0.1;
    k.box([0.24, 1.9, len], [x, PAVE + 0.95, zc], { c: 0xe9d3a6, r: 0.95 }, undefined, 14);
    k.box([0.26, 0.42, len], [x, PAVE + 0.21, zc], { c: 0x8a4a32, r: 0.95 }, undefined, 14);
    k.box([0.4, 0.09, len], [x, PAVE + 1.94, zc], { c: 0xa7583a, r: 0.9 }, undefined, 8);
    for (let i = 0; i <= 4; i++) {
      const z = from - 0.2 - (i / 4) * (len - 0.4);
      k.soft([0.42, 2.2, 0.42], [x, PAVE + 1.1, z], { c: 0xdfc493, r: 0.95 }, undefined, 0.03);
      k.soft([0.52, 0.1, 0.52], [x, PAVE + 2.22, z], { c: 0xa7583a, r: 0.9 }, undefined, 0.03);
      k.ball(0.15, [x, PAVE + 2.4, z], { c: 0xe9d3a6, r: 0.9 }, 1, 12);
    }
    // bougainvillea falls over it
    for (const [z, wide] of [[-8.6, 1.3], [-13.7, 1.7], [-17.2, 1.1]] as const)
      for (let i = 0; i < 260 * wide; i++) {
        const u = (rnd() + rnd() + rnd()) / 1.5 - 1, drop = rnd() ** 1.6;
        const p: V3 = [x + 0.12 + rnd() * 0.34 * (1 - drop * 0.4), PAVE + 2.25 + (0.35 - Math.abs(u) * 0.3) * rnd() - drop * (1.25 - Math.abs(u)), z + u * wide];
        blade(leaf, p, 0.17, rnd, rnd() < 0.62 ? 0xd8246e : 0x3f7a34);
      }
  }

  // ---- blocks of flats behind, only light in windows
  const flats: [number, number, number, number, number][] = [
    [-19, 9, 9, 8, 0x8a6f7d], [-20, -1.5, 7, 6.2, 0x7d7394], [-19, -47, 8, 6.2, 0x7a6788], [-17, -52, 14, 9, 0x6a5876],
    [16, -14, 10, 9, 0x7a6f8a], [17, -30, 14, 12, 0x6e6484], [14, -50, 16, 8, 0x6a5876], [-4, -88, 18, 7.5, 0x74566e], [6, -84, 12, 10, 0x6b5270],
  ];
  for (const [x, z, w, h, c] of flats) {
    k.box([6, h, w], [x, h / 2, z], { c, r: 0.95 });
    const face = x < 0 && x > -10 ? 0 : x < 0 ? 1 : -1;
    for (let y = 1.6; y < h - 0.6; y += 1.35)
      for (let d = -w / 2 + 0.7; d < w / 2 - 0.4; d += 1.25) {
        if (rnd() > 0.5) continue;
        const look: Look = { c: rnd() < 0.7 ? 0xffb765 : 0xcfe0ff, g: 0.6 + rnd() * 0.9 };
        if (face) k.box([0.04, 0.62, 0.5], [x + face * 3.02, y, z + d], look);
        else k.box([0.5, 0.62, 0.04], [x + (d / w) * 6, y, z + w / 2 + 0.02], look);
      }
  }

  // ---- the metro line on its pillars
  for (let z = 14; z > -80; z -= 11) {
    k.cyl(0.62, 0.7, 4.6, [-26, 2.3, z], { c: 0xb8b0a8, r: 0.9 }, undefined, 14);
    k.box([4.2, 0.7, 1.5], [-26, 4.55, z], { c: 0xb8b0a8, r: 0.9 });
  }
  k.box([4.8, 0.75, 110], [-26, 5.25, -32], { c: 0xc4bcb2, r: 0.9 });
  for (const s of [-1, 1]) k.box([0.14, 0.55, 110], [-26 + s * 2.35, 5.85, -32], { c: 0xd0c8bc, r: 0.9 });

  // ---- kerbs, black and yellow
  for (let i = 0; i < 74; i++) {
    const z = 10 - i * 0.92;
    const c = i % 2 ? 0x1b1a19 : 0xe9b21c;
    k.soft([0.17, 0.2, 0.9], [KERB + 0.085, 0.02, z], { c, r: 0.7 }, undefined, 0.03, 1);
    k.soft([0.17, 0.2, 0.9], [FAR_KERB - 0.085, 0.02, z], { c, r: 0.7 }, undefined, 0.03, 1);
  }

  // ---- bus stop
  {
    const x = FAR_KERB - 0.55, z = -5.7;
    const POST: Look = { c: 0x1d4f9c, r: 0.45, m: 0.2 };
    k.cyl(0.05, 0.05, 4.0, [x, 2.0, z], POST, undefined, 10);
    k.soft([1.62, 1.02, 0.1], [x + 0.36, 3.75, z], { c: 0x0d2a5c, r: 0.5 }, [0, 0.72, 0], 0.05);
    signs.push({
      w: 1.53, h: 0.92, at: [x + 0.36 + Math.sin(0.72) * 0.056, 3.75, z + Math.cos(0.72) * 0.056], rot: [0, 0.72, 0], glow: 0.42,
      draw: (c, w, h) => {
        c.fillStyle = "#134aa0";
        c.fillRect(0, 0, w, h);
        c.fillStyle = "#ffffff";
        c.fillRect(0, h * 0.7, w, h * 0.3);
        // a bus, drawn with six boxes
        const s = h * 0.0052, bx = w * 0.12, by = h * 0.14;
        c.fillStyle = "#ffffff";
        c.beginPath();
        c.roundRect(bx - 20 * s, by, 44 * s, 56 * s, 7 * s);
        c.fill();
        c.fillStyle = "#134aa0";
        c.fillRect(bx - 14 * s, by + 9 * s, 32 * s, 20 * s);
        c.fillStyle = "#ffcf3a";
        c.fillRect(bx - 14 * s, by + 38 * s, 8 * s, 7 * s);
        c.fillRect(bx + 10 * s, by + 38 * s, 8 * s, 7 * s);
        c.fillStyle = "#ffffff";
        c.fillRect(bx - 14 * s, by + 56 * s, 9 * s, 7 * s);
        c.fillRect(bx + 9 * s, by + 56 * s, 9 * s, 7 * s);
        letter(c, "ಮೆಜೆಸ್ಟಿಕ್", w * 0.6, h * 0.36, w * 0.68, h * 0.4, "#ffffff");
        letter(c, "MAJESTIC", w * 0.5, h * 0.865, w * 0.7, h * 0.21, "#0d2a5c");
      },
    });
    // shelter and bench
    const sx = FAR_KERB - 1.6;
    for (const e of [-1.3, 1.3]) k.cyl(0.04, 0.04, 2.3, [sx - 0.5, 1.2, z + 1.9 + e], { c: 0x8a9098, r: 0.35, m: 0.7 }, undefined, 8);
    k.soft([1.5, 0.08, 3.1], [sx, 2.38, z + 1.9], { c: 0x1d6f4c, r: 0.5 }, [0, 0, 0.06], 0.03);
    k.soft([0.4, 0.05, 2.4], [sx - 0.3, 0.55, z + 1.9], { c: 0x9aa0a8, r: 0.3, m: 0.7 }, undefined, 0.02);
    signs.push({ w: 2.6, h: 0.3, at: [sx + 0.77, 2.42, z + 1.9], rot: [0, Math.PI / 2, 0], glow: 0.5, draw: (c, w, h) => { board(c, w, h, "#0f4f36", "#0f4f36", 0.2); letter(c, "ಬಸ್ ನಿಲ್ದಾಣ", w / 2, h * 0.56, w * 0.8, h * 0.74, "#fff7d8"); } });
  }

  const steam = tea(k, signs, lamps, halo);

  // ---- a sleeping street dog and a few things on the pavement
  dog(k, [2.7, PAVE, -2.6]);
  for (const [x, z, s] of [[-7.1, -7.8, 1], [-7.0, -20.5, 1.2], [3.6, -3.1, 1]] as const) {
    k.lathe([[0.2, 0], [0.26, 0.05], [0.24, 0.38], [0.28, 0.42]], [x, PAVE, z], { c: 0xb5603a, r: 0.9 }, 14, undefined, s);
    for (let i = 0; i < 46; i++) blade(leaf, [x + (rnd() - 0.5) * 0.5 * s, PAVE + 0.5 * s + rnd() * 0.5 * s, z + (rnd() - 0.5) * 0.5 * s], 0.16 * s, rnd, 0x3f7a34);
  }

  // ---- trees
  tree(k, leaf, [-8.0, PAVE, -20.6], 5.4, 2.4, rnd);
  tree(k, leaf, [3.4, PAVE, -15.5], 5.6, 2.8, rnd);
  tree(k, leaf, [-8.0, PAVE, 6.6], 5.2, 2.4, rnd);
  palm(k, leaf, [-12.6, 0, -9.2], 5.6, -0.4, rnd);
  palm(k, leaf, [-13.4, 0, -14.4], 6.8, 0.5, rnd);
  palm(k, leaf, [-14, 0, -4.8], 7.0, 0.3, rnd);
  palm(k, leaf, [8.5, 0, -2], 8.2, -0.5, rnd);

  // ---- wires, the other sky of the city
  const wire: Look = { c: 0x0c0c10, r: 0.9 };
  const pole = (x: number, z: number) => {
    k.cyl(0.07, 0.1, 6.2, [x, 3.1, z], { c: 0x6c655e, r: 0.95 }, undefined, 8);
    k.box([1.3, 0.08, 0.08], [x, 5.8, z], { c: 0x5a4a3c, r: 0.9 });
    for (const e of [-0.5, 0, 0.5]) k.cyl(0.03, 0.045, 0.13, [x + e, 5.9, z], { c: 0xe8e2d4, r: 0.3 }, undefined, 6);
  };
  const poles = [8, -2.4, -18.6, -27.4, -38];
  for (const z of poles) pole(FAR_KERB - 0.9, z);
  k.soft([0.5, 0.75, 0.4], [FAR_KERB - 0.9, 4.6, -18.6], { c: 0x7c8488, r: 0.5 }, undefined, 0.05);
  for (let i = 0; i < poles.length - 1; i++)
    for (const e of [-0.5, 0, 0.5]) {
      const a = poles[i]!, b = poles[i + 1]!, x = FAR_KERB - 0.9 + e, sag = 0.35 + rnd() * 0.3;
      k.pipe([[x, 5.95, a], [x, 5.95 - sag * 0.75, a + (b - a) * 0.25], [x, 5.95 - sag, (a + b) / 2], [x, 5.95 - sag * 0.75, a + (b - a) * 0.75], [x, 5.95, b]], 0.014, wire, 4, 12);
    }
  for (const [z1, z2] of [[-2.4, -6.6], [-18.6, -21.4], [-27.4, -31]] as const)
    k.pipe([[FAR_KERB - 0.9, 5.8, z1], [-2.5, 4.9, (z1 + z2) / 2], [NEAR_FRONT, 5.4, z2]], 0.013, wire, 4, 18);

  // ---- a string of bulbs over the road
  const strings: [V3, V3, number][] = [[[FAR_FRONT + 0.3, 4.4, -7.4], [NEAR_FRONT, 4.6, -5.2], 1.0], [[FAR_FRONT + 0.3, 4.4, -15.6], [NEAR_FRONT, 4.6, -13], 1.0], [[FAR_FRONT + 0.3, 4.4, -24], [NEAR_FRONT, 4.8, -22], 1.0]];
  for (const [a, b, sag] of strings) {
    const at = (u: number): V3 => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u - sag * 4 * u * (1 - u), a[2] + (b[2] - a[2]) * u];
    k.pipe([at(0), at(0.2), at(0.4), at(0.6), at(0.8), at(1)], 0.01, wire, 4, 24);
    for (let i = 1; i < 26; i++) {
      const p = at(i / 26);
      const c = [0xffd27a, 0xff9a4a, 0xffe9b8][i % 3]!;
      k.ball(0.045, [p[0], p[1] - 0.06, p[2]], { c, r: 0.4, g: 4.5 }, [1, 1.3, 1], 6);
      if (i % 2) halo.push({ p: [p[0], p[1] - 0.06, p[2]], size: 0.3, c, power: 0.5 });
    }
  }

  const street = new THREE.Mesh(k.build(lamps), mats.kit);
  street.frustumCulled = false;
  street.matrixAutoUpdate = false;
  group.add(street);

  const green = mats.kitLike({ side: THREE.DoubleSide });
  green.positionNode = positionLocal.add(vec3(1, 0.2, 0.6).mul((sin((shared.time as N).mul(1.1).add(positionWorld.x.mul(0.8)).add(positionWorld.z.mul(0.5))) as N).mul(positionLocal.y.sub(1).max(0)).mul(0.012))) as N;
  const leaves = new THREE.Mesh(leaf.build(lamps), green);
  leaves.frustumCulled = false;
  group.add(leaves);

  const painted = paintSigns(signs, (s) => (s.w > 2.7 ? 128 : s.h > 0.9 ? 380 : 170));
  group.add(painted.mesh);

  const halos = makeHalos(halo, 40);
  group.add(halos.mesh);
  return { group, halos, steam, extras: [leaves, painted.mesh] };
}

function tea(k: Kit, signs: Sign[], lamps: BakedLamp[], halo: { p: V3; size: number; c: number; power: number }[]): THREE.Vector3 {
  const [x, y0, z] = STALL;
  const WOOD: Look = { c: 0x8a5a34, r: 0.8 }, TEAL: Look = { c: 0x1c7f86, r: 0.55 }, STEEL: Look = { c: 0xc8ccd0, r: 0.25, m: 0.7, g: 0.05 };
  lamps.push({ p: [x + 0.4, y0 + 2.0, z], c: 0xffc477, power: 6, reach: 5 });
  halo.push({ p: [x + 0.55, y0 + 2.0, z], size: 1.5, c: 0xffb765, power: 0.55 }, { p: [x + 0.55, y0 + 2.05, z - 0.5], size: 0.4, c: 0xffe6c0, power: 0.9 }, { p: [x + 0.55, y0 + 2.05, z + 0.5], size: 0.4, c: 0xffe6c0, power: 0.9 });
  k.soft([0.95, 0.72, 2.3], [x, y0 + 0.62, z], TEAL, undefined, 0.03);
  for (let i = 0; i < 6; i++) k.soft([0.02, 0.5, 0.28], [x + 0.485, y0 + 0.62, z - 0.95 + i * 0.38], { c: i % 2 ? 0xf2c230 : 0xd8452e, r: 0.6 }, undefined, 0.008);
  k.soft([1.1, 0.06, 2.5], [x, y0 + 1.0, z], STEEL, undefined, 0.02);
  for (const e of [-1, 1]) {
    k.cyl(0.24, 0.24, 0.08, [x + e * 0.2, y0 + 0.24, z + e * 0.85], { c: 0x1a1a1a, r: 0.9 }, [0, 0, Math.PI / 2], 18);
    for (const f of [-0.45, 0.45]) k.bar([x + f, y0 + 1, z + e * 1.18], [x + f, y0 + 2.42, z + e * 1.18], 0.025, WOOD, 6);
  }
  // canopy: striped cloth
  for (let i = 0; i < 9; i++) {
    const w = 2.7 / 9, zz = z - 1.35 + w * (i + 0.5);
    k.box([1.7, 0.03, w], [x + 0.15, y0 + 2.52 - 0.0, zz], { c: i % 2 ? 0xf4ead4 : 0xd8452e, r: 0.9, g: 0.12 }, [0, 0, -0.16]);
    k.box([0.02, 0.2, w], [x + 1.0, y0 + 2.29, zz], { c: i % 2 ? 0xf4ead4 : 0xd8452e, r: 0.9, g: 0.12 });
  }
  signs.push({
    w: 2.62, h: 0.62, at: [x + 0.62, y0 + 3.0, z], rot: [0, Math.PI / 2 - 0.35, 0], glow: 0.75,
    draw: (c, w, h) => { board(c, w, h, ["#fff3cf", "#ffdf94"], "#c2260f", 0.6); letter(c, "ಶ್ರೀ ಮಂಜುನಾಥ ಟೀ ಸ್ಟಾಲ್", w / 2, h * 0.55, w * 0.88, h * 0.56, "#c2260f", { shade: "#f0b060" }); },
  });
  for (const e of [-0.9, 0.9]) k.bar([x + 0.45, y0 + 2.4, z + e], [x + 0.5, y0 + 2.75, z + e], 0.02, WOOD, 5);
  // stove, kettle, glasses, jars, bananas
  k.soft([0.4, 0.12, 0.8], [x + 0.05, y0 + 1.09, z + 0.55], { c: 0x2a2a2c, r: 0.5 }, undefined, 0.02);
  k.lathe([[0.0, 0], [0.2, 0], [0.23, 0.08], [0.2, 0.26], [0.21, 0.28]], [x + 0.05, y0 + 1.16, z + 0.72], STEEL, 18);
  k.cyl(0.19, 0.19, 0.02, [x + 0.05, y0 + 1.4, z + 0.72], { c: 0x9a5a2c, r: 0.3, g: 0.15 }, undefined, 16);
  k.lathe([[0, 0], [0.13, 0], [0.16, 0.08], [0.1, 0.2], [0.04, 0.24], [0, 0.25]], [x + 0.05, y0 + 1.16, z + 0.32], { c: 0xd9a63a, r: 0.25, m: 0.8 }, 16);
  for (const e of [0.32, 0.72]) k.cyl(0.09, 0.05, 0.04, [x + 0.05, y0 + 1.15, z + e], { c: 0x3a8cff, r: 0.5, g: 3 }, undefined, 10);
  for (let i = 0; i < 10; i++) k.cyl(0.03, 0.024, 0.075, [x + 0.38 - (i % 2) * 0.09, y0 + 1.07, z + 0.02 - i * 0.052], { c: i % 3 ? 0xc07a3c : 0xe8e2d4, r: 0.15, g: 0.2 }, undefined, 8);
  for (let i = 0; i < 4; i++) {
    k.cyl(0.1, 0.1, 0.26, [x + 0.1, y0 + 1.16, z - 0.55 - i * 0.17], { c: [0xe0a050, 0xf0d090, 0xb06030, 0xf4e6c8][i]!, r: 0.2, g: 0.25 }, undefined, 12);
    k.cyl(0.085, 0.085, 0.05, [x + 0.1, y0 + 1.31, z - 0.55 - i * 0.17], { c: 0xc4342a, r: 0.4 }, undefined, 12);
  }
  for (let i = 0; i < 9; i++) k.put(new THREE.CapsuleGeometry(0.022, 0.12, 3, 6), { c: 0xf5cf3a, r: 0.6, g: 0.15 }, [x + 0.62 + Math.sin(i * 2.1) * 0.045, y0 + 2.08 - i * 0.022, z - 1.0 + Math.cos(i * 2.1) * 0.045], [Math.cos(i * 2.1) * 0.6, 0, -Math.sin(i * 2.1) * 0.6]);
  for (const e of [-0.5, 0.5]) k.ball(0.06, [x + 0.55, y0 + 2.05, z + e], { c: 0xffe2ae, r: 0.4, g: 7 }, [1, 1.25, 1], 10);
  // the man who makes the tea, two who drink it
  figure(k, [x - 0.55, y0, z + 0.3], 1.35, 0xf4ead4, 0x5a5f70, 0.9);
  figure(k, [x + 1.15, y0, z - 0.75], -1.9, 0x3a78b0, 0x3a3a44, 1);
  figure(k, [x + 0.9, y0, z - 1.55], -1.1, 0xe0a83a, 0x2f3a5a, 0.96);
  return new THREE.Vector3(x + 0.05, y0 + 1.45, z + 0.72);
}

/** A simple person. Good from 8 metres and more. Holds a glass of tea. */
export function figure(k: Kit, p: V3, turn: number, shirt: number, trousers: number, s = 1, skin = 0x8f5636, sari = false): void {
  const c = Math.cos(turn), n = Math.sin(turn);
  const at = (x: number, y: number, z: number): V3 => [p[0] + (x * c + z * n) * s, p[1] + y * s, p[2] + (-x * n + z * c) * s];
  const S: Look = { c: skin, r: 0.7 }, T: Look = { c: trousers, r: 0.9 }, C: Look = { c: shirt, r: 0.9 };
  if (sari) {
    k.lathe([[0.2, 0], [0.19, 0.3], [0.15, 0.75], [0.14, 0.95]], at(0, 0.03, 0), T, 12, [0, turn, 0], s);
    k.bar(at(-0.13, 1.36, 0.03), at(0.12, 0.92, 0.1), 0.075 * s, T, 8);
  } else for (const e of [-1, 1]) {
    k.bar(at(e * 0.085, 0.86, 0), at(e * 0.1, 0.12, 0.01), 0.07 * s, T, 8);
    k.put(new THREE.CapsuleGeometry(0.045 * s, 0.12 * s, 3, 8), { c: 0x231a14, r: 0.8 }, at(e * 0.1, 0.045, 0.05), [Math.PI / 2, 0, 0]);
  }
  k.put(new THREE.CapsuleGeometry(0.155 * s, 0.34 * s, 5, 12), C, at(0, 1.14, 0), [0, turn, 0], [1.12, 1, 0.78]);
  k.bar(at(0.2, 1.33, 0), at(0.25, 1.06, 0.08), 0.05 * s, C, 7);
  k.bar(at(0.25, 1.06, 0.08), at(0.12, 1.16, 0.27), 0.037 * s, S, 7);
  k.bar(at(-0.2, 1.33, 0), at(-0.25, 1.04, 0.0), 0.05 * s, C, 7);
  k.bar(at(-0.25, 1.04, 0.0), at(-0.22, 0.8, 0.06), 0.037 * s, S, 7);
  k.cyl(0.022 * s, 0.018 * s, 0.07 * s, at(0.11, 1.21, 0.29), { c: 0xb8743a, r: 0.2 }, undefined, 8);
  k.bar(at(0, 1.4, 0), at(0, 1.5, 0.01), 0.055 * s, S, 8);
  k.ball(0.125 * s, at(0, 1.62, 0.01), S, [0.92, 1.08, 1], 12);
  k.ball(0.132 * s, at(0, 1.655, -0.022), { c: 0x14100d, r: 0.6 }, [0.98, 1, 1], 12);
}

function dog(k: Kit, p: V3): void {
  const F: Look = { c: 0xc08a50, r: 0.95 }, D: Look = { c: 0x8a5a30, r: 0.95 };
  k.ball(0.2, [p[0], p[1] + 0.12, p[2]], F, [1.35, 0.68, 1.05], 16);
  k.ball(0.12, [p[0] + 0.26, p[1] + 0.12, p[2] + 0.1], F, [1, 0.8, 1], 14);
  k.ball(0.095, [p[0] + 0.24, p[1] + 0.1, p[2] + 0.25], F, [0.95, 0.85, 1], 14);
  k.ball(0.05, [p[0] + 0.19, p[1] + 0.075, p[2] + 0.33], D, [1, 0.8, 1.3], 10);
  k.ball(0.018, [p[0] + 0.17, p[1] + 0.085, p[2] + 0.385], { c: 0x111111, r: 0.3 }, 1, 8);
  for (const e of [-1, 1]) k.put(new THREE.ConeGeometry(0.035, 0.09, 6), D, [p[0] + 0.25 + e * 0.055, p[1] + 0.19, p[2] + 0.22], [0.5, 0, e * -0.6]);
  k.pipe([[p[0] - 0.26, p[1] + 0.08, p[2] - 0.05], [p[0] - 0.2, p[1] + 0.06, p[2] + 0.22], [p[0], p[1] + 0.05, p[2] + 0.3]], 0.028, D, 6);
}

function blade(k: Kit, p: V3, size: number, rnd: () => number, c: number): void {
  const shade = 0.7 + rnd() * 0.5;
  const col = new THREE.Color(c).multiplyScalar(shade);
  k.put(new THREE.PlaneGeometry(size, size * 0.55), { c: col.getHex(), r: 0.8 }, p, [rnd() * 6.3, rnd() * 6.3, rnd() * 6.3]);
}

function tree(k: Kit, leaf: Kit, p: V3, h: number, r: number, rnd: () => number): void {
  const bark: Look = { c: 0x5a4334, r: 0.95 };
  k.pipe([[p[0], p[1], p[2]], [p[0] + 0.1, p[1] + h * 0.3, p[2] - 0.05], [p[0] - 0.05, p[1] + h * 0.6, p[2] + 0.1]], 0.17, bark, 8);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * 6.28 + rnd();
    k.pipe([[p[0], p[1] + h * (0.45 + rnd() * 0.12), p[2]], [p[0] + Math.cos(a) * r * 0.4, p[1] + h * 0.7, p[2] + Math.sin(a) * r * 0.4], [p[0] + Math.cos(a) * r * 0.75, p[1] + h * 0.86, p[2] + Math.sin(a) * r * 0.75]], 0.06, bark, 5);
  }
  for (let i = 0; i < 1500; i++) {
    const a = rnd() * 6.283, u = Math.sqrt(rnd()) * r, lump = 0.55 + 0.45 * Math.sin(a * 5 + p[2]) * Math.sin(u * 3);
    const y = p[1] + h * 0.84 + (rnd() - 0.42) * h * 0.36 * Math.sqrt(Math.max(0, 1 - (u / r) ** 2)) * lump * 1.5;
    blade(leaf, [p[0] + Math.cos(a) * u, y, p[2] + Math.sin(a) * u], 0.3, rnd, 0x35602c);
  }
}

function palm(k: Kit, leaf: Kit, p: V3, h: number, bend: number, rnd: () => number): void {
  const top: V3 = [p[0] + bend * 1.3, p[1] + h, p[2] + bend * 0.5];
  k.pipe([p, [p[0] + bend * 0.2, p[1] + h * 0.4, p[2]], [p[0] + bend * 0.7, p[1] + h * 0.75, p[2] + bend * 0.2], top], 0.12, { c: 0x6a5644, r: 0.95 }, 8);
  for (let i = 0; i < 6; i++) k.ball(0.13, [top[0] + Math.cos(i) * 0.2, top[1] - 0.15, top[2] + Math.sin(i) * 0.2], { c: 0x6f8a2c, r: 0.7 }, 1, 8);
  const count = 15;
  for (let f = 0; f < count; f++) {
    const a = (f / count) * 6.283 + rnd() * 0.3, lift = 0.35 + rnd() * 0.75, len = 2.3 + rnd() * 0.5;
    const dx = Math.cos(a), dz = Math.sin(a);
    for (let j = 1; j <= 16; j++) {
      const t = j / 16;
      const q: V3 = [top[0] + dx * len * t * (1 - 0.18 * t), top[1] + lift * Math.sin(t * 2.2) - 1.5 * t * t, top[2] + dz * len * t * (1 - 0.18 * t)];
      const wide = 0.62 * Math.sin(Math.PI * (0.12 + t * 0.84));
      for (const s of [-1, 1]) {
        const col = new THREE.Color(0x3c6b2a).multiplyScalar(0.7 + rnd() * 0.5).getHex();
        leaf.put(new THREE.PlaneGeometry(wide, 0.13), { c: col, r: 0.7 }, [q[0] - dz * s * wide * 0.42, q[1] - wide * 0.2, q[2] + dx * s * wide * 0.42], [0, -a + Math.PI / 2 + s * 0.35, s * -0.45], 1);
      }
    }
  }
}

/** Soft round lights that always face the camera. One draw call for every lamp in the street. */
function makeHalos(still: { p: V3; size: number; c: number; power: number }[], free: number): Halos {
  const n = still.length + free;
  const place = new Float32Array(n * 4), tint = new Float32Array(n * 4);
  const c = new THREE.Color();
  still.forEach((h, i) => {
    place.set([...h.p, h.size], i * 4);
    c.set(h.c);
    tint.set([c.r, c.g, c.b, h.power], i * 4);
  });
  const geo = new THREE.InstancedBufferGeometry();
  const quad = new THREE.PlaneGeometry(2, 2);
  geo.setIndex(quad.index);
  geo.setAttribute("position", quad.getAttribute("position"));
  geo.setAttribute("uv", quad.getAttribute("uv"));
  const placeA = new THREE.InstancedBufferAttribute(place, 4), tintA = new THREE.InstancedBufferAttribute(tint, 4);
  placeA.setUsage(THREE.DynamicDrawUsage);
  tintA.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute("place", placeA);
  geo.setAttribute("tint", tintA);
  geo.instanceCount = n;
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  const pl: N = attribute("place", "vec4"), ti: N = attribute("tint", "vec4");
  const view: N = cameraViewMatrix.mul(vec4(pl.xyz, 1));
  // pulled a little towards the eye, so a halo is not cut by its own lamp
  m.vertexNode = cameraProjectionMatrix.mul(vec4(view.xy.add(positionGeometry.xy.mul(pl.w)), view.z.add(0.25), 1));
  const d: N = uv().sub(vec2(0.5, 0.5)).length().mul(2);
  const fall: N = saturate(float(1).sub(d));
  m.colorNode = ti.rgb.mul(fall.pow(3.4).mul(0.3).add(smoothstep(0.7, 1, fall).mul(0.35))).mul(ti.a).mul(shared.glow);
  const mesh = new THREE.Mesh(geo, m);
  mesh.frustumCulled = false;
  mesh.renderOrder = 5;
  return {
    mesh,
    still: still.length,
    place(i, x, y, z, size, power, color) {
      const j = (still.length + i) * 4;
      place[j] = x; place[j + 1] = y; place[j + 2] = z; place[j + 3] = size;
      if (color) { tint[j] = color.r; tint[j + 1] = color.g; tint[j + 2] = color.b; }
      tint[j + 3] = power;
    },
    flush() { placeA.needsUpdate = true; tintA.needsUpdate = true; },
  };
}
