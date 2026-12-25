// A small builder: many shapes go in, one mesh comes out.
// Every vertex carries its own colour, roughness, metalness and glow, so a whole
// street corner can share one material and one draw call.
import * as THREE from "three/webgpu";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

export type V3 = [number, number, number];

export interface Look {
  /** sRGB colour. */
  c: number;
  /** Roughness, 0 to 1. */
  r?: number;
  /** Metalness, 0 to 1. */
  m?: number;
  /** Light it gives off, in multiples of its own colour. */
  g?: number;
}

/** A lamp that is baked into the vertices of things that never move. */
export interface BakedLamp {
  p: V3;
  c: number;
  power: number;
  reach: number;
}

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _c = new THREE.Color();

export class Kit {
  private parts: THREE.BufferGeometry[] = [];

  /** Add any geometry. Position, rotation (radians) and scale are optional. */
  put(geo: THREE.BufferGeometry, look: Look, at: V3 = [0, 0, 0], rot: V3 = [0, 0, 0], scale: V3 | number = 1): this {
    const g = geo.index ? geo : withIndex(geo);
    for (const name of Object.keys(g.attributes)) if (name !== "position" && name !== "normal") g.deleteAttribute(name);
    const s = typeof scale === "number" ? ([scale, scale, scale] as V3) : scale;
    _m.compose(_p.set(...at), _q.setFromEuler(_e.set(...rot)), _s.set(...s));
    g.applyMatrix4(_m);
    const n = g.getAttribute("position").count;
    const color = new Float32Array(n * 3);
    const surf = new Float32Array(n * 3);
    _c.set(look.c);
    for (let i = 0; i < n; i++) {
      color[i * 3] = _c.r;
      color[i * 3 + 1] = _c.g;
      color[i * 3 + 2] = _c.b;
      surf[i * 3] = look.r ?? 0.8;
      surf[i * 3 + 1] = look.m ?? 0;
      surf[i * 3 + 2] = look.g ?? 0;
    }
    g.setAttribute("color", new THREE.BufferAttribute(color, 3));
    g.setAttribute("surf", new THREE.BufferAttribute(surf, 3));
    this.parts.push(g);
    return this;
  }

  box(size: V3, at: V3, look: Look, rot?: V3, seg = 1): this {
    return this.put(new THREE.BoxGeometry(size[0], size[1], size[2], seg, seg, seg), look, at, rot);
  }

  /** A box with soft edges. Soft edges catch light, which is most of what makes a thing look real. */
  soft(size: V3, at: V3, look: Look, rot?: V3, radius = 0.02, seg = 2): this {
    const r = Math.min(radius, Math.min(...size) * 0.49);
    return this.put(new RoundedBoxGeometry(size[0], size[1], size[2], seg, r), look, at, rot);
  }

  cyl(rTop: number, rBottom: number, h: number, at: V3, look: Look, rot?: V3, seg = 16): this {
    return this.put(new THREE.CylinderGeometry(rTop, rBottom, h, seg), look, at, rot);
  }

  ball(r: number, at: V3, look: Look, scale: V3 | number = 1, seg = 16): this {
    return this.put(new THREE.SphereGeometry(r, seg, Math.max(6, Math.round(seg * 0.7))), look, at, undefined, scale);
  }

  ring(r: number, tube: number, at: V3, look: Look, rot?: V3, seg = 24): this {
    return this.put(new THREE.TorusGeometry(r, tube, 8, seg), look, at, rot);
  }

  /** A pipe through points. */
  pipe(points: V3[], r: number, look: Look, seg = 6, steps = points.length * 5): this {
    const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), false, "centripetal");
    return this.put(new THREE.TubeGeometry(curve, steps, r, seg), look);
  }

  /** A straight bar between two points. */
  bar(a: V3, b: V3, r: number, look: Look, seg = 8): this {
    const from = new THREE.Vector3(...a);
    const to = new THREE.Vector3(...b);
    const g = new THREE.CapsuleGeometry(r, from.distanceTo(to), 3, seg);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize()));
    return this.put(g, look, from.add(to).multiplyScalar(0.5).toArray() as V3);
  }

  /** Turn a profile (radius, height) around the up axis. */
  lathe(profile: [number, number][], at: V3, look: Look, seg = 24, rot?: V3, scale?: V3 | number): this {
    return this.put(new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), seg), look, at, rot, scale);
  }

  /** Join everything. With `lamps`, their light is stored per vertex: free at run time. */
  build(lamps?: BakedLamp[]): THREE.BufferGeometry {
    const g = mergeGeometries(this.parts, false);
    if (!g) throw new Error("street: could not join geometry");
    for (const p of this.parts) p.dispose();
    this.parts = [];
    const pos = g.getAttribute("position");
    const nor = g.getAttribute("normal");
    const n = pos.count;
    const bake = new Float32Array(n * 3);
    if (lamps?.length) {
      const cols = lamps.map((l) => new THREE.Color(l.c));
      for (let i = 0; i < n; i++) {
        const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
        const nx = nor.getX(i), ny = nor.getY(i), nz = nor.getZ(i);
        for (let j = 0; j < lamps.length; j++) {
          const l = lamps[j]!;
          const dx = l.p[0] - x, dy = l.p[1] - y, dz = l.p[2] - z;
          const d2 = dx * dx + dy * dy + dz * dz;
          if (d2 > l.reach * l.reach) continue;
          const d = Math.sqrt(d2) + 1e-4;
          const face = (nx * dx + ny * dy + nz * dz) / d;
          const lit = Math.max(0, face * 0.8 + 0.2); // soft wrap: walls are never pure black
          const edge = 1 - d / l.reach;
          const e = (l.power * lit * edge * edge) / (1 + d2 * 0.35);
          bake[i * 3]! += cols[j]!.r * e;
          bake[i * 3 + 1]! += cols[j]!.g * e;
          bake[i * 3 + 2]! += cols[j]!.b * e;
        }
      }
    }
    g.setAttribute("bake", new THREE.BufferAttribute(bake, 3));
    return g;
  }
}

function withIndex(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const n = g.getAttribute("position").count;
  g.setIndex(Array.from({ length: n }, (_, i) => i));
  return g;
}

/** A small, repeatable random source. The street looks the same on every visit. */
export function dice(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
