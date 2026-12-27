// All materials of the street, and the few numbers ("mood") that turn dusk into day or night.
import * as THREE from "three/webgpu";
import {
  attribute, cameraPosition, color, dot, faceDirection, float, fog, mix, normalWorld, normalWorldGeometry, positionLocal,
  positionWorld, pow, saturate, smoothstep, texture, uniform, vec2, vec3, normalize, max, exp, length, abs, fract, step,
  screenUV,
} from "three/tsl";
import { dice } from "./kit";
import type { Livery } from "./cities";
import { SUN } from "./layout";

// TSL nodes are chained freely here. Their generic types add noise and no safety.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type N = any;

export type Mood = "dusk" | "day" | "night" | "rain" | "first" | "home";

export interface MoodValues {
  top: number; mid: number; low: number; sun: number; cloud: number;
  sunPower: number; key: number; keyPower: number; rimPower: number;
  hemiSky: number; hemiGround: number; hemiPower: number;
  lamps: number; glow: number; env: number; fog: number; stars: number; exposure: number; wet: number;
}

export const MOODS: Record<Mood, MoodValues> = {
  dusk: {
    top: 0x10224f, mid: 0x46508f, low: 0xff8246, sun: 0xffa860, cloud: 0xff8a68, sunPower: 1,
    key: 0xffd0a0, keyPower: 3.1, rimPower: 1.9, hemiSky: 0x6f8ce0, hemiGround: 0x3a3040, hemiPower: 1.25,
    lamps: 1, glow: 1, env: 0.75, fog: 0.013, stars: 0.35, exposure: 1.05, wet: 1,
  },
  day: {
    top: 0x3f8fd8, mid: 0x8cc4ee, low: 0xf3e6cc, sun: 0xfff2d0, cloud: 0xffffff, sunPower: 0.4,
    key: 0xfff0d8, keyPower: 4.2, rimPower: 0.9, hemiSky: 0xbfdcff, hemiGround: 0x8a7a66, hemiPower: 1.7,
    lamps: 0.04, glow: 0.35, env: 0.9, fog: 0.008, stars: 0, exposure: 0.85, wet: 0.15,
  },
  first: {
    top: 0x508cb7, mid: 0xffc69d, low: 0xffae57, sun: 0xffc268, cloud: 0xffe7c7, sunPower: 1.6,
    key: 0xffdc9a, keyPower: 3.2, rimPower: 3.2, hemiSky: 0xc7daff, hemiGround: 0x8c7167, hemiPower: 1.45,
    lamps: 0.06, glow: 0.29, env: 0.85, fog: 0.034, stars: 0, exposure: 0.92, wet: 0.32,
  },
  home: {
    top: 0x020514, mid: 0x071431, low: 0x172f57, sun: 0x6984c4, cloud: 0x101c3a, sunPower: 0.04,
    key: 0xffce91, keyPower: 2.7, rimPower: 1.3, hemiSky: 0x597bde, hemiGround: 0x241d2a, hemiPower: 0.71,
    lamps: 0.18, glow: 0.57, env: 0.38, fog: 0.015, stars: 0.9, exposure: 1.05, wet: 0.18,
  },
  rain: {
    top: 0x142841, mid: 0x536f81, low: 0x7195a2, sun: 0x9ab7c2, cloud: 0x364957, sunPower: 0.1,
    key: 0xffdfae, keyPower: 2.6, rimPower: 0.8, hemiSky: 0x89b5db, hemiGround: 0x313748, hemiPower: 1.12,
    lamps: 0.76, glow: 1, env: 0.64, fog: 0.044, stars: 0, exposure: 1, wet: 1.75,
  },
  night: {
    top: 0x050a1f, mid: 0x111a3d, low: 0x39305a, sun: 0x5a4a78, cloud: 0x2c2c52, sunPower: 0.15,
    key: 0xffb066, keyPower: 2.3, rimPower: 0.9, hemiSky: 0x44548f, hemiGround: 0x2a2028, hemiPower: 0.9,
    lamps: 1.25, glow: 1.25, env: 0.55, fog: 0.026, stars: 0, exposure: 1.1, wet: 1.6,
  },
};

