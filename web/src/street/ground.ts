// The ground: wet asphalt, a worn pavement, puddles that show the street upside down.
import * as THREE from "three/webgpu";
import {
  abs, cameraPosition, color, dot, float, fract, max, min, mix, normalize, positionWorld, pow, reflector, saturate, smoothstep, step, texture, uniform, vec2, vec3, exp, cos, sin,
} from "three/tsl";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { FAR_KERB, KERB, PAVE, ROAD_MID } from "./layout";
import { shared, type Materials, type N } from "./materials";

export interface Pool { x: number; z: number; c: number; power: number; size: number }

export interface Ground {
  mesh: THREE.Mesh;
  /** Real reflections cost a second look at the scene. Off: only the sky and lamp streaks remain. */
  setMirror(on: boolean): void;
  rain: { value: number };
}

export function makeGround(noise: THREE.Texture, mats: Materials, pools: Pool[]): Ground {
  const uRain = uniform(0);
  const mirror: N = reflector({ resolutionScale: 0.38, generateMipmaps: true, bounces: false });
  mirror.target.rotateX(-Math.PI / 2);

  const build = (withMirror: boolean): THREE.MeshStandardNodeMaterial => {
    const m = new THREE.MeshStandardNodeMaterial();
    const w: N = positionWorld;
    const p: N = vec2(w.x, w.z);
    const big: N = texture(noise, p.mul(0.045));
    const mid: N = texture(noise, p.mul(0.31));
    const fine: N = texture(noise, p.mul(1.9));
    const onRoad: N = step(FAR_KERB, w.x).mul(step(w.x, KERB));

    // asphalt: dark, with pale stones, patches and a worn centre line
    let road: N = mix(color(0x0e0f13), color(0x201f24), mid.r.mul(0.6).add(fine.b.mul(0.5)));
    road = mix(road, color(0x5a5450), smoothstep(0.74, 0.86, fine.b).mul(0.35));
    road = mix(road, color(0x0c0d11), smoothstep(0.66, 0.7, big.g).mul(0.55));
    const wear: N = smoothstep(0.28, 0.55, fine.g);
    const dash: N = smoothstep(0.075, 0.06, abs(w.x.sub(ROAD_MID))).mul(step(0.45, fract(w.z.mul(0.2)))).mul(wear);
    const edge: N = smoothstep(0.05, 0.04, abs(w.x.sub(KERB - 0.28))).mul(wear).mul(0.8);
    road = mix(road, color(0xd9d2c4), dash.mul(0.8));
    road = mix(road, color(0xd8a21c), edge.mul(0.7));

    // pavement: interlocking red and grey blocks, the kind that never sits level
    const g: N = p.mul(vec2(4.2, 4.2));
    const row: N = g.y.floor();
    const bx: N = fract(g.x.mul(0.5).add(row.mul(0.5))), by: N = fract(g.y);
    const joint: N = max(smoothstep(0.035, 0.015, min(bx, float(1).sub(bx))), smoothstep(0.07, 0.03, min(by, float(1).sub(by))));
    const id: N = fract(sin(dot(vec2(g.x.mul(0.5).add(row.mul(0.5)).floor(), row), vec2(12.9898, 78.233))).mul(43758.5453));
    let pave: N = mix(color(0x6d4a40), color(0x5c5651), step(0.58, id)).mul(id.mul(0.35).add(0.72)).mul(mid.g.mul(0.5).add(0.7));
    pave = mix(pave, color(0x1d1a19), joint.mul(0.8));
    let c: N = mix(pave, road, onRoad);

    // water: deep in the low spots, a thin film everywhere else
    const low: N = big.r.mul(0.62).add(mid.r.mul(0.3)).add(smoothstep(0.9, 0.0, abs(w.x.sub(KERB - 0.5))).mul(0.12));
    const wetness: N = shared.wet;
    const puddle: N = smoothstep(float(0.72).sub(wetness.mul(0.17)), float(0.78).sub(wetness.mul(0.15)), low).mul(saturate(wetness.mul(1.6)));
    const film: N = saturate(wetness.mul(0.75)).mul(mix(float(0.55), float(1), onRoad));
    c = c.mul(mix(float(1), float(0.55), max(film.mul(0.75), puddle)));

    // shade under the auto. It moves with it.
    const a: N = shared.auto;
    const dx: N = w.x.sub(a.x), dz: N = w.z.sub(a.y);
    const ca: N = cos(a.z), sa: N = sin(a.z);
    const lx: N = dx.mul(ca).sub(dz.mul(sa)), lz: N = dx.mul(sa).add(dz.mul(ca));
    const box: N = vec2(max(abs(lx).sub(0.5), 0), max(abs(lz.add(0.02)).sub(0.98), 0)).length();
    const shade: N = float(1).sub(exp(box.mul(-4.2)).mul(0.86));
    c = c.mul(shade);

    // light that the lamps leave on the ground
    let light: N = vec3(0, 0, 0);
    for (const l of pools) {
      const d: N = p.sub(vec2(l.x, l.z)).length().div(l.size);
      light = light.add(vec3(...new THREE.Color(l.c).toArray()).mul(exp(d.mul(d).negate()).mul(l.power)));
    }
    m.colorNode = c;
    const ripples: N = texture(noise, p.mul(1.3).add(vec2(shared.time.mul(0.35), shared.time.mul(0.21)))).b.sub(0.5).mul(uRain);

    const view: N = normalize(cameraPosition.sub(w));
    const grazing: N = pow(float(1).sub(saturate(view.y)), float(3.2));
    const shine: N = max(puddle.mul(0.95), film.mul(0.62).mul(fine.g.mul(0.7).add(0.55)));
    let e: N = c.mul(light).mul(shared.lamps).mul(2.1);
    if (withMirror) {
      const jitter: N = vec2(fine.g.sub(0.5), mid.b.sub(0.5)).mul(mix(float(0.03), float(0.004), puddle)).add(vec2(ripples.mul(0.03), ripples.mul(0.05)));
      const base: N = mirror.uvNode.add(jitter);
      const blur: N = mix(float(3.2), float(0.6), puddle);
      // wet asphalt pulls reflections into long vertical strokes
      const smear: N = mix(float(0.05), float(0.004), puddle);
      const s1: N = mirror.sample(base).level(blur);
      const s2: N = mirror.sample(base.add(vec2(0, smear))).level(blur);
      const s3: N = mirror.sample(base.sub(vec2(0, smear))).level(blur);
      const seen: N = s1.rgb.mul(0.4).add(s2.rgb.mul(0.3)).add(s3.rgb.mul(0.3));
      e = e.add(seen.mul(shine).mul(grazing.mul(0.9).add(0.14)).mul(mix(float(0.6), float(1), shade)));
      m.roughnessNode = mix(float(0.9), float(0.55), film);
      m.envMapIntensity = 0.1;
    } else {
      const d: N = view.negate();
      const up: N = normalize(vec3(d.x, abs(d.y).add(ripples.mul(0.2)), d.z));
      e = e.add(mats.horizon(up).mul(shine).mul(grazing).mul(0.5).mul(shade));
      m.roughnessNode = mix(mix(float(0.85), float(0.42), film), float(0.08), puddle);
      m.envMapIntensity = 0.8;
    }
    m.emissiveNode = e;
    return m;
  };

  // three strips: the road, and a pavement on each side that is one kerb higher
  const strip = (x0: number, x1: number, y: number) => {
    const g = new THREE.PlaneGeometry(x1 - x0, 130, 8, 24);
    g.rotateX(-Math.PI / 2);
    return g.translate((x0 + x1) / 2, y, -42);
  };
  const geo = mergeGeometries([strip(FAR_KERB, KERB, 0), strip(KERB, 60, PAVE), strip(-60, FAR_KERB, PAVE)]);
  const mesh = new THREE.Mesh<THREE.BufferGeometry, THREE.Material>(geo, build(false));
  mesh.receiveShadow = true;
  const target = mirror.target as THREE.Object3D;
  let rich: THREE.Material | null = null;
  const plain = mesh.material;
  return {
    mesh,
    rain: uRain,
    setMirror(on) {
      if (on && !rich) {
        rich = build(true);
        target.position.set(0, 0, 0);
        mesh.parent?.add(target);
      }
      mesh.material = on ? rich! : plain;
    },
  };
}
