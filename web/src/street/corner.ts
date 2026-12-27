// The corner: two rows of shops, a tea stall, the bus stop for Majestic, lamps, wires, trees, the metro line.
// Everything here stands still, so it is joined into a few meshes and its lamp light is baked per vertex.
import * as THREE from "three/webgpu";
import {
  attribute, cameraProjectionMatrix, cameraViewMatrix, float, positionGeometry, positionLocal, positionWorld, saturate, sin, smoothstep, uv, vec2, vec3, vec4,
} from "three/tsl";
import { CITIES, type City } from "./cities";
import { Kit, dice, type BakedLamp, type Look, type V3 } from "./kit";
import { scenery } from "./day";
import type { StreetLook } from "./api";
import { FAR_FRONT, FAR_KERB, KERB, PAVE } from "./layout";
import { shared, type Materials, type N } from "./materials";
import { makeLandmark } from "./landmark";
import { board, letter, makeSigns, useScript, type Sign } from "./signs";

const SODIUM = 0xff9a3c, WARM = 0xffc070, TUBE = 0xdfeaff, SHUTTER = 0x2f6b4a;
const NEAR_FRONT = 4.6;

export interface LampPost { x: number; z: number; arm: number }
export const LAMPS: LampPost[] = [
  { x: FAR_KERB - 0.35, z: 2.5, arm: 1 }, { x: FAR_KERB - 0.35, z: -14.6, arm: 1 }, { x: FAR_KERB - 0.35, z: -24, arm: 1 }, { x: FAR_KERB - 0.35, z: -37, arm: 1 },
  { x: KERB + 0.4, z: -6.5, arm: -1 }, { x: KERB + 0.4, z: -18, arm: -1 }, { x: KERB + 0.4, z: -31, arm: -1 },
];
export const LAMP_H = 4.9;
export const lampHead = (l: LampPost): V3 => [l.x + l.arm * 1.05, LAMP_H, l.z];

export const STALL: V3 = [-7.55, PAVE, -10.4];

type Board = { bg: string | [string, string]; ink: string; shade?: string };
interface Slot { z: number; w: number; floors: number; trim: number; board: Board; lit: number; light: number; goods: number[]; awning?: number }
interface Shop extends Slot { wall: number; sign: string }