const U = {
  time: uniform(0),
  lamps: uniform(1),
  glow: uniform(1),
  fog: uniform(0.017),
  stars: uniform(0.3),
  sunPower: uniform(1),
  wet: uniform(1),
  top: uniform(new THREE.Color()),
  mid: uniform(new THREE.Color()),
  low: uniform(new THREE.Color()),
  sun: uniform(new THREE.Color()),
  cloud: uniform(new THREE.Color()),
  /** Low sun from behind. It is added in the materials, so it never lights the ground through the auto. */
  rim: uniform(new THREE.Color()),
  /** Where the auto is on the road: x, z and heading. The ground darkens under it. */
  auto: uniform(new THREE.Vector3()),
  /** Its dark patch: middle x and z, half width, half length. */
  shade: uniform(new THREE.Vector4(0, -0.02, 0.5, 0.98)),
  /** Paint of the auto or the taxi. */
  paintLow: uniform(new THREE.Color()),
  paintHigh: uniform(new THREE.Color()),
  paintLine: uniform(new THREE.Color()),
  paintLine2: uniform(new THREE.Color()),
  hood: uniform(new THREE.Color()),
  seam: uniform(new THREE.Color()),
};
export const shared = U;

export function applyLivery(l: Livery): void {
  U.paintLow.value.set(l.low);
  U.paintHigh.value.set(l.high);
  U.paintLine.value.set(l.line);
  U.paintLine2.value.set(l.line2);
  U.hood.value.set(l.hood);
  U.seam.value.set(l.seam);
}

export function applyMood(m: Mood, own?: Partial<MoodValues>): MoodValues {
  const v = m === "dusk" ? { ...MOODS.dusk, ...own } : MOODS[m];
  U.lamps.value = v.lamps;
  U.glow.value = v.glow;
  U.fog.value = v.fog;
  U.stars.value = v.stars;
  U.sunPower.value = v.sunPower;
  U.wet.value = v.wet;
  U.top.value.set(v.top);
  U.mid.value.set(v.mid);
  U.low.value.set(v.low);
  U.sun.value.set(v.sun);
  U.cloud.value.set(v.cloud);
  U.rim.value.set(v.low).multiplyScalar(v.rimPower);
  return v;
}

