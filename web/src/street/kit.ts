// A small builder: many shapes go in, one mesh comes out.
// Every vertex carries its own colour, roughness, metalness and glow, so a whole
// street corner can share one material and one draw call.
import * as THREE from "three/webgpu";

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
const _n = new THREE.Matrix3();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _c = new THREE.Color();

export class Kit {
  private n = 0;
  private ni = 0;
  private pos = new Float32Array(3 * 4096);
  private nor = new Float32Array(3 * 4096);
  private col = new Float32Array(3 * 4096);
  private surf = new Float32Array(3 * 4096);
  private index = new Uint32Array(3 * 8192);

  private room(verts: number, indices: number): void {
    const v = (this.n + verts) * 3;
    if (v > this.pos.length) {
      const size = Math.max(v, this.pos.length * 2);
      const grow = (a: Float32Array<ArrayBuffer>) => { const b = new Float32Array(size); b.set(a); return b; };
      this.pos = grow(this.pos);
      this.nor = grow(this.nor);
      this.col = grow(this.col);
      this.surf = grow(this.surf);
    }
    if (this.ni + indices > this.index.length) {
      const b = new Uint32Array(Math.max(this.ni + indices, this.index.length * 2));
      b.set(this.index);
      this.index = b;
    }
  }

  /** Add any geometry. Position, rotation (radians) and scale are optional. */
  put(geo: THREE.BufferGeometry, look: Look, at: V3 = [0, 0, 0], rot: V3 = [0, 0, 0], scale: V3 | number = 1): this {
    return this.add(geo.getAttribute("position").array, geo.getAttribute("normal").array, geo.index ? geo.index.array : null, look, at, rot, scale);
  }

  private add(P: ArrayLike<number>, N: ArrayLike<number>, I: ArrayLike<number> | null, look: Look, at: V3, rot: V3, scale: V3 | number): this {
    const s = typeof scale === "number" ? ([scale, scale, scale] as V3) : scale;
    _m.compose(_p.set(...at), _q.setFromEuler(_e.set(...rot)), _s.set(...s));
    const m = _m.elements, k = _n.getNormalMatrix(_m).elements;
    const count = P.length / 3, many = I ? I.length : count;
    this.room(count, many);
    _c.set(look.c);
    const { pos, nor, col, surf, index, n: base } = this;
    const rough = look.r ?? 0.8, metal = look.m ?? 0, glow = look.g ?? 0;
    for (let i = 0, j = base * 3; i < P.length; i += 3, j += 3) {
      const x = P[i]!, y = P[i + 1]!, z = P[i + 2]!, a = N[i]!, b = N[i + 1]!, c = N[i + 2]!;
      pos[j] = m[0]! * x + m[4]! * y + m[8]! * z + m[12]!;
      pos[j + 1] = m[1]! * x + m[5]! * y + m[9]! * z + m[13]!;
      pos[j + 2] = m[2]! * x + m[6]! * y + m[10]! * z + m[14]!;
      const nx = k[0]! * a + k[3]! * b + k[6]! * c, ny = k[1]! * a + k[4]! * b + k[7]! * c, nz = k[2]! * a + k[5]! * b + k[8]! * c;
      const len = 1 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1);
      nor[j] = nx * len;
      nor[j + 1] = ny * len;
      nor[j + 2] = nz * len;
      col[j] = _c.r;
      col[j + 1] = _c.g;
      col[j + 2] = _c.b;
      surf[j] = rough;
      surf[j + 1] = metal;
      surf[j + 2] = glow;
    }
    for (let i = 0; i < many; i++) index[this.ni + i] = base + (I ? I[i]! : i);
    this.n += count;
    this.ni += many;
    return this;
  }

  /** A flat patch, for leaves and flowers. */
  leaf(w: number, h: number, look: Look, at: V3, rot: V3): this {
    return this.add([-w / 2, h / 2, 0, w / 2, h / 2, 0, -w / 2, -h / 2, 0, w / 2, -h / 2, 0], UP4, LEAF, look, at, rot, 1);
  }

  box(size: V3, at: V3, look: Look, rot?: V3, seg = 1): this {
    return this.put(new THREE.BoxGeometry(size[0], size[1], size[2], seg, seg, seg), look, at, rot);
  }

  /** A box with soft edges. Soft edges catch light, which is most of what makes a thing look real. */
  soft(size: V3, at: V3, look: Look, rot?: V3, radius = 0.02, seg = 2): this {
    const r = Math.min(radius, Math.min(...size) * 0.49);
    const g = seg <= 2 ? chamfer(size, r) : round(size, r, seg);
    return this.add(g.p, g.n, g.i, look, at, rot ?? [0, 0, 0], 1);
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
    const n = this.n;
    const { pos, nor } = this;
    const bake = new Float32Array(n * 3);
    if (lamps?.length) {
      const cols = lamps.map((l) => new THREE.Color(l.c));
      for (let i = 0; i < n; i++) {
        const x = pos[i * 3]!, y = pos[i * 3 + 1]!, z = pos[i * 3 + 2]!;
        const nx = nor[i * 3]!, ny = nor[i * 3 + 1]!, nz = nor[i * 3 + 2]!;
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
    const g = new THREE.BufferGeometry();
    const attr = (name: string, a: Float32Array) => g.setAttribute(name, new THREE.BufferAttribute(a.slice(0, n * 3), 3));
    attr("position", pos);
    attr("normal", nor);
    attr("color", this.col);
    attr("surf", this.surf);
    g.setAttribute("bake", new THREE.BufferAttribute(bake, 3));
    g.setIndex(new THREE.BufferAttribute(n < 65536 ? new Uint16Array(this.index.subarray(0, this.ni)) : this.index.slice(0, this.ni), 1));
    this.n = this.ni = 0;
    return g;
  }
}

const UP4 = [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], LEAF = [0, 2, 1, 2, 3, 1];

interface Raw { p: number[]; n: number[]; i: number[] }

/** A box with cut edges in 44 triangles. The normals run round each cut, so the light sees a round edge. */
function chamfer(size: V3, r: number): Raw {
  const h = [size[0] / 2, size[1] / 2, size[2] / 2] as V3;
  const p: number[] = [], n: number[] = [];
  const id = (c: number, axis: number) => c * 3 + axis;
  for (let c = 0; c < 8; c++)
    for (let axis = 0; axis < 3; axis++)
      for (let k = 0; k < 3; k++) {
        const s = (c >> k) & 1 ? 1 : -1;
        p.push(s * (k === axis ? h[k]! : h[k]! - r));
        n.push(k === axis ? s : 0);
      }
  return { p, n, i: CUT ??= cut(p, id) };
}
let CUT: number[] | null = null;
function cut(p: number[], id: (c: number, axis: number) => number): number[] {
  const out: number[] = [];
  // every face is put the right way round by looking at it from the middle of the box
  const tri = (a: number, b: number, c: number) => {
    const at = (i: number) => new THREE.Vector3(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]);
    const A = at(a), B = at(b), C = at(c);
    const out1 = B.clone().sub(A).cross(C.clone().sub(A)).dot(A.clone().add(B).add(C)) > 0;
    out.push(a, out1 ? b : c, out1 ? c : b);
  };
  const quad = (a: number, b: number, c: number, d: number) => { tri(a, b, c); tri(b, d, c); };
  for (let axis = 0; axis < 3; axis++) {
    const u = 1 << ((axis + 1) % 3), v = 1 << ((axis + 2) % 3);
    for (const side of [0, 1 << axis]) quad(id(side, axis), id(side | u, axis), id(side | v, axis), id(side | u | v, axis));
    for (const c of [0, u, v, u | v]) { // the four edges that run along this axis
      const a1 = (axis + 1) % 3, a2 = (axis + 2) % 3, e = c | (1 << axis);
      quad(id(c, a1), id(c, a2), id(e, a1), id(e, a2));
    }
  }
  for (let c = 0; c < 8; c++) tri(id(c, 0), id(c, 1), id(c, 2));
  return out;
}