const FAR: Slot[] = [
  { z: 5.4, w: 4.6, floors: 1, trim: 0x7a4a2a, board: { bg: "#f2c230", ink: "#a5161a" }, lit: 0.5, light: WARM, goods: [0xe04a2f, 0xf0c030, 0x3a8f4a, 0xf2ead8], awning: 0x2c6e9b },
  { z: 0.8, w: 4.3, floors: 2, trim: 0xf0e6cf, board: { bg: "#f5efe0", ink: "#1d3d8f" }, lit: 0.35, light: TUBE, goods: [0x8c2f5b, 0x2f5b8c, 0xd0a030, 0xe8e0d0] },
  { z: -3.5, w: 4.0, floors: 1, trim: 0xfff0d8, board: { bg: ["#d8245c", "#8e1038"], ink: "#fff3cf", shade: "#5a0722" }, lit: 1, light: WARM, goods: [0xf0b860, 0xc87830, 0xfff0d0, 0xe85a70], awning: 0xc8324a },
  { z: -19.2, w: 5.2, floors: 1, trim: 0xf0e2c4, board: { bg: ["#ffd23f", "#f59a12"], ink: "#8e1212" }, lit: 1.1, light: TUBE, goods: [0xf4f4f0, 0xd0d4d8, 0xe8a040, 0xf4f4f0] },
  { z: -24.4, w: 4.2, floors: 1, trim: 0xf0e6cf, board: { bg: "#0a0f24", ink: "#5ff0ff" }, lit: 1.1, light: TUBE, goods: [0x40c0ff, 0xff50a0, 0xf0f0f0, 0x30d080] },
  { z: -28.6, w: 7.4, floors: 3, trim: 0x6a7f94, board: { bg: ["#6a1b7a", "#3a0b48"], ink: "#ffd98a" }, lit: 1, light: WARM, goods: [0xd02060, 0xf0a020, 0x2080a0, 0x8020a0] },
  { z: -36.0, w: 8.0, floors: 2, trim: 0xe8dcc4, board: { bg: "#c22a1a", ink: "#ffffff" }, lit: 0.6, light: TUBE, goods: [0x404040, 0xc04030, 0x3060a0, 0xd0d0d0] },
];
const NEAR: Slot[] = [
  { z: -4.2, w: 4.4, floors: 1, trim: 0xfaf0d8, board: { bg: "#fff2cf", ink: "#c2350f" }, lit: 1, light: WARM, goods: [0xff9a20, 0xffd23f, 0xd03020, 0x6fae3a], awning: 0x2f8f5b },
  { z: -8.6, w: 4.6, floors: 2, trim: 0x2d6f9e, board: { bg: ["#ffffff", "#dff3e6"], ink: "#0f7a3c" }, lit: 1.1, light: TUBE, goods: [0xffffff, 0x80d0b0, 0x60a0e0, 0xf0f0f0] },
  { z: -13.2, w: 4.2, floors: 1, trim: 0xf7e2b8, board: { bg: ["#5a2c12", "#341504"], ink: "#ffd99a" }, lit: 1, light: WARM, goods: [0x7a4320, 0xd9a860, 0xf2e6d0, 0x3f2412], awning: 0x7a1f1f },
  { z: -17.4, w: 7.6, floors: 3, trim: 0xf0e6cf, board: { bg: ["#ff7a1a", "#d8480a"], ink: "#fff6d8", shade: "#7a2404" }, lit: 1, light: WARM, goods: [0xffc040, 0xf08040, 0xfff0c0, 0x80c060] },
  { z: -25.0, w: 12, floors: 2, trim: 0x7a5a48, board: { bg: "#f5efe0", ink: "#3a1d6a" }, lit: 0.6, light: TUBE, goods: [0x8c2f5b, 0x2f5b8c, 0xd0a030, 0xe8e0d0] },
];
/** The bakery is the sign that people see first, so it changes its colours from city to city. */
const BAKERY: { board: Board; awning: number }[] = [
  { board: FAR[2]!.board, awning: 0xc8324a },
  { board: { bg: ["#0f6f8c", "#07394a"], ink: "#fff3cf", shade: "#04222e" }, awning: 0x14708a },
  { board: { bg: ["#1f8a4c", "#0b4a26"], ink: "#fff6d0", shade: "#062a15" }, awning: 0x2f8f5b },
  { board: { bg: ["#ffb51f", "#ea7a0c"], ink: "#7a1410" }, awning: 0xd8641a },
  { board: { bg: ["#a51d1d", "#650c0c"], ink: "#ffe9b0", shade: "#3c0505" }, awning: 0xa52a24 },
  { board: { bg: ["#2f4fb0", "#16296a"], ink: "#fff3cf", shade: "#0b1640" }, awning: 0x2f56b0 },
];

const FLOOR_H = 3.05;

function customers(k: Kit) {
  const shirts = [0x3d6f82, 0xe2a43a, 0xc4b3a6, 0x6b8c44, 0x995043, 0xddcbb1, 0x427499];
  shirts.forEach((shirt, i) => {
    const sari = i % 3 === 1;
    // Leave a gap behind the seller's head from the player's side of the cart.
    const p: V3 = [-2.08 + 0.13 * Math.cos(i * 2), 0, -0.6 - i * 0.96 - (i >= 2 ? 0.91 : 0)];
    const yaw = i === 0 ? 1.58 : 0.18 + 0.12 * Math.cos(i);
    figure(k, p, yaw, shirt, sari ? 0x9d3555 : 0x243245, 0.97 + 0.07 * Math.sin(i * 4), 0x955938, sari, true);
    k.ball(0.32, p, { c: 0x121116 }, [1, 0.025, 0.66], 10);
  });
}

function shutters(k: Kit, closed: boolean) {
  for (const row of [FAR, NEAR]) {
    const x = row === FAR ? FAR_FRONT + 0.06 : NEAR_FRONT - 0.06;
    for (const { z, w } of row) {
      const h = closed ? 2.5 : 1.1, mid = z - w / 2;
      k.box([0.07, h, w * 0.8], [x, PAVE + 2.5 - h / 2, mid], { c: 0x495b64, m: 0.28 });
      for (let i = 0; i < h; i += 0.13)
        k.box([0.095, 0.026, w * 0.8], [x, PAVE + 2.5 - h + i, mid], { c: 0x273443 });
    }
  }
}

export interface Corner {
  look(name: StreetLook, market: boolean): void;
  group: THREE.Group;
  /** Soft light halos. The first `still` belong to lamps, the rest are free for headlights. */
  halos: Halos;
  /** Build another city. Works in short parts. Nothing changes on screen until the returned function is called. */
  dress(city: City, breath: () => Promise<void>): Promise<() => void>;
}