/** One small tiling noise picture, made here. r: soft clouds, g: medium, b: fine grain, a: streaks. */
export function makeNoise(size = 256): THREE.DataTexture {
  const rnd = dice(7);
  const layer = (cells: number, cellsY = cells) => {
    const grid = Float32Array.from({ length: cells * cellsY }, rnd);
    return (u: number, v: number) => {
      const x = u * cells, y = v * cellsY;
      const x0 = Math.floor(x), y0 = Math.floor(y);
      const fx = x - x0, fy = y - y0;
      const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
      const at = (i: number, j: number) => grid[(i % cells) + (j % cellsY) * cells]!;
      const a = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * sx;
      const b = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * sx;
      return a + (b - a) * sy;
    };
  };
  const sum = (list: ((u: number, v: number) => number)[]) => (u: number, v: number) => {
    let t = 0, w = 0, k = 1;
    for (const f of list) { t += f(u, v) * k; w += k; k *= 0.55; }
    return t / w;
  };
  const soft = sum([layer(4), layer(8), layer(16), layer(32)]);
  const medium = sum([layer(16), layer(32), layer(64)]);
  const fine = sum([layer(64), layer(128), layer(256)]);
  const streak = sum([layer(4, 24), layer(8, 48), layer(16, 96)]);
  const data = new Uint8Array(size * size * 4);
  const push = (v: number, gain: number) => Math.max(0, Math.min(255, ((v - 0.5) * gain + 0.5) * 255));
  for (let j = 0, i = 0; j < size; j++)
    for (let k = 0; k < size; k++, i += 4) {
      const u = k / size, v = j / size;
      data[i] = push(soft(u, v), 1.9);
      data[i + 1] = push(medium(u, v), 1.8);
      data[i + 2] = push(fine(u, v), 1.7);
      data[i + 3] = push(streak(u, v), 1.8);
    }
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

export function makeMaterials(noise: THREE.Texture) {
  const sunDir = vec3(...SUN).normalize();
  const col: N = attribute("color", "vec3");
  const surf: N = attribute("surf", "vec3");
  const bake: N = attribute("bake", "vec3");

  // ---- sky, and the haze that has the same colours
  const horizon = (dir: N): N => {
    const toSun: N = saturate(dot(normalize(vec3(dir.x, 0, dir.z)), normalize(vec3(sunDir.x, 0, sunDir.z))).mul(0.5).add(0.5));
    return mix(U.mid as N, U.low as N, pow(toSun, float(2.5)));
  };
  const skyColor = (dir: N): N => {
    const h: N = saturate(dir.y);
    const base: N = mix(horizon(dir), U.mid as N, smoothstep(0.03, 0.3, h));
    const up: N = mix(base, U.top as N, smoothstep(0.16, 0.62, h));
    const s: N = saturate(dot(dir, sunDir));
    const halo: N = (U.sun as N).mul(pow(s, float(24)).mul(0.4).add(pow(s, float(260)).mul(0.9))).mul(U.sunPower);
    return up.add(halo);
  };

  const sky = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, fog: false, depthWrite: false, transparent: false });
  {
    const d: N = normalize(positionLocal);
    const p: N = vec2(d.x, d.z).div(d.y.max(0).add(0.22));
    const drift: N = (U.time as N).mul(0.0015);
    const c1: N = texture(noise, p.mul(vec2(0.1, 0.16)).add(vec2(drift, 0.13))).r;
    const c2: N = texture(noise, p.mul(vec2(0.34, 0.6)).add(vec2(drift.mul(2), 0.4))).g;
    const cover: N = smoothstep(0.5, 0.82, c1.mul(0.72).add(c2.mul(0.3))).mul(smoothstep(0.03, 0.16, d.y));
    const lit: N = mix((U.cloud as N).mul(1.05), mix(U.top as N, U.cloud as N, float(0.45)), smoothstep(0.08, 0.5, d.y));
    const star: N = step(0.985, texture(noise, p.mul(1.7)).b).mul(smoothstep(0.25, 0.6, d.y)).mul(U.stars);
    const grain: N = texture(noise, screenUV.mul(vec2(3.1, 5.3))).b.sub(0.5).mul(0.012);
    sky.colorNode = mix(skyColor(d).add(star), lit, cover.mul(0.62)).add(grain);
  }

  const fogNode: N = (() => {
    const v: N = positionWorld.sub(cameraPosition);
    const dist: N = length(v);
    const amount: N = float(1).sub(exp(dist.sub(7).max(0).mul(U.fog).negate()));
    return fog(mix(horizon(v.div(dist)), U.mid as N, float(0.35)).mul(0.8), saturate(amount));
  })();

  const rimFrom = vec3(-0.52, 0.34, -0.78).normalize();
  /** Light from the sunset: a wash on faces that look at it, a bright line on edges. */
  const sunset = (base: N, line = 0.5): N => {
    const view: N = normalize(cameraPosition.sub(positionWorld));
    const face: N = saturate(dot(normalWorld, rimFrom).mul(0.85).add(0.15));
    const edge: N = pow(float(1).sub(saturate(dot(normalWorldGeometry, view))), float(4));
    return base.mul(U.rim).mul(face.mul(0.3)).add((U.rim as N).mul(edge).mul(face).mul(line * 0.22));
  };

  // ---- the shared material
  const kitLike = (opts: { soft?: boolean; side?: THREE.Side } = {}): THREE.MeshStandardNodeMaterial => {
    const m = new THREE.MeshStandardNodeMaterial({ side: opts.side ?? THREE.FrontSide });
    const dirt: N = texture(noise, positionLocal.xz.add(positionLocal.yy.mul(vec2(0.7, 0.4))).mul(0.55)).g;
    const base: N = col.mul(mix(float(opts.soft ? 0.94 : 0.86), float(opts.soft ? 1.04 : 1.08), dirt));
    m.colorNode = base;
    m.roughnessNode = saturate(surf.x.add(dirt.sub(0.5).mul(opts.soft ? 0.1 : 0.22)));
    m.metalnessNode = surf.y;
    m.emissiveNode = base.mul(bake).mul(U.lamps).add(col.mul(surf.z).mul(U.glow)).add(sunset(base.mul(float(1).sub(surf.y))));
    return m;
  };
  const kit = kitLike();

  // Skin and cloth: light bleeds a little around the edge, warm where the sun is behind.
  const soften = (m: THREE.MeshStandardNodeMaterial, base: N, extra?: N) => {
    const view: N = normalize(cameraPosition.sub(positionWorld));
    const rim: N = pow(float(1).sub(saturate(dot(normalWorldGeometry, view))), float(3));
    const facingSun: N = saturate(dot(view.negate(), sunDir)).mul(saturate(normalWorldGeometry.y.mul(0.4).add(0.75)));
    let e: N = base.mul(U.low as N).mul(rim).mul(facingSun).mul(0.9).add(sunset(base, 0.7));
    if (extra) e = e.add(extra);
    m.emissiveNode = e;
  };
  const flesh = kitLike({ soft: true });
  soften(flesh, col, col.mul(surf.z).mul(U.glow));

  // ---- auto paint: one colour below, one above, a line between. The line is drawn per pixel, so it stays sharp.
  const paint = new THREE.MeshStandardNodeMaterial();
  {
    const y: N = positionLocal.y;
    const wave: N = positionLocal.z.mul(0.06);
    const line: N = y.add(wave);
    const green: N = U.paintLow, yellow: N = U.paintHigh, cream: N = U.paintLine, red: N = U.paintLine2;
    const n: N = texture(noise, vec2(positionLocal.x.add(positionLocal.z), y).mul(0.8));
    let c: N = mix(green, yellow, smoothstep(0.738, 0.742, line));
    c = mix(c, cream, smoothstep(0.698, 0.702, line).mul(float(1).sub(smoothstep(0.738, 0.742, line))));
    c = mix(c, red, smoothstep(0.676, 0.68, line).mul(float(1).sub(smoothstep(0.69, 0.694, line))));
    const mud: N = smoothstep(0.62, 0.2, y.add(n.g.mul(0.24)));
    c = mix(c, color(0x3b2d24), mud.mul(0.75));
    const chips: N = smoothstep(0.8, 0.86, n.b).mul(smoothstep(0.55, 0.3, y));
    c = mix(c, color(0x2a1d18), chips.mul(0.6));
    paint.colorNode = c;
    paint.roughnessNode = mix(float(0.24).add(n.g.mul(0.12)), float(0.85), mud);
    paint.metalnessNode = float(0.05);
    paint.emissiveNode = sunset(c, 0.8);
    paint.envMapIntensity = 1.3;
  }

  // ---- the canvas hood
  const hood = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide });
  {
    const n: N = texture(noise, vec2(positionLocal.x, positionLocal.z.add(positionLocal.y)).mul(0.9));
    const seam: N = abs(fract(positionLocal.z.mul(2.1).add(0.13)).sub(0.5));
    const stitch: N = smoothstep(0.012, 0.03, seam);
    const outside: N = mix(U.seam as N, U.hood as N, stitch).mul(mix(float(0.86), float(1.06), n.g));
    const inside: N = color(0x2b2622);
    const out: N = smoothstep(-0.1, 0.1, faceDirection);
    hood.colorNode = mix(inside, outside, out);
    hood.roughnessNode = mix(float(0.95), float(0.42).add(n.g.mul(0.2)), out);
    // a little light comes through the cloth when the sun is behind it
    hood.emissiveNode = mix(color(0x5a3600).mul(U.sunPower).mul(0.35), sunset(outside, 0.5), out);
  }

  const glass = new THREE.MeshStandardNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide });
  glass.colorNode = color(0x9fc0c8);
  glass.roughnessNode = float(0.05);
  glass.metalnessNode = float(0.1);
  {
    const view: N = normalize(cameraPosition.sub(positionWorld));
    glass.opacityNode = pow(float(1).sub(saturate(abs(dot(normalWorld, view)))), float(2)).mul(0.5).add(0.07);
  }

  return { sky, fogNode, kit, flesh, paint, hood, glass, kitLike, soften, horizon, skyColor, max };
}
export type Materials = ReturnType<typeof makeMaterials>;
