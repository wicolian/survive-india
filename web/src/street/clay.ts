// Small tools that every prop uses. A prop is about 0.4 m tall, stands on y = 0 and faces +Z.
import * as THREE from "three/webgpu";
import { Kit, type Look, type V3 } from "./kit";
import { sculpting, type Shape, type Slow } from "./sculpt";

export type Maker = () => Slow<THREE.BufferGeometry>;

export const BLACK: Look = { c: 0x0a0808, r: 0.08 };
export const WHITE: Look = { c: 0xfffdf6, r: 0.15, g: 0.08 };
export const WOOD: Look = { c: 0xa8703c, r: 0.75 };
export const STEEL: Look = { c: 0xdfe3e8, r: 0.24, m: 0.55, g: 0.04 };
export const GREEN: Look = { c: 0x4fa82a, r: 0.5, g: 0.05 };

export function eye(k: Kit, p: V3, r: number, look: V3 = [0, 0, 1]): void {
  k.ball(r, p, WHITE, 1, 16);
  const s = r * 0.52;
  k.ball(r * 0.62, [p[0] + look[0] * s, p[1] + look[1] * s, p[2] + look[2] * s], BLACK, 1, 14);
  k.ball(r * 0.2, [p[0] + look[0] * r * 1.02 + r * 0.2, p[1] + look[1] * r * 1.02 + r * 0.3, p[2] + look[2] * r * 1.02], { c: 0xffffff, g: 1.5 }, 1, 8);
}

/** Two eyes at (+-dx, y, z). */
export function eyes(k: Kit, x: number, y: number, z: number, dx: number, r: number): void {
  for (const s of [-1, 1]) eye(k, [x + s * dx, y, z], r, [s * 0.12, 0.06, 0.99]);
}

/** An egg that can lean: petals, leaves, ears, feathers. */
export function pad(k: Kit, at: V3, rot: V3, size: V3, look: Look, seg = 12): void {
  k.put(new THREE.SphereGeometry(1, seg, Math.max(6, Math.round(seg * 0.7))), look, at, rot, size);
}

/** A leaf that starts at `at` and points along its own +Y after the turn. */
export function blade(k: Kit, at: V3, rot: V3, long: number, wide: number, look: Look): void {
  const g = new THREE.SphereGeometry(1, 10, 8);
  const p = g.getAttribute("position");
  for (let i = 0; i < p.count; i++) { const y = (p.getY(i) + 1) / 2; p.setXYZ(i, p.getX(i) * (1 - y * 0.55), y, p.getZ(i) - 0.9 * y * y); }
  g.computeVertexNormals();
  k.put(g, look, at, rot, [wide, long, wide * 0.3]);
}

export function* clay(k: Kit, f: Shape, min: V3, max: V3, cell: number, look: Look): Slow<void> {
  k.put(yield* sculpting(f, min, max, cell), look);
}

type Brush = (mix: THREE.Color, x: number, y: number, z: number, up: number) => void;
/** Paint on finished clay, point by point. */
export function paint(g: THREE.BufferGeometry, brush: Brush): THREE.BufferGeometry {
  const p = g.getAttribute("position"), c = g.getAttribute("color"), n = g.getAttribute("normal"), mix = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    mix.setRGB(c.getX(i), c.getY(i), c.getZ(i));
    brush(mix, p.getX(i), p.getY(i), p.getZ(i), n.getY(i));
    c.setXYZ(i, mix.r, mix.g, mix.b);
  }
  return g;
}

export function merge(a: THREE.BufferGeometry, b: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(), na = a.getAttribute("position").count;
  for (const name of Object.keys(a.attributes)) {
    const u = a.getAttribute(name), x = u.array as Float32Array, y = b.getAttribute(name).array as Float32Array;
    const all = new Float32Array(x.length + y.length);
    all.set(x);
    all.set(y, x.length);
    g.setAttribute(name, new THREE.BufferAttribute(all, u.itemSize));
  }
  g.setIndex([...Array.from(a.index!.array), ...Array.from(b.index!.array, (i) => i + na)]);
  return g;
}

export const clamp = (v: number): number => Math.max(0, Math.min(1, v));
export const ramp = (a: number, b: number, v: number): number => clamp((v - a) / (b - a));