export interface Halos {
  mesh: THREE.Mesh;
  still: number;
  place: (i: number, x: number, y: number, z: number, size: number, power: number, color?: THREE.Color) => void;
  flush: () => void;
  dress: (still: Glow[]) => void;
}
interface Glow { p: V3; size: number; c: number; power: number }

export function makeCorner(mats: Materials): Corner {
  const group = new THREE.Group();
  const street = new THREE.Mesh(new THREE.BufferGeometry(), mats.kit);
  street.frustumCulled = false;
  street.matrixAutoUpdate = false;
  const green = mats.kitLike({ side: THREE.DoubleSide });
  green.positionNode = positionLocal.add(vec3(1, 0.2, 0.6).mul((sin((shared.time as N).mul(1.1).add(positionWorld.x.mul(0.8)).add(positionWorld.z.mul(0.5))) as N).mul(positionLocal.y.sub(1).max(0)).mul(0.012))) as N;
  const leaves = new THREE.Mesh(new THREE.BufferGeometry(), green);
  leaves.frustumCulled = false;
  const mark = new THREE.Mesh(new THREE.BufferGeometry(), mats.kit);
  mark.position.set(-34, 0, -43);
  mark.rotation.y = 0.675; // it looks at the player
  mark.scale.setScalar(1.15);
  mark.frustumCulled = false;
  const painted = makeSigns(2048, 1024, (s) => (s.w > 2.7 ? 128 : s.h > 0.9 ? 380 : 170));
  const halos = makeHalos(40);
  const day = new THREE.Mesh(new THREE.BufferGeometry(), mats.kit);
  group.add(street, leaves, mark, painted.mesh, halos.mesh, day);
  return {
    group, halos,
    look(name, market) {
      day.visible = name === "home" || name === "first" || name === "queue" || name === "cricket";
      if (!day.visible) return;
      const k = new Kit();
      if (name === "queue" && market) customers(k);
      else scenery(k, name);
      if (name === "home" || name === "first") shutters(k, name === "home");
      day.geometry.dispose();
      day.geometry = k.build();
    },
    async dress(city, breath) {
      const b = await build(city, breath);
      await breath();
      const far = makeLandmark(city.landmark);
      return () => {
        for (const [m, g] of [[street, b.street], [leaves, b.leaves], [mark, far]] as const) {
          if (g) { m.geometry.dispose(); m.geometry = g; }
          m.visible = g !== null;
        }
        useScript(city.script);
        painted.paint(b.signs);
        halos.dress(b.halo);
      };
    },
  };
}