/** A box with truly round edges, for large things close to the eye. */
function round(size: V3, r: number, seg: number): Raw {
  const h = [size[0] / 2 - r, size[1] / 2 - r, size[2] / 2 - r] as V3;
  const p: number[] = [], n: number[] = [], i: number[] = [];
  const steps: [number, number][] = []; // [which end of the core, slope]
  for (let s = seg; s >= 0; s--) steps.push([-1, -Math.tan((s / seg) * (Math.PI / 4))]);
  for (let s = 0; s <= seg; s++) steps.push([1, Math.tan((s / seg) * (Math.PI / 4))]);
  const w = steps.length;
  for (let axis = 0; axis < 3; axis++)
    for (const side of [-1, 1]) {
      const a1 = (axis + 1) % 3, a2 = (axis + 2) % 3, base = p.length / 3;
      for (const [e2, t2] of steps)
        for (const [e1, t1] of steps) {
          const len = Math.sqrt(1 + t1 * t1 + t2 * t2), d: V3 = [0, 0, 0], q: V3 = [0, 0, 0];
          d[axis] = side / len; d[a1] = t1 / len; d[a2] = t2 / len;
          q[axis] = side * h[axis]!; q[a1] = e1 * h[a1]!; q[a2] = e2 * h[a2]!;
          p.push(q[0] + d[0] * r, q[1] + d[1] * r, q[2] + d[2] * r);
          n.push(...d);
        }
      for (let y = 0; y < w - 1; y++)
        for (let x = 0; x < w - 1; x++) {
          const a = base + y * w + x, b = a + 1, c = a + w, e = c + 1;
          if (side > 0) i.push(a, b, c, b, e, c);
          else i.push(a, c, b, b, c, e);
        }
    }
  return { p, n, i };
}

/** Change some colours of a built mesh. The pairs are [colour it was built with, new colour]. */
export function recolour(g: THREE.BufferGeometry, pairs: readonly (readonly [number, number])[]): void {
  const a = g.getAttribute("color") as THREE.BufferAttribute, now = a.array as Float32Array;
  const first = (g.userData.first ??= now.slice()) as Float32Array;
  const c = new THREE.Color();
  for (const [from, to] of pairs) {
    c.set(from);
    const r = Math.fround(c.r), gr = Math.fround(c.g), b = Math.fround(c.b);
    c.set(to);
    for (let i = 0; i < first.length; i += 3) if (first[i] === r && first[i + 1] === gr && first[i + 2] === b) { now[i] = c.r; now[i + 1] = c.g; now[i + 2] = c.b; }
  }
  a.needsUpdate = true;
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
