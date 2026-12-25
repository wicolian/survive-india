// The way to another city: a city bus drives past, close to the camera. For a moment it covers the picture,
// and behind it the street changes. There is no dark frame, and nobody sees a half-built street.
// With reduced motion the bus does not drive: its side fades in and out.
import * as THREE from "three/webgpu";
import { abs, color, float, floor, fract, length, max, mix, saturate, sin, smoothstep, uniform, uv, vec2, vec3, vec4, positionGeometry } from "three/tsl";
import type { N } from "./materials";

const LONG = 2; // how many screens wide the bus is after its nose has crossed the picture
const PACE = 4.6; // screens in a second

export interface Wipe {
  mesh: THREE.Mesh;
  /** Start, or join the bus that is on its way. The steps run one in each frame, only while the picture is covered. */
  go(steps: (() => void)[], paint: readonly [number, number]): void;
  update(dt: number, aspect: number): void;
  readonly busy: boolean;
}

export function makeWipe(calm: boolean): Wipe {
  const uWide = uniform(1), uNose = uniform(0), uFade = uniform(1), uLow = uniform(new THREE.Color()), uHigh = uniform(new THREE.Color());
  const mat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthTest: false, depthWrite: false, fog: false });
  mat.vertexNode = vec4(positionGeometry.xy, 0, 1);

  // `b`: metres along the bus, `y`: up. One unit is the height of the picture.
  const st: N = uv(), y: N = st.y, b: N = st.x.sub(uNose).mul(uWide);
  const cell: N = b.sub(0.1).div(0.44), id: N = floor(cell), cx: N = fract(cell).sub(0.5).mul(0.44), dice: N = fract(sin(id.mul(12.9898)).mul(43758.5453));
  const soft = 0.012;
  // windows with warm light and people in it
  const dx: N = abs(cx).sub(0.155), dy: N = abs(y.sub(0.66)).sub(0.115);
  const pane: N = smoothstep(soft, float(-soft), length(max(vec2(dx, dy), 0)).sub(0.03).add(max(dx, dy).min(0)));
  const px: N = cx.sub(dice.sub(0.5).mul(0.12)), py: N = y.sub(dice.mul(0.03));
  const head: N = smoothstep(0.05 + soft, 0.05, length(vec2(px, py.sub(0.655)))), back: N = smoothstep(0.11 + soft, 0.11, length(vec2(px, py.sub(0.5).mul(0.9))));
  const someone: N = max(head, back).mul(smoothstep(0.2, 0.24, dice));
  const inside: N = mix(color(0xffb765), color(0xffe2ae), smoothstep(0.55, 0.8, y)).mul(1.15);
  const seen: N = mix(inside, vec3(0.1, 0.055, 0.045), someone.mul(0.94));
  // paint: two colours, a cream line, soft light from above, dust below
  const line: N = smoothstep(0.018 + soft, 0.018, abs(y.sub(0.455)));
  const coat: N = mix(mix(uLow, uHigh, smoothstep(0.45, 0.46, y)), color(0xfff2d8), line);
  const seam: N = smoothstep(0.004, 0.0, abs(abs(cx).sub(0.22))).mul(0.25).oneMinus();
  const form: N = mix(float(0.34), float(0.95), smoothstep(0, 0.5, y)).add(smoothstep(0.1, 0, abs(y.sub(0.86))).mul(0.25));
  const wheel = (at: number): N => smoothstep(0.215 + soft, 0.215, length(vec2(b.sub(at), y.sub(-0.02))));
  const tyre: N = max(wheel(0.62), wheel(3.4));
  const body: N = mix(coat.mul(seam).mul(form), vec3(0.02, 0.018, 0.02), tyre);
  mat.colorNode = mix(body, seen, pane);
  // its nose and its tail are blurred by the speed
  mat.opacityNode = saturate(b.div(0.07)).mul(saturate(float(LONG).add(1).sub(st.x.sub(uNose)).mul(uWide).div(0.07))).mul(uFade);

  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 1000;
  let todo: (() => void)[] = [], waiting: { steps: (() => void)[]; paint: readonly [number, number] } | null = null;
  let way = -1, held = 0; // `way`: how many screens the nose has driven
  const COVERED = 1.12, OPEN = LONG + 0.88;
  const begin = (steps: (() => void)[], paint: readonly [number, number]) => { todo = steps; uLow.value.set(paint[0]); uHigh.value.set(paint[1]); way = 0; held = 0; };
  return {
    mesh,
    get busy() { return way >= 0; },
    go(steps, paint) {
      if (way < 0) begin(steps, paint);
      else if (way < COVERED) todo = steps; // nothing has changed yet: the bus brings the newer city
      else waiting = { steps, paint };
    },
    update(dt, aspect) {
      mesh.visible = way >= 0;
      if (way < 0) return;
      const covered = way >= COVERED && way <= OPEN;
      if (covered && held++ > 0) todo.shift()?.(); // one frame with the full cover first, then one step in each frame
      way += Math.min(dt, 0.05) * PACE;
      if (todo.length || held < 3) way = Math.min(way, held ? OPEN - 0.25 : COVERED + 0.02);
      if (way > LONG + 2.1) { way = -1; mesh.visible = false; if (waiting) { begin(waiting.steps, waiting.paint); waiting = null; } return; }
      uWide.value = aspect;
      if (calm) { uNose.value = -0.6; uFade.value = Math.min(1, way / COVERED, Math.max(0, (LONG + 2.1 - way) / 1.2)); }
      else uNose.value = 1 - way;
    },
  };
}