async function build(city: City, breath: () => Promise<void>): Promise<{ street: THREE.BufferGeometry; leaves: THREE.BufferGeometry; signs: Sign[]; halo: Glow[] }> {
  const nth = Math.max(0, Object.keys(CITIES).indexOf(city.id)), metro = city.landmark === "metro";
  const k = new Kit();
  const leaf = new Kit();
  const signs: Sign[] = [];
  const lamps: BakedLamp[] = [];
  const halo: Glow[] = [];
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
        draw: (c, w, hh) => { board(c, w, hh, s.board.bg, s.board.ink, 0.8); letter(c, s.sign, w / 2, hh * 0.55, w * 0.84, hh * 0.62, s.board.ink, s.board.shade ? { shade: s.board.shade } : {}); },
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
          const pane: Look = on ? { c: rnd() < 0.7 ? 0xffc677 : 0xd6e6ff, r: 0.4, g: 0.9 + rnd() * 0.7 } : { c: 0x26304a, r: 0.12 };
          if (city.windows === "louver") {
            // tall windows with green shutters, some of them open
            k.box([0.1, 1.44, 0.86], [X(0.02), y, z], trim);
            k.box([0.1, 1.3, 0.7], [X(0.045), y, z], pane);
            const open = on ? 0.62 : 0.18;
            for (const e of [-1, 1]) for (let b = 0; b < 8; b++) k.box([0.03, 0.12, 0.34], [X(on ? 0.12 : 0.11), y - 0.56 + b * 0.16, z + e * open], { c: SHUTTER, r: 0.8 }, [0, 0, dir * 0.35]);
            k.box([0.3, 0.09, 1.0], [X(0.14), y + 0.8, z], trim);
          } else if (city.windows === "arch") {
            for (const [d, r, look] of [[0.02, 0.5, trim], [0.045, 0.41, pane]] as const) {
              k.box([0.1, 1.0, r * 2], [X(d), y - 0.14, z], look);
              k.cyl(r, r, 0.1, [X(d), y + 0.36, z], look, [0, 0, Math.PI / 2], 20);
            }
            k.box([0.03, 1.3, 0.03], [X(0.1), y + 0.04, z], trim);
            k.box([0.03, 0.03, 0.8], [X(0.1), y + 0.36, z], trim);
            k.box([0.34, 0.08, 1.16], [X(0.14), y - 0.66, z], trim);
          } else {
            k.box([0.1, 1.24, 1.0], [X(0.02), y, z], trim);
            k.box([0.1, 1.08, 0.84], [X(0.045), y, z], pane);
            for (let b = -2; b <= 2; b++) k.box([0.02, 1.1, 0.02], [X(0.11), y, z + b * 0.17], { c: 0x3a3330, r: 0.6 });
            k.box([0.5, 0.06, 1.2], [X(0.22), y + 0.7, z], trim);
          }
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
  const look = BAKERY[nth % BAKERY.length]!;
  const dress = (slots: Slot[], names: readonly string[], shift: number): Shop[] => slots.map((s, i) => ({ ...s, ...(slots === FAR && i === 2 ? look : {}), sign: names[i]!, wall: city.walls[(i + shift) % city.walls.length]! }));
  row(dress(FAR, city.far, 0), FAR_FRONT, 1);
  await breath();
  row(dress(NEAR, city.near, 3), NEAR_FRONT, -1);
  await breath();

  // ---- the wall between the shops: a quiet place behind the driver, with sky over it
  {
    const from = -7.5, to = -19.2, len = from - to, zc = (from + to) / 2, x = FAR_FRONT - 0.1, g = city.gap;
    const WALL: Look = { c: g.wall, r: 0.95 }, BASE: Look = { c: g.base, r: 0.95 }, CAP: Look = { c: g.cap, r: 0.9 };
    const solid = g.style === "rail" ? 0.62 : 1.9;
    k.box([0.24, solid, len], [x, PAVE + solid / 2, zc], WALL, undefined, 14);
    k.box([0.26, 0.42, len], [x, PAVE + 0.21, zc], BASE, undefined, 14);
    if (g.style === "rail") {
      for (let i = 0; i < 44; i++) k.lathe([[0.05, 0], [0.03, 0.1], [0.07, 0.34], [0.03, 0.6], [0.05, 0.72]], [x, PAVE + solid, from - 0.14 - (i / 44) * (len - 0.2)], CAP, 8);
      k.soft([0.34, 0.14, len], [x, PAVE + solid + 0.78, zc], CAP, undefined, 0.03, 1);
    } else k.box([0.4, 0.09, len], [x, PAVE + 1.94, zc], CAP, undefined, 8);
    if (g.style === "crenel") {
      // arches in relief, and teeth along the top
      for (let i = 0; i < 20; i++) {
        const z = from - 0.3 - i * ((len - 0.6) / 19);
        k.soft([0.2, 0.34, 0.36], [x, PAVE + 2.14, z], WALL, undefined, 0.03);
        k.cyl(0.18, 0.18, 0.2, [x, PAVE + 2.31, z], WALL, [0, 0, Math.PI / 2], 12);
      }
      for (let i = 0; i < 10; i++) {
        const z = from - 0.75 - i * ((len - 1.5) / 9);
        for (const [d, r, c] of [[0.13, 0.4, g.cap], [0.145, 0.32, g.base]] as const) {
          k.box([0.02, 0.9, r * 2], [x + d, PAVE + 0.95, z], { c, r: 0.95 });
          k.cyl(r, r, 0.02, [x + d, PAVE + 1.4, z], { c, r: 0.95 }, [0, 0, Math.PI / 2], 16);
        }
      }
    }
    const high = g.style === "rail" ? 1.5 : 2.2;
    for (let i = 0; i <= 4; i++) {
      const z = from - 0.2 - (i / 4) * (len - 0.4);
      k.soft([0.42, high, 0.42], [x, PAVE + high / 2, z], { c: new THREE.Color(g.wall).multiplyScalar(0.9).getHex(), r: 0.95 }, undefined, 0.03);
      k.soft([0.52, 0.1, 0.52], [x, PAVE + high + 0.02, z], CAP, undefined, 0.03);
      k.ball(0.15, [x, PAVE + high + 0.2, z], WALL, 1, 12);
    }
    // flowers fall over it
    const drop0 = high + 0.05;
    for (const [z, wide] of g.style === "garden" ? [[-8.6, 1.3], [-13.7, 1.7], [-17.2, 1.1]] : [[-8.3, 1.1], [-17.6, 1.2]])
      for (let i = 0; i < 260 * wide!; i++) {
        const u = (rnd() + rnd() + rnd()) / 1.5 - 1, drop = rnd() ** 1.6;
        const p: V3 = [x + 0.12 + rnd() * 0.34 * (1 - drop * 0.4), PAVE + drop0 + (0.35 - Math.abs(u) * 0.3) * rnd() - drop * (1.25 - Math.abs(u)) * (high / 2.2), z! + u * wide!];
        blade(leaf, p, 0.17, rnd, rnd() < 0.62 ? g.flowers : 0x3f7a34);
      }
  }

  // ---- blocks of flats behind, only light in windows
  const flats: [number, number, number, number, number][] = [
    [-19, 9, 9, 8, 0x8a6f7d], [-20, -1.5, 7, 6.2, 0x7d7394], [-19, -47, 8, 6.2, 0x7a6788], [-17, -52, 14, 9, 0x6a5876],
    [16, -14, 10, 9, 0x7a6f8a], [17, -30, 14, 12, 0x6e6484], [14, -50, 16, 8, 0x6a5876], [-4, -88, 18, 7.5, 0x74566e], [6, -84, 12, 10, 0x6b5270],
  ];
  for (const [x, z, w, h, c] of flats) {
    if (!metro && x === -20) continue; // the landmark stands there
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
  if (metro) {
    for (let z = 14; z > -80; z -= 11) {
      k.cyl(0.62, 0.7, 4.6, [-26, 2.3, z], { c: 0xb8b0a8, r: 0.9 }, undefined, 14);
      k.box([4.2, 0.7, 1.5], [-26, 4.55, z], { c: 0xb8b0a8, r: 0.9 });
    }
    k.box([4.8, 0.75, 110], [-26, 5.25, -32], { c: 0xc4bcb2, r: 0.9 });
    for (const s of [-1, 1]) k.box([0.14, 0.55, 110], [-26 + s * 2.35, 5.85, -32], { c: 0xd0c8bc, r: 0.9 });
  }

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
        c.fillStyle = "#0f5a8c";
        c.fillRect(0, 0, w, h);
        c.fillStyle = "#ffffff";
        c.fillRect(0, h * 0.7, w, h * 0.3);
        // a bus, drawn with six boxes
        const s = h * 0.0052, bx = w * 0.12, by = h * 0.14;
        c.fillStyle = "#ffffff";
        c.beginPath();
        c.roundRect(bx - 20 * s, by, 44 * s, 56 * s, 7 * s);
        c.fill();
        c.fillStyle = "#0f5a8c";
        c.fillRect(bx - 14 * s, by + 9 * s, 32 * s, 20 * s);
        c.fillStyle = "#ffcf3a";
        c.fillRect(bx - 14 * s, by + 38 * s, 8 * s, 7 * s);
        c.fillRect(bx + 10 * s, by + 38 * s, 8 * s, 7 * s);
        c.fillStyle = "#ffffff";
        c.fillRect(bx - 14 * s, by + 56 * s, 9 * s, 7 * s);
        c.fillRect(bx + 9 * s, by + 56 * s, 9 * s, 7 * s);
        letter(c, city.to[0], w * 0.6, h * 0.36, w * 0.68, h * 0.4, "#ffffff");
        letter(c, city.to[1], w * 0.5, h * 0.865, w * 0.7, h * 0.21, "#0d2a5c");
      },
    });
    // shelter and bench
    const sx = FAR_KERB - 1.6;
    for (const e of [-1.3, 1.3]) k.cyl(0.04, 0.04, 2.3, [sx - 0.5, 1.2, z + 1.9 + e], { c: 0x8a9098, r: 0.35, m: 0.7 }, undefined, 8);
    k.soft([1.5, 0.08, 3.1], [sx, 2.38, z + 1.9], { c: 0x1d6f4c, r: 0.5 }, [0, 0, 0.06], 0.03);
    k.soft([0.4, 0.05, 2.4], [sx - 0.3, 0.55, z + 1.9], { c: 0x9aa0a8, r: 0.3, m: 0.7 }, undefined, 0.02);
  }

  tea(k, city, signs, lamps, halo);
  await breath();

  // ---- a sleeping street dog and a few things on the pavement
  dog(k, [2.7, PAVE, -2.6]);
  for (const [x, z, s] of [[-7.1, -7.8, 1], [-7.0, -20.5, 1.2], [3.6, -3.1, 1]] as const) {
    k.lathe([[0.2, 0], [0.26, 0.05], [0.24, 0.38], [0.28, 0.42]], [x, PAVE, z], { c: 0xb5603a, r: 0.9 }, 14, undefined, s);
    for (let i = 0; i < 46; i++) blade(leaf, [x + (rnd() - 0.5) * 0.5 * s, PAVE + 0.5 * s + rnd() * 0.5 * s, z + (rnd() - 0.5) * 0.5 * s], 0.16 * s, rnd, 0x3f7a34);
  }

  // ---- trees
  tree(k, leaf, [-8.0, PAVE, -17.4], 5.0, 2.0, rnd, city.bloom);
  tree(k, leaf, [3.4, PAVE, -15.5], 5.6, 2.8, rnd, city.bloom);
  tree(k, leaf, [-8.0, PAVE, 6.6], 5.2, 2.4, rnd, city.bloom);
  await breath();
  // tall ones behind the wall. Where there is a landmark they stand aside.
  const tall: [number, number, number, number][] = metro ? [[-12.6, -9.2, 5.6, -0.4], [-13.4, -14.4, 6.8, 0.5], [-14, -4.8, 7.0, 0.3]] : [[-12.6, -7.0, 5.6, -0.4], [-13.4, -25, 7.4, 0.5], [-14, -3.4, 7.0, 0.3]];
  for (const [x, z, h, bend] of [...tall, [8.5, -2, 8.2, -0.5] as const]) city.tall === "ashoka" ? ashoka(k, leaf, [x, 0, z], h + 0.6, rnd) : palm(k, leaf, [x, 0, z], h, bend, rnd);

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

  await breath();
  const street = k.build(lamps);
  await breath();
  return { street, leaves: leaf.build(lamps), signs, halo };
}

