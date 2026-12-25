// What the wet road reflects.
// A true mirror draws the whole street twice in every frame. The shops never move, so each side of the
// street is photographed once, flat, and the road traces every reflected ray into those two pictures.
import * as THREE from "three/webgpu";
import { float, mix, saturate, smoothstep, texture, uniform, vec2, vec4 } from "three/tsl";
import { FAR_FRONT } from "./layout";
import type { N } from "./materials";

const Z0 = -46, Z1 = 9, TOP = 7.6; // the part of the street that is in the pictures
const FAR_X = FAR_FRONT + 0.35, NEAR_X = 4.4;

export interface Facades {
  /** Take both pictures again. Needed when the light or the city changes. */
  shoot(renderer: THREE.WebGPURenderer, scene: THREE.Scene, only: THREE.Object3D[]): void;
  /** Colour seen from a point on the road along `dir`. `blur` is a mip level. `sky` fills the gaps. */
  look(from: N, dir: N, blur: N, sky: N): N;
  dispose(): void;
}

export function makeFacades(): Facades {
  const target = () => {
    const t = new THREE.RenderTarget(1024, 256, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: true });
    t.texture.wrapS = t.texture.wrapT = THREE.ClampToEdgeWrapping;
    return t;
  };
  const far = target(), near = target();
  const taken = uniform(0); // before the pictures are taken the road shows the sky only
  const cam = new THREE.OrthographicCamera((Z0 - Z1) / 2, (Z1 - Z0) / 2, TOP / 2, -TOP / 2, 0.01, 30);

  // u runs from Z1 to Z0 in the far picture (camera looks to -X, its right hand points to -Z), and the other way in the near one
  const read = (map: THREE.Texture, planeX: number, flip: boolean) => (from: N, dir: N, blur: N): N => {
    const t: N = float(planeX).sub(from.x).div(dir.x);
    const y: N = dir.y.mul(t), z: N = from.z.add(dir.z.mul(t));
    const u: N = flip ? z.sub(Z0).div(Z1 - Z0) : float(Z1).sub(z).div(Z1 - Z0);
    const st: N = vec2(u, y.div(TOP).oneMinus()); // render targets are stored top down
    const s: N = texture(map, st).level(blur);
    const inside: N = smoothstep(0, 0.03, u).mul(smoothstep(1, 0.97, u)).mul(smoothstep(1, 0.9, y.div(TOP)));
    return vec4(s.rgb.mul(inside), s.a.mul(inside));
  };
  const seeFar = read(far.texture, FAR_X, false), seeNear = read(near.texture, NEAR_X, true);

  return {
    shoot(renderer, scene, only) {
      const hidden: THREE.Object3D[] = [];
      for (const o of scene.children) if (o.visible && !only.includes(o) && !(o as THREE.Light).isLight) { o.visible = false; hidden.push(o); }
      const fog = scene.fogNode, clear = renderer.getClearAlpha(), before = renderer.getRenderTarget();
      scene.fogNode = null;
      renderer.setClearAlpha(0);
      for (const [t, x, at] of [[far, -4, -1], [near, -4, 1]] as const) {
        cam.position.set(x, TOP / 2, (Z0 + Z1) / 2);
        cam.lookAt(x + at, TOP / 2, (Z0 + Z1) / 2);
        cam.updateMatrixWorld();
        renderer.setRenderTarget(t);
        renderer.render(scene, cam);
      }
      renderer.setRenderTarget(before);
      renderer.setClearAlpha(clear);
      scene.fogNode = fog;
      for (const o of hidden) o.visible = true;
      taken.value = 1;
    },
    look(from, dir, blur, sky) {
      const toFar: N = saturate(dir.x.negate().mul(400)); // 1 when the ray goes to the far side
      const a: N = seeFar(from, vec4(dir.x.min(-0.002), dir.y, dir.z, 0), blur), b: N = seeNear(from, vec4(dir.x.max(0.002), dir.y, dir.z, 0), blur);
      const hit: N = mix(b, a, toFar);
      return hit.rgb.mul(taken).add(sky.mul((hit.a as N).mul(taken).oneMinus()));
    },
    dispose() { far.dispose(); near.dispose(); },
  };
}
