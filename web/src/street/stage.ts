// The stage: renderer, light, camera, the frame loop, and the choice of quality.
import * as THREE from "three/webgpu";
import type { NpcState, StreetLook, StreetOptions } from "./api";
import { makeAuto } from "./auto";
import { LAMPS, lampHead, makeCorner, STALL } from "./corner";
import { makeDriver } from "./driver";
import { makeGround } from "./ground";
import { applyMood, makeMaterials, makeNoise, shared } from "./materials";
import { makeProps } from "./props";
import { makeTraffic } from "./traffic";
import { PAVE } from "./layout";
import { loadSignFont } from "./signs";

export interface Stage {
  quality: "high" | "low";
  firstFrame: Promise<void>;
  setScene(id: string): void;
  npc(s: NpcState): void;
  mouth(l: number): void;
  prop(kind: string | null): void;
  fare(n: number | null): void;
  sound(on: boolean): void;
  look(l: StreetLook): void;
  win(): Promise<void>;
  frame(c: { bottom?: number; right?: number } | null): void;
  pause(): void;
  resume(): void;
  dispose(): void;
}

const AZ = 0.72; // the camera stands on the pavement, a little in front of the auto
const FOV = 38;

export async function openStage(canvas: HTMLCanvasElement, opts: StreetOptions, fail: (why: unknown) => void): Promise<Stage> {
  const calm = opts.reducedMotion ?? matchMedia("(prefers-reduced-motion: reduce)").matches;
  const renderer = new THREE.WebGPURenderer({ canvas, antialias: true, forceWebGL: opts.backend === "webgl", powerPreference: "high-performance" });
  await Promise.all([renderer.init(), loadSignFont()]);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.3, 160);
  const noise = makeNoise();
  const mats = makeMaterials(noise);
  scene.fogNode = mats.fogNode;

  const sky = new THREE.Mesh(new THREE.SphereGeometry(120, 32, 20), mats.sky);
  sky.renderOrder = -10;
  scene.add(sky);

  // the street lamp over the player's shoulder: it lights the auto and fades before it reaches the shops
  const key = new THREE.SpotLight(0xffffff, 2, 13, 0.52, 0.9, 1.1);
  key.position.set(3.6, 5.6, 4.4);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.near = 3;
  key.shadow.camera.far = 13;
  key.shadow.normalBias = 0.035;
  key.shadow.bias = -0.0012;
  key.shadow.radius = 3;
  key.target.position.set(0, 0.8, 0);
  const hemi = new THREE.HemisphereLight();
  const bulb = new THREE.PointLight(0xffdcb0, 1.5, 3, 1.4);
  bulb.position.set(1.15, 1.6, 0.95);
  scene.add(key, key.target, hemi);

  const auto = makeAuto(mats);
  scene.add(auto.root);
  auto.body.add(bulb);
  const driver = makeDriver(mats, noise, calm);
  driver.root.position.set(0.33, 0.655, 0.0);
  auto.body.add(driver.root);

  const ground = makeGround(noise, mats, [
    { x: 1.4, z: 1.6, c: 0xffa24a, power: 1.1, size: 3.2 },
    ...LAMPS.map((l) => ({ x: lampHead(l)[0], z: l.z, c: 0xff9a3c, power: 1.5, size: 3.4 })),
    { x: STALL[0] + 1.2, z: STALL[2], c: 0xffb765, power: 1.3, size: 1.9 },
  ]);
  const corner = makeCorner(mats);
  scene.add(corner.group);
  const traffic = makeTraffic(mats, corner.halos);
  scene.add(traffic.group);
  scene.add(ground.mesh);
  ground.setMirror(opts.quality !== "low");

  const props = makeProps(mats, [1.13, PAVE, 0.3], 0.66, calm);
  scene.add(props.group);

  const pmrem = new THREE.PMREMGenerator(renderer);
  let env: THREE.RenderTarget | null = null;
  const setLook = (name: StreetLook) => {
    const v = applyMood(name);
    renderer.toneMappingExposure = v.exposure;
    key.color.set(v.key);
    key.intensity = v.keyPower * 9;
    hemi.color.set(v.hemiSky);
    hemi.groundColor.set(v.hemiGround);
    hemi.intensity = v.hemiPower;
    ground.rain.value = name === "night" ? 1 : 0;
    const box = new THREE.Scene();
    box.add(new THREE.Mesh(sky.geometry, mats.sky));
    const floor = new THREE.Mesh(new THREE.CircleGeometry(100, 24), new THREE.MeshBasicNodeMaterial({ color: v.hemiGround }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -1;
    box.add(floor);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), new THREE.MeshBasicNodeMaterial());
    (lamp.material as THREE.MeshBasicNodeMaterial).color.set(v.key).multiplyScalar(9 * Math.min(1, v.lamps + 0.3));
    lamp.position.set(5, 7, 6);
    box.add(lamp);
    env?.dispose();
    env = pmrem.fromScene(box, 0.02, 0.1, 200);
    scene.environment = env.texture;
    scene.environmentIntensity = v.env;
  };

  // ---- camera
  let cover: { bottom?: number; right?: number } | null = null;
  let zoom = 0, zoomTo = 0;
  const eye = new THREE.Vector3(), aim = new THREE.Vector3();
  const place = (t: number) => {
    const w = canvas.width / canvas.height;
    const tall = w < 0.9;
    const bottom = cover?.bottom ?? (tall ? 0.4 : 0), right = cover?.right ?? 0;
    const freeW = w * (1 - right), freeH = 1 - bottom;
    const tan = Math.tan((FOV * Math.PI) / 360);
    // how much street must fit in the free part, in metres at the driver
    const wide = 2.12 - zoom * 0.42, high = (tall ? 2.5 : 3.1) - zoom * 0.42;
    const dist = Math.max(wide / (2 * tan * freeW), high / (2 * tan * freeH));
    const mid = 1.36 + zoom * 0.05;
    const drift = calm ? 0 : 1;
    const az = AZ + Math.sin(t * 0.13) * 0.028 * drift;
    const lat = 0.13 + zoom * 0.12;
    aim.set(Math.cos(AZ) * lat, mid, -Math.sin(AZ) * lat);
    const up = 1.55 + Math.sin(t * 0.17 + 1) * 0.035 * drift;
    eye.set(aim.x + Math.sin(az) * dist, up, aim.z + Math.cos(az) * dist);
    camera.position.copy(eye);
    camera.up.set(0, 1, 0);
    camera.lookAt(aim);
    camera.aspect = w;
    // slide the picture so that the driver is in the middle of the part the app leaves free
    camera.setViewOffset(1000 * w, 1000, right * 500 * w, bottom * 500, 1000 * w, 1000);
    camera.updateProjectionMatrix();
  };

  const resize = () => {
    const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setSize(w, h, false);
  };
  const watcher = new ResizeObserver(resize);
  watcher.observe(canvas);
  resize();

  let time = 0, last = 0, painted: () => void;
  const firstFrame = new Promise<void>((r) => { painted = r; });
  let frames = 0;
  const tick = (ms: number) => {
    const dt = Math.min(0.1, last ? (ms - last) / 1000 : 1 / 60);
    last = ms;
    time += dt;
    shared.time.value = time;
    zoom += (zoomTo - zoom) * (1 - Math.exp(-dt * 2.4));
    place(time);
    driver.update(time, dt, camera.position, auto.gripLeft, auto.gripRight);
    props.update(time, dt);
    traffic.update(time, dt);
    corner.halos.place(0, auto.root.position.x, 0.74, auto.root.position.z + 1.16, 0.55, 0.7);
    auto.charm.rotation.z = Math.sin(time * 1.7) * 0.06;
    renderer.render(scene, camera);
    if (++frames === 2) painted();
  };
  setLook("dusk");
  try { await renderer.compileAsync(scene, camera); } catch { /* the first frame compiles instead */ }
  renderer.setAnimationLoop(tick);

  void fail;
  return {
    quality: opts.quality === "low" ? "low" : "high",
    firstFrame,
    setScene() {},
    npc(s) { driver.setState(s); zoomTo = s === "listening" || s === "confused" ? 1 : s === "talking" || s === "annoyed" || s === "happy" ? 0.6 : 0; },
    mouth: driver.mouth,
    prop(kind) { driver.attend(props.show(kind) ? props.spot : null); },
    fare: auto.meter.set,
    sound() {},
    look: setLook,
    win: () => Promise.resolve(),
    frame(c) { cover = c; },
    pause() { void renderer.setAnimationLoop(null); },
    resume() { last = 0; void renderer.setAnimationLoop(tick); },
    dispose() { void renderer.setAnimationLoop(null); watcher.disconnect(); renderer.dispose(); },
  };
}