function tea(k: Kit, city: City, signs: Sign[], lamps: BakedLamp[], halo: Glow[]): void {
  const [x, y0, z] = STALL;
  const WOOD: Look = { c: 0x8a5a34, r: 0.8 }, TEAL: Look = { c: city.cart, r: 0.55 }, STEEL: Look = { c: 0xc8ccd0, r: 0.25, m: 0.7, g: 0.05 };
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
    k.box([1.7, 0.03, w], [x + 0.15, y0 + 2.52 - 0.0, zz], { c: city.canopy[i % 2 ? 0 : 1], r: 0.9, g: 0.12 }, [0, 0, -0.16]);
    k.box([0.02, 0.2, w], [x + 1.0, y0 + 2.29, zz], { c: city.canopy[i % 2 ? 0 : 1], r: 0.9, g: 0.12 });
  }
  signs.push({
    w: 2.1, h: 0.5, at: [x + 0.62, y0 + 2.86, z], rot: [0, Math.PI / 2 - 0.35, 0], glow: 0.75,
    draw: (c, w, h) => { board(c, w, h, ["#fff3cf", "#ffdf94"], "#c2260f", 0.6); letter(c, city.stall, w / 2, h * 0.55, w * 0.88, h * 0.56, "#c2260f", { shade: "#f0b060" }); },
  });
  for (const e of [-0.9, 0.9]) k.bar([x + 0.45, y0 + 2.4, z + e], [x + 0.5, y0 + 2.75, z + e], 0.02, WOOD, 5);
  // stove, kettle, glasses, jars, bananas
  k.soft([0.4, 0.12, 0.8], [x + 0.05, y0 + 1.09, z + 0.55], { c: 0x2a2a2c, r: 0.5 }, undefined, 0.02);
  k.lathe([[0.0, 0], [0.2, 0], [0.23, 0.08], [0.2, 0.26], [0.21, 0.28]], [x + 0.05, y0 + 1.16, z + 0.72], STEEL, 18);
  k.cyl(0.19, 0.19, 0.02, [x + 0.05, y0 + 1.4, z + 0.72], { c: 0x9a5a2c, r: 0.3, g: 0.15 }, undefined, 16);
  k.lathe([[0, 0], [0.13, 0], [0.16, 0.08], [0.1, 0.2], [0.04, 0.24], [0, 0.25]], [x + 0.05, y0 + 1.16, z + 0.32], { c: 0xd9a63a, r: 0.25, m: 0.8 }, 16);
  for (const e of [0.32, 0.72]) k.cyl(0.09, 0.05, 0.04, [x + 0.05, y0 + 1.15, z + e], { c: 0x3a8cff, r: 0.5, g: 3 }, undefined, 10);
  for (let i = 0; i < 10; i++) k.cyl(0.03, 0.024, 0.075, [x + 0.38 - (i % 2) * 0.09, y0 + 1.07, z + 0.02 - i * 0.052], city.id === "kolkata" ? { c: 0xc06a42, r: 0.9 } : { c: i % 3 ? 0xc07a3c : 0xe8e2d4, r: 0.15, g: 0.2 }, undefined, 8);
  for (let i = 0; i < 4; i++) {
    k.cyl(0.1, 0.1, 0.26, [x + 0.1, y0 + 1.16, z - 0.55 - i * 0.17], { c: [0xe0a050, 0xf0d090, 0xb06030, 0xf4e6c8][i]!, r: 0.2, g: 0.25 }, undefined, 12);
    k.cyl(0.085, 0.085, 0.05, [x + 0.1, y0 + 1.31, z - 0.55 - i * 0.17], { c: 0xc4342a, r: 0.4 }, undefined, 12);
  }
  for (let i = 0; i < 9; i++) k.put(new THREE.CapsuleGeometry(0.022, 0.12, 3, 6), { c: 0xf5cf3a, r: 0.6, g: 0.15 }, [x + 0.62 + Math.sin(i * 2.1) * 0.045, y0 + 2.08 - i * 0.022, z - 1.0 + Math.cos(i * 2.1) * 0.045], [Math.cos(i * 2.1) * 0.6, 0, -Math.sin(i * 2.1) * 0.6]);
  for (const e of [-0.5, 0.5]) k.ball(0.06, [x + 0.55, y0 + 2.05, z + e], { c: 0xffe2ae, r: 0.4, g: 7 }, [1, 1.25, 1], 10);
  // the man who makes the tea, two who drink it
}

