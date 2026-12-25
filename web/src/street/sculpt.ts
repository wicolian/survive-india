// Clay for the browser. A shape is a distance function; `sculpt` turns it into a smooth mesh
// (surface nets, then every vertex is pulled onto the true surface).
// The driver's face, hands and shirt, the nose of the auto and the props are all made this way.
import * as THREE from "three/webgpu";
import type { V3 } from "./kit";

/** Distance to the surface: negative inside. */
export type Shape = (x: number, y: number, z: number) => number;

/** Join two shapes with a soft seam of width k. */
export function melt(a: number, b: number, k: number): number {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}

/** Cut b out of a, with a soft edge of width k. */
export function carve(a: number, b: number, k: number): number {
  return -melt(-a, b, k);
}

/** Where a and b overlap, with a soft edge of width k. */
export function meet(a: number, b: number, k: number): number {
  return -melt(-a, -b, k);
}

export function egg(x: number, y: number, z: number, rx: number, ry: number, rz: number): number {
  const k0 = Math.hypot(x / rx, y / ry, z / rz);
  const k1 = Math.hypot(x / (rx * rx), y / (ry * ry), z / (rz * rz));
  return k1 < 1e-6 ? -Math.min(rx, ry, rz) : (k0 * (k0 - 1)) / k1;
}

export function ball(x: number, y: number, z: number, r: number): number {
  return Math.sqrt(x * x + y * y + z * z) - r;
}

/** A sausage from a to b. The radius goes from ra to rb. */
export function limb(x: number, y: number, z: number, a: V3, b: V3, ra: number, rb: number): number {
  const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2];
  const px = x - a[0], py = y - a[1], pz = z - a[2];
  const h = Math.min(1, Math.max(0, (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz)));
  return Math.hypot(px - bx * h, py - by * h, pz - bz * h) - (ra + (rb - ra) * h);
}

/** A box with half sizes and round edges. */
export function block(x: number, y: number, z: number, hx: number, hy: number, hz: number, r: number): number {
  const qx = Math.abs(x) - hx + r, qy = Math.abs(y) - hy + r, qz = Math.abs(z) - hz + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - r;
}

export function sculpt(f: Shape, min: V3, max: V3, cell: number): THREE.BufferGeometry {
  const nx = Math.ceil((max[0] - min[0]) / cell) + 1;
  const ny = Math.ceil((max[1] - min[1]) / cell) + 1;
  const nz = Math.ceil((max[2] - min[2]) / cell) + 1;
  const sx = nx, sxy = nx * ny;
  const d = new Float32Array(nx * ny * nz);
  for (let k = 0, i = 0; k < nz; k++)
    for (let j = 0; j < ny; j++)
      for (let a = 0; a < nx; a++, i++) d[i] = f(min[0] + a * cell, min[1] + j * cell, min[2] + k * cell);

  const slot = new Int32Array(d.length).fill(-1);
  const pos: number[] = [];
  const index: number[] = [];
  const corner = [0, 1, sx, sx + 1, sxy, sxy + 1, sxy + sx, sxy + sx + 1];
  const edges = [0, 1, 0, 2, 0, 4, 1, 3, 1, 5, 2, 3, 2, 6, 3, 7, 4, 5, 4, 6, 5, 7, 6, 7];

  for (let k = 0; k < nz - 1; k++)
    for (let j = 0; j < ny - 1; j++)
      for (let a = 0; a < nx - 1; a++) {
        const i = a + j * sx + k * sxy;
        let mask = 0;
        for (let c = 0; c < 8; c++) if (d[i + corner[c]!]! < 0) mask |= 1 << c;
        if (mask === 0 || mask === 255) continue;
        let vx = 0, vy = 0, vz = 0, n = 0;
        for (let e = 0; e < 24; e += 2) {
          const p = edges[e]!, q = edges[e + 1]!;
          if (((mask >> p) & 1) === ((mask >> q) & 1)) continue;
          const dp = d[i + corner[p]!]!, dq = d[i + corner[q]!]!;
          const t = dp / (dp - dq);
          vx += (p & 1) + ((q & 1) - (p & 1)) * t;
          vy += ((p >> 1) & 1) + (((q >> 1) & 1) - ((p >> 1) & 1)) * t;
          vz += (p >> 2) + ((q >> 2) - (p >> 2)) * t;
          n++;
        }
        slot[i] = pos.length / 3;
        pos.push(min[0] + (a + vx / n) * cell, min[1] + (j + vy / n) * cell, min[2] + (k + vz / n) * cell);
      }

  const quad = (p: number, q: number, r: number, s: number, flip: boolean) => {
    if (p < 0 || q < 0 || r < 0 || s < 0) return;
    if (flip) index.push(p, r, q, p, s, r);
    else index.push(p, q, r, p, r, s);
  };
  for (let k = 1; k < nz - 1; k++)
    for (let j = 1; j < ny - 1; j++)
      for (let a = 1; a < nx - 1; a++) {
        const i = a + j * sx + k * sxy;
        const inside = d[i]! < 0;
        if (inside !== d[i + 1]! < 0) quad(slot[i - sx - sxy]!, slot[i - sxy]!, slot[i]!, slot[i - sx]!, !inside);
        if (inside !== d[i + sx]! < 0) quad(slot[i - 1 - sxy]!, slot[i - 1]!, slot[i]!, slot[i - sxy]!, !inside);
        if (inside !== d[i + sxy]! < 0) quad(slot[i - 1 - sx]!, slot[i - sx]!, slot[i]!, slot[i - 1]!, !inside);
      }

  const n = pos.length;
  const p = new Float32Array(pos);
  const normal = new Float32Array(n);
  const h = cell * 0.35;
  for (let i = 0; i < n; i += 3) {
    let gx = 0, gy = 0, gz = 0;
    for (let step = 0; step < 3; step++) {
      const x = p[i]!, y = p[i + 1]!, z = p[i + 2]!;
      gx = (f(x + h, y, z) - f(x - h, y, z)) / (2 * h);
      gy = (f(x, y + h, z) - f(x, y - h, z)) / (2 * h);
      gz = (f(x, y, z + h) - f(x, y, z - h)) / (2 * h);
      if (step === 2) break;
      const g2 = Math.max(0.2, gx * gx + gy * gy + gz * gz);
      const t = Math.max(-cell, Math.min(cell, f(x, y, z))) / g2;
      p[i] = x - gx * t;
      p[i + 1] = y - gy * t;
      p[i + 2] = z - gz * t;
    }
    const len = Math.hypot(gx, gy, gz) || 1;
    normal[i] = gx / len;
    normal[i + 1] = gy / len;
    normal[i + 2] = gz / len;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(p, 3));
  g.setAttribute("normal", new THREE.BufferAttribute(normal, 3));
  g.setIndex(index);
  return g;
}
