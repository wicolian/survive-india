// Rain for the night look, and marigold petals for a good deal. Both are off until asked for.
import * as THREE from "three/webgpu";
import { attribute, cameraProjectionMatrix, cameraViewMatrix, color, float, fract, positionGeometry, uv, vec3, vec4 } from "three/tsl";
import { dice, Kit } from "./kit";
import { shared, type N } from "./materials";

/** The graphics chip moves every drop. The script only turns it on. */
export function makeRain(count: number): THREE.Mesh {
  const rnd = dice(42);
  const seed = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) seed.set([(rnd() - 0.62) * 11, rnd(), 4.4 - rnd() * 17, 0.8 + rnd() * 0.5], i * 4);
  const quad = new THREE.PlaneGeometry(0.016, 0.42);
  const geo = new THREE.InstancedBufferGeometry();
  geo.setIndex(quad.index);
  geo.setAttribute("position", quad.getAttribute("position"));
  geo.setAttribute("uv", quad.getAttribute("uv"));
  geo.setAttribute("seed", new THREE.InstancedBufferAttribute(seed, 4));
  geo.instanceCount = count;
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  const s: N = attribute("seed", "vec4");
  const fall: N = float(1).sub(fract(s.y.add((shared.time as N).mul(s.w).mul(1.15)))).mul(7);
  const eye: N = cameraViewMatrix.mul(vec4(vec3(s.x, fall, s.z), 1));
  m.vertexNode = cameraProjectionMatrix.mul(vec4(eye.x.add(positionGeometry.x).add(positionGeometry.y.mul(0.05)), eye.y.add(positionGeometry.y), eye.z, 1));
  const v: N = uv().y;
  m.colorNode = color(0xbfd0ff).mul(v.mul(float(1).sub(v)).mul(4)).mul(0.46);
  const mesh = new THREE.Mesh(geo, m);
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.renderOrder = 6;
  return mesh;
}

export interface Petals { mesh: THREE.InstancedMesh; throwAt(x: number, y: number, z: number): void; update(dt: number): void }

export function makePetals(count: number): Petals {
  const g = new THREE.CircleGeometry(0.026, 7);
  g.scale(1, 0.62, 1);
  const m = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, roughness: 0.7 });
  m.emissiveNode = color(0x5a2600);
  const mesh = new THREE.InstancedMesh(g, m, count);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.visible = false;
  const rnd = dice(8), c = new THREE.Color();
  for (let i = 0; i < count; i++) mesh.setColorAt(i, c.set([0xff8a00, 0xffc400, 0xff5a1f, 0xfff0c0][i % 4]!));
  const p = new Float32Array(count * 3), v = new Float32Array(count * 3), spin = Float32Array.from({ length: count * 2 }, () => rnd() * 6 - 3);
  let age = 99;
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), at = new THREE.Vector3(), s = new THREE.Vector3();
  return {
    mesh,
    throwAt(x, y, z) {
      age = 0;
      mesh.visible = true;
      for (let i = 0; i < count; i++) {
        const a = rnd() * 6.283, r = 0.3 + rnd() * 0.8;
        p.set([x + (rnd() - 0.5) * 0.7, y + rnd() * 0.35, z + (rnd() - 0.5) * 0.7], i * 3);
        v.set([Math.cos(a) * r, 0.9 + rnd() * 1.5, Math.sin(a) * r], i * 3);
      }
    },
    update(dt) {
      if (!mesh.visible) return;
      age += dt;
      if (age > 4.6) { mesh.visible = false; return; }
      const drag = Math.exp(-dt * 1.7);
      for (let i = 0; i < count; i++) {
        const j = i * 3;
        v[j]! *= drag;
        v[j + 2]! *= drag;
        v[j + 1] = Math.max(-0.62, v[j + 1]! - 2.6 * dt); // a petal falls slowly
        const flutter = p[j + 1]! > 0.12 ? 1 : 0;
        p[j]! += (v[j]! + Math.sin(age * 3 + i) * 0.22 * flutter) * dt;
        p[j + 1] = Math.max(0.115, p[j + 1]! + v[j + 1]! * dt);
        p[j + 2]! += v[j + 2]! * dt;
        const turn = Math.min(age, 3.2);
        q.setFromEuler(e.set(flutter ? turn * spin[i * 2]! : -1.57, turn * spin[i * 2 + 1]!, i));
        const k = Math.min(1, age * 7) * Math.min(1, (4.6 - age) * 2.5);
        mesh.setMatrixAt(i, m4.compose(at.set(p[j]!, p[j + 1]!, p[j + 2]!), q, s.set(k, k, k)));
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}

/** Small round clouds from the exhaust: he drives away without you. */
export function makeSmoke(mat: THREE.Material): { mesh: THREE.InstancedMesh; puff(x: number, y: number, z: number, size?: number): void; update(dt: number): void } {
  const n = 12, mesh = new THREE.InstancedMesh(new Kit().ball(1, [0, 0, 0], { c: 0xb9b0ae, r: 1, g: 0.25 }, 1, 10).build(), mat, n);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.visible = false;
  const at = Array.from({ length: n }, () => new THREE.Vector4(0, 0, 0, 9)), m = new THREE.Matrix4(), sizes = new Array<number>(n).fill(1);
  let next = 0;
  return {
    mesh,
    puff(x, y, z, size = 1) { at[next]!.set(x, y, z, 0); sizes[next] = size; next = (next + 1) % n; mesh.visible = true; },
    update(dt) {
      if (!mesh.visible) return;
      let any = false;
      at.forEach((p, i) => {
        p.w += dt * (sizes[i]! > 1 ? 2 : 1); // a big one is a quick one
        const u = p.w / 1.3;
        if (u < 1) { any = true; p.y += dt * 0.32; p.z -= dt * 0.5 * (1 - u); }
        const s = u < 1 ? 0.13 * Math.sin(Math.PI * Math.min(1, u ** 0.6)) * (0.7 + (i % 3) * 0.2) * sizes[i]! : 0;
        mesh.setMatrixAt(i, m.makeScale(s, s, s).setPosition(p.x + Math.sin(i * 2.4) * 0.12 * u, p.y, p.z));
      });
      mesh.instanceMatrix.needsUpdate = true;
      mesh.visible = any;
    },
  };
}