/** A simple person. Good from 8 metres and more. Holds a glass of tea. */
export function figure(k: Kit, p: V3, turn: number, shirt: number, trousers: number, s = 1, skin = 0x8f5636, sari = false, close = false): void {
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
  const hair = { c: 0x14100d, r: 0.6 };
  k.ball(0.132 * s, at(0, 1.655, -0.022), hair, [0.98, 1, 1], 12);
  if (close) {
    k.ball(0.023 * s, at(0, 1.61, 0.137), S, 1, 8);
    for (const e of [-1, 1]) {
      k.ball(0.023 * s, at(e * 0.048, 1.636, 0.12), { c: 0xfff4d9 }, 1, 8);
      k.ball(0.014 * s, at(e * 0.048, 1.636, 0.137), hair, 1, 8);
    }
    k.ball(0.035 * s, at(0, 1.58, 0.13), hair, [1, 0.28, 0.32], 8);
    if (sari) k.ball(0.072 * s, at(0, 1.63, -0.15), hair, 1, 8);
  }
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
  k.leaf(size, size * 0.55, { c: col.getHex(), r: 0.8 }, p, [rnd() * 6.3, rnd() * 6.3, rnd() * 6.3]);
}

function tree(k: Kit, leaf: Kit, p: V3, h: number, r: number, rnd: () => number, bloom?: number): void {
  const bark: Look = { c: 0x5a4334, r: 0.95 };
  k.pipe([[p[0], p[1], p[2]], [p[0] + 0.1, p[1] + h * 0.3, p[2] - 0.05], [p[0] - 0.05, p[1] + h * 0.6, p[2] + 0.1]], 0.17, bark, 8);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * 6.28 + rnd();
    k.pipe([[p[0], p[1] + h * (0.45 + rnd() * 0.12), p[2]], [p[0] + Math.cos(a) * r * 0.4, p[1] + h * 0.7, p[2] + Math.sin(a) * r * 0.4], [p[0] + Math.cos(a) * r * 0.75, p[1] + h * 0.86, p[2] + Math.sin(a) * r * 0.75]], 0.06, bark, 5);
  }
  for (let i = 0; i < 1500; i++) {
    const a = rnd() * 6.283, u = Math.sqrt(rnd()) * r, lump = 0.55 + 0.45 * Math.sin(a * 5 + p[2]) * Math.sin(u * 3);
    const y = p[1] + h * 0.84 + (rnd() - 0.42) * h * 0.36 * Math.sqrt(Math.max(0, 1 - (u / r) ** 2)) * lump * 1.5;
    blade(leaf, [p[0] + Math.cos(a) * u, y, p[2] + Math.sin(a) * u], 0.3, rnd, bloom !== undefined && rnd() < 0.45 ? bloom : 0x35602c);
  }
}

