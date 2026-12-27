// Only the scenery changes. One batch, in the same material as the rest of the corner.
import * as THREE from "three/webgpu";
import type { StreetLook } from "./api";
import { Kit, type Look, type V3 } from "./kit";
import { PAVE } from "./layout";

const steel: Look = { c: 0xced4d8, r: 0.25, m: 0.54, g: 0.42 };
const rubber: Look = { c: 0x171721 };

// Fold each pennant down the centre, with a slightly different curl at each tip.
function bunting(k: Kit) {
  const cloth = [0xff7115, 0xfff8df, 0x079354];
  for (const z of [-4.8, -12.8]) {
    const at = (u: number): V3 => [-9.2 + 13.8 * u, 5.35 - 5.5 * u * (1 - u), z - 3 * u];
    k.pipe([at(0), at(0.25), at(0.5), at(0.75), at(1)], 0.012, rubber, 4, 24);
    const flag = new THREE.BufferGeometry();
    for (let i = 0; i < 24; i++) {
      const [x, y, depth] = at((i + 0.5) / 24);
      const tip = [x + 0.09 * Math.cos(i * 4), y - 0.56 + 0.07 * Math.sin(i), depth + 0.1 * Math.sin(i * 9)];
      const fold = [x, y, depth + 0.05];
      const vertices = [...at((i + 0.08) / 24), ...tip, ...fold, ...fold, ...tip, ...at((i + 0.92) / 24)];
      flag.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
      flag.computeVertexNormals();
      k.put(flag, { c: cloth[i % 3]!, g: 0.6, r: 0.95 });
    }
  }
}

// A bat left against the stumps at the edge of the pavement.
function wicket(k: Kit) {
  const willow = { c: 0xe5bb80, r: 0.74 }, grip = { c: 0x17468c, r: 0.67 };
  const x = 1.12, z = -0.34;
  for (const i of [-1, 0, 1]) {
    k.cyl(0.017, 0.017, 0.7, [x + i * 0.076, PAVE + 0.35, z - i * 0.067], willow, undefined, 8);
  }
  k.bar([x - 0.09, 0.81, z + 0.08], [x + 0.09, 0.81, z - 0.08], 0.011, willow, 6);
  k.soft([0.12, 0.57, 0.048], [x + 0.06, PAVE + 0.29, z + 0.1], willow, [-0.15, 0.72, 0.14]);
  k.bar([x + 0.02, 0.65, z + 0.06], [x - 0.02, 0.96, z + 0.01], 0.024, grip);
  k.ball(0.046, [x + 0.1, PAVE + 0.046, z + 0.2], { c: 0xb82117, r: 0.36 }, 1, 12);
}

// An old two-colour petrol dispenser, with a rubber hose looped back on its hook.
function pump(k: Kit) {
  const red: Look = { c: 0xd22d1f, r: 0.36 }, cream: Look = { c: 0xffe3b8, r: 0.44 };
  const x = -3.33, z = -7.95;
  k.soft([1.05, 0.19, 2.4], [x, 0.095, z], rubber);
  k.soft([0.74, 1.2, 0.85], [x, 0.79, z], red, undefined, 0.09);
  k.soft([0.81, 0.84, 0.94], [x, 1.75, z], cream, undefined, 0.12);
  k.soft([0.05, 0.43, 0.72], [x + 0.4, 1.76, z], rubber);
  k.box([0.05, 0.22, 0.51], [x + 0.41, 1.8, z], { c: 0xc3e6c7, g: 0.6 });
  k.pipe([[x, 1.93, z + 0.4], [x, 1.6, z + 0.8], [x, 0.45, z + 0.72], [x + 0.38, 0.46, z + 0.51], [x + 0.4, 1.24, z + 0.34]], 0.042, rubber);
  k.soft([0.12, 0.34, 0.14], [x + 0.42, 1.25, z + 0.34], rubber, [-0.32, 0, 0]);
  k.cyl(0.07, 0.07, 0.3, [x, 2.26, z], steel);
  const face: V3 = [Math.PI / 2, 0, -0.58];
  k.cyl(0.38, 0.38, 0.17, [x, 2.73, z], red, face, 24);
  k.cyl(0.325, 0.325, 0.18, [x, 2.73, z], { ...cream, g: 0.65 }, face, 24);
  // The drop is painted on the round glass.
  k.ball(0.12, [x + 0.053, 2.68, z + 0.086], red, [1, 1, 0.7], 12);
  k.cyl(0, 0.115, 0.22, [x + 0.062, 2.82, z + 0.096], red, undefined, 12);
}

export function scenery(k: Kit, name: StreetLook) {
  if (name === "cricket") { bunting(k); wicket(k); }
  if (name === "queue") pump(k);
  if (name === "first") k.ball(1.55, [-25.5, 10.8, -38], { c: 0xffefbe, g: 30 }, 1, 32);
  if (name === "home") {
    // A stacked steel tiffin, clipped shut and ready to carry.
    const x = 1.12, z = -0.34;
    for (let i = 0; i < 3; i++) {
      k.cyl(0.124, 0.117, 0.085, [x, PAVE + 0.045 + i * 0.088, z], steel);
      k.cyl(0.132, 0.132, 0.014, [x, PAVE + 0.086 + i * 0.088, z], { c: 0x344054, m: 0.48 });
    }
    k.pipe([[x, PAVE, z - 0.13], [x, 0.4, z - 0.13], [x, 0.48, z], [x, 0.4, z + 0.13], [x, PAVE, z + 0.13]], 0.013, steel);
  }
}