/** The false ashoka: a tall green flame, its leaves hang down. */
function ashoka(k: Kit, leaf: Kit, p: V3, h: number, rnd: () => number): void {
  k.bar(p, [p[0], p[1] + h * 0.95, p[2]], 0.09, { c: 0x5a4636, r: 0.95 }, 7);
  for (let i = 0; i < 900; i++) {
    const u = rnd(), a = rnd() * 6.283, r = 0.95 * Math.sin(Math.PI * Math.min(1, 0.16 + u * 0.84) ** 0.8) * Math.sqrt(rnd());
    const shade = new THREE.Color(0x2f6a34).multiplyScalar(0.65 + rnd() * 0.6).getHex();
    leaf.leaf(0.15, 0.46, { c: shade, r: 0.7 }, [p[0] + Math.cos(a) * r, p[1] + h * (0.14 + u * 0.88), p[2] + Math.sin(a) * r], [0.35 * Math.sin(a), rnd() * 6.3, 0.3 * Math.cos(a)]);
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
        leaf.leaf(wide, 0.13, { c: col, r: 0.7 }, [q[0] - dz * s * wide * 0.42, q[1] - wide * 0.2, q[2] + dx * s * wide * 0.42], [0, -a + Math.PI / 2 + s * 0.35, s * -0.45]);
      }
    }
  }
}

/** Soft round lights that always face the camera. One draw call for every lamp in the street. */
function makeHalos(free: number): Halos {
  let place = new Float32Array(0), tint = new Float32Array(0), placeA: THREE.InstancedBufferAttribute, tintA: THREE.InstancedBufferAttribute;
  const quad = new THREE.PlaneGeometry(2, 2);
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  const pl: N = attribute("place", "vec4"), ti: N = attribute("tint", "vec4");
  const view: N = cameraViewMatrix.mul(vec4(pl.xyz, 1));
  // pulled a little towards the eye, so a halo is not cut by its own lamp
  m.vertexNode = cameraProjectionMatrix.mul(vec4(view.xy.add(positionGeometry.xy.mul(pl.w)), view.z.add(0.25), 1));
  const d: N = uv().sub(vec2(0.5, 0.5)).length().mul(2);
  const fall: N = saturate(float(1).sub(d));
  m.colorNode = ti.rgb.mul(fall.pow(3.4).mul(0.3).add(smoothstep(0.7, 1, fall).mul(0.35))).mul(ti.a).mul(shared.glow);
  const mesh = new THREE.Mesh<THREE.BufferGeometry, THREE.Material>(new THREE.BufferGeometry(), m);
  mesh.frustumCulled = false;
  mesh.renderOrder = 5;
  const halos: Halos = {
    mesh,
    still: 0,
    place(i, x, y, z, size, power, color) {
      const j = (halos.still + i) * 4;
      place[j] = x; place[j + 1] = y; place[j + 2] = z; place[j + 3] = size;
      if (color) { tint[j] = color.r; tint[j + 1] = color.g; tint[j + 2] = color.b; }
      tint[j + 3] = power;
    },
    flush() { placeA.needsUpdate = true; tintA.needsUpdate = true; },
    dress(still) {
      const n = (halos.still = still.length) + free;
      place = new Float32Array(n * 4);
      tint = new Float32Array(n * 4).fill(1); // a free light without its own colour is white
      const c = new THREE.Color();
      still.forEach((h, i) => {
        place.set([...h.p, h.size], i * 4);
        c.set(h.c);
        tint.set([c.r, c.g, c.b, h.power], i * 4);
      });
      for (let i = still.length; i < n; i++) tint[i * 4 + 3] = 0;
      placeA = new THREE.InstancedBufferAttribute(place, 4);
      tintA = new THREE.InstancedBufferAttribute(tint, 4);
      placeA.setUsage(THREE.DynamicDrawUsage);
      tintA.setUsage(THREE.DynamicDrawUsage);
      const geo = new THREE.InstancedBufferGeometry();
      geo.setIndex(quad.index!.clone());
      geo.setAttribute("position", quad.getAttribute("position").clone());
      geo.setAttribute("uv", quad.getAttribute("uv").clone());
      geo.setAttribute("place", placeA);
      geo.setAttribute("tint", tintA);
      geo.instanceCount = n;
      mesh.geometry.dispose();
      mesh.geometry = geo;
    },
  };
  return halos;
}
