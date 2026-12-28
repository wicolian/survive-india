// The stage: renderer, light, camera, the frame loop, and the choice of quality.
import * as THREE from "three/webgpu";
import type { NpcState, StreetLook, StreetOptions } from "./api";
import { makeAuto, makeMeter, type Ride } from "./auto";
import { makeCart } from "./cart";
import { cityOf, heardIn, type City } from "./cities";
import { LAMPS, lampHead, makeCorner, STALL } from "./corner";
import { makeCrowd } from "./crowd";
import { BAR, pulse, shotAt, styleOf, type Song } from "./dance";
import { makeDriver } from "./driver";
import { makeGround } from "./ground";
import { makeLiteral, type BigMood } from "./literal";
import { makeFacades } from "./mirror";
import { applyMood, MOODS, makeMaterials, makeNoise, shared } from "./materials";
import { makeTaxi, prepareTaxi } from "./taxi";
import { makeProps, type PropKind } from "./props";
import { makeSound, PROP_SOUND } from "./sound";
import { makePetals, makeRain, makeSmoke } from "./weather";
import { makeTraffic } from "./traffic";
import { PAVE } from "./layout";
import { loadSignFont, makeSigns } from "./signs";
import { makeWipe } from "./wipe";

export interface Stage {
  quality: "high" | "low";
  firstFrame: Promise<void>;
  setScene(id: string): void;
  npc(s: NpcState, atOnce?: boolean): void;
  mouth(l: number): void;
  calmed(): void;
  warm(): void;
  nod(kind: "nod" | "tilt"): void;
  prop(kind: string | null): void;
  big(kind: string | null, mood?: BigMood): void;
  prepareBig(kinds: readonly string[]): Promise<void>;
  after(f: (() => void) | null): void;
  fare(n: number | null): void;
  sound(on: boolean): void;
  stream(): MediaStream | null;
  look(l: StreetLook): void;
  win(): Promise<void>;
  dance(song: Song | null): void;
  frame(c: { bottom?: number; right?: number; top?: number } | null): void;
  pause(): void;
  resume(): void;
  dispose(): void;
}

const AZ = 0.72; // the camera stands on the pavement, a little in front of the auto
const FOV = 38;
/** An angry driver stands here, close to the player, and the camera turns this way to him. */
const CLOSE = new THREE.Vector3(1.5, 0.69 + PAVE, 1.62), CLOSE_AZ = 0.3;
/** Where the cloud stands when a driver gets into a closed car. */
const DOOR = [[0.8, 0.5, 0.62], [0.92, 0.62, 0.2], [0.86, 0.84, 0.76], [0.98, 0.9, 0.46], [0.9, 1.04, 0.12], [0.88, 1.18, 0.7], [0.94, 1.3, 0.34], [0.84, 1.5, 0.54]] as const;
/** From his seat, his car or his cart to that place, over the ground. */
const WALK: Record<City["vehicle"]["kind"], [number, number][]> = {
  auto: [[0.86, 0.36], [0.98, 0.95]],
  taxi: [[0.76, 0.12], [1.1, 0.8]],
  fruit: [[-0.3, -0.36], [-0.34, 0.5], [0.1, 1.22], [0.8, 1.5]],
  flowers: [[-0.3, -0.36], [-0.34, 0.5], [0.1, 1.22], [0.8, 1.5]],
};

export async function openStage(canvas: HTMLCanvasElement, opts: StreetOptions, fail: (why: unknown) => void, wanted: () => string): Promise<Stage> {
  const t0 = performance.now(), marks: string[] = [];
  const mark = (what: string) => { if (opts.lab) marks.push(`${what} ${Math.round(performance.now() - t0)}`); };
  const calm = opts.reducedMotion ?? matchMedia("(prefers-reduced-motion: reduce)").matches;
  // Every browser on an iPhone is Safari inside. Its WebGPU is young, and when it fails it shows a black picture and no error.
  // WebGL 2 is just as fast for this street, so there it always gets that.
  const old = opts.backend === "webgl" || /^Apple/.test(navigator.vendor);
  const renderer = new THREE.WebGPURenderer({ canvas, antialias: opts.lab?.smooth ?? true, forceWebGL: old, powerPreference: "high-performance" });
  await Promise.all([renderer.init(), loadSignFont(cityOf(wanted()).script)]);
  let city = cityOf(wanted());
  mark("device");
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.3, 160);
  const noise = makeNoise();
  const mats = makeMaterials(noise);
  scene.fogNode = mats.fogNode;

  const sky = new THREE.Mesh(new THREE.SphereGeometry(120, 32, 20), mats.sky);
  sky.renderOrder = 3; // after everything solid: hidden sky costs nothing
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
  key.shadow.autoUpdate = false;
  key.target.position.set(0, 0.8, 0);
  const hemi = new THREE.HemisphereLight();
  const bulb = new THREE.PointLight(0xffdcb0, 1.5, 3, 1.4);
  bulb.position.set(1.15, 1.6, 0.95);
  scene.add(key, key.target, hemi);

  // The scene is built in parts, with a short breath between them, so that the app stays quick to the touch.
  const breath = () => new Promise<void>((r) => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); r(); }; c.port2.postMessage(0); });
  await breath();
  const meter = makeMeter(mats.kit);
  const boards = makeSigns(1024, 512, (s) => (s.w > 0.8 ? 900 : 1000)); // the lettering on whatever stands here
  boards.mesh.renderOrder = 1;
  const rides: Partial<Record<City["vehicle"]["kind"], Ride>> = {};
  const rideFor = (c: City): Ride => {
    const kind = c.vehicle.kind;
    return (rides[kind] ??= kind === "taxi" ? makeTaxi(mats, meter, boards) : kind === "auto" ? makeAuto(mats, meter, boards) : makeCart(kind, mats, meter, boards));
  };
  let ride = rideFor(city);
  mark("auto");
  await breath();
  const driver = makeDriver(mats, noise, calm);
  mark("driver");

  await breath();
  const facades = makeFacades();
  const ground = makeGround(noise, mats, [
    { x: 1.4, z: 1.6, c: 0xffa24a, power: 1.1, size: 3.2 },
    ...LAMPS.map((l) => ({ x: lampHead(l)[0], z: l.z, c: 0xff9a3c, power: 1.5, size: 3.4 })),
    { x: STALL[0] + 1.2, z: STALL[2], c: 0xffb765, power: 1.3, size: 1.9 },
  ], facades);
  const corner = makeCorner(mats);
  scene.add(corner.group);
  const [show] = await Promise.all([corner.dress(city, breath), loadSignFont(city.script)]);
  mark("corner");
  await breath();
  const traffic = makeTraffic(mats, corner.halos);
  const sound = makeSound();
  traffic.onTrain = () => sound.play("metro", 0, -0.35);
  const crowd = makeCrowd(mats, calm);
  scene.add(traffic.group, crowd.group);
  // ---- on his seat, or on his feet beside the car. `aboard` runs from 0 to 1 while he gets in.
  let frames = 0;
  let state: NpcState = "idle";
  let trip: "here" | "going" | "away" | "coming" = "here", aboard = 1, aboardTo = 1;
  // `near` runs from 0 to 1 while he walks from there to the player. Only an angry driver does that.
  let cross = false, near = 0, sigh = 0, steps = 0, close = 0;
  // The song of a good deal: he comes out and dances. `beat` counts from his first word, `film` is how much of the camera it has.
  let song: Song | null = null, beat = -9, lastHit = 16, film = 0;
  const walks = Object.fromEntries(Object.entries(WALK).map(([k, p]) => [k, new THREE.CatmullRomCurve3([...p.map(([x, z]) => new THREE.Vector3(x, 0, z)), new THREE.Vector3(CLOSE.x, 0, CLOSE.z)])])) as Record<City["vehicle"]["kind"], THREE.CatmullRomCurve3>;
  const ground2 = (x: number) => 0.69 + PAVE * Math.max(0, Math.min(1, (x - 0.86) / 0.16)); // the hip of a person who stands on the road, or on the pavement
  const foot = new THREE.Vector3(), ahead = new THREE.Vector3();
  const seat = (v: 0 | 1) => { aboard = aboardTo = v; settle(); };
  const settle = () => {
    const root = driver.root;
    if (aboard < 1) {
      const u = aboard, e = u * u * (3 - 2 * u);
      const [ox, oz] = WALK[city.vehicle.kind][0]!;
      if (ride.stand) foot.copy(ride.stand); else foot.set(ox, ground2(ox), oz);
      if (root.parent !== scene) scene.add(root);
      root.position.lerpVectors(foot, ride.seat, e);
      const hop = Math.sin(Math.PI * u);
      root.position.y += hop * (ride.walks ? 0.03 : ride.stand ? 0.22 : 0.1);
      root.position.x -= hop * (ride.walks ? 0.2 : 0); // around the corner of the cart
      root.scale.setScalar(1 - hop * (ride.walks ? 0 : ride.stand ? 0.24 : 0.12));
      if (near > 0) { walks[city.vehicle.kind].getPointAt(near, foot); root.position.set(foot.x, ground2(foot.x), foot.z); }
    } else {
      if (root.parent !== ride.body) ride.body.add(root);
      root.position.copy(ride.seat);
      root.scale.setScalar(1);
    }
    driver.stand(Boolean(ride.walks) || aboard < 0.5, trip === "going" && Boolean(ride.stand) && !angryExit && aboard === 0);
  };
  /** The change, in steps: a bus hides the street while they run, one in each frame. */
  const dress = (c: City, showCorner: () => void): (() => void)[] => [() => {
    city = c;
    showCorner();
    traffic.dress(c);
    sound.city(c.id);
  }, () => {
    const next = rideFor(c);
    next.root.visible = ride.root.visible;
    next.root.position.copy(ride.root.position);
    if (ride !== next) scene.remove(ride.root);
    ride = next;
    scene.add(ride.root);
    ride.body.add(bulb);
    const [bx, by, bz, power] = ride.bulb ?? [1.15, 1.6, 0.95, 1.5];
    bulb.position.set(bx, by, bz);
    bulb.intensity = power;
    ride.dress(c);
    shared.shade.value.set(...ride.shade);
    near = close = sigh = film = 0;
    song = null;
    driver.dance(null);
    crowd.clear();
    traffic.carryOn();
    if (state !== "angry") { cross = false; driver.cross(false); }
    seat(trip === "here" && ride.stand ? 0 : 1);
    driver.dress(c.driver);
    if (frames > 40) idle();
  }];
  for (const step of dress(city, show)) step();
  scene.add(ground.mesh);

  const props = makeProps(mats, [1.13, PAVE, 0.3], 0.66, calm);
  let shown: PropKind | null = null;
  props.onGone = () => driver.attend(null);
  scene.add(props.group);

  const rain = makeRain(450);
  const big = makeLiteral(mats, calm, {
    beat(n, kind, mood, at) {
      if (n === 0) {
        if (mood === "slip") driver.attend(big.spot); // when you are right he looks at you
        for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; smoke.puff(at.x + Math.cos(a) * 0.7, (mood === "slip" ? big.roof.y - 0.12 : PAVE) + 0.05, at.z + Math.sin(a) * 0.8, 0.7); }
        if (!calm) { // the auto goes down on its springs, and everything on it that is loose jumps
          nodSpeed += mood === "slip" ? -1.15 : 0.55;
          if (mood === "slip") { jumpSpeed = 1.5; tossSpeed = 1.5; traffic.startle(); }
        }
        sound.play("thud", 0, 0.3);
      } else if (mood === "slip") { if (!calm) { nodSpeed -= 0.3; tossSpeed += 0.6; } sound.play("pop", 0, 0.3, n === 1 ? 0.8 : 0.62); }
      if (n === (mood === "slip" ? 2 : 0) && kind in PROP_SOUND) sound.play(PROP_SOUND[kind as PropKind], 0.12, 0.3, mood === "slip" ? 0.72 : 1);
    },
    gone: () => driver.attend(null),
  });
  scene.add(big.group);
  const petals = makePetals(80);
  const wipe = makeWipe(calm);
  const smoke = makeSmoke(mats.kit);
  let puffIn = 0;
  scene.add(rain, petals.mesh, smoke.mesh, wipe.mesh);
  mark("traffic, props");

  await breath();
  const pmrem = new THREE.PMREMGenerator(renderer);
  let env: THREE.RenderTarget | null = null;
  let mood = MOODS.dusk, lookNow: StreetLook = "dusk", shootAt = 3;
  // A small dark room with this sky, the ground and the street lamp: the light that everything shiny reflects.
  // The room and its picture are used again for each look and each city. A new picture would build every material again.
  const box = new THREE.Scene();
  const floorMat = new THREE.MeshBasicNodeMaterial(), lampMat = new THREE.MeshBasicNodeMaterial();
  const floor = new THREE.Mesh(new THREE.CircleGeometry(100, 24), floorMat), lamp = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), lampMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -1;
  lamp.position.set(5, 7, 6);
  box.add(new THREE.Mesh(sky.geometry, mats.sky), floor, lamp);
  const setLook = (name: StreetLook) => {
    lookNow = name;
    const light = name === "queue" ? "day" : name === "cricket" ? "dusk" : name;
    const v = (mood = applyMood(light, city.dusk));
    rain.visible = light === "night" || light === "rain";
    sound.look(light);
    const market = !!ride.walks;
    corner.look(name, market);
    traffic.look(name, market);
    renderer.toneMappingExposure = v.exposure;
    key.color.set(v.key);
    key.intensity = v.keyPower * 9;
    hemi.color.set(v.hemiSky);
    hemi.groundColor.set(v.hemiGround);
    hemi.intensity = v.hemiPower;
    ground.rain.value = rain.visible ? 1 : 0;
    floorMat.color.set(v.hemiGround);
    lampMat.color.set(v.key).multiplyScalar(9 * Math.min(1, v.lamps + 0.3));
    env = pmrem.fromScene(box, 0.02, 0.1, 200, env ? { renderTarget: env as THREE.CubeRenderTarget } : {});
    scene.environment = env.texture;
    scene.environmentIntensity = v.env;
    if (frames > 1) shootAt = frames + 1; // the road reflects the new light one frame later
  };

  // ---- camera
  let cover: { bottom?: number; right?: number; top?: number } | null = null;
  let zoom = 0, zoomTo = 0, guest = 0; // guest: 1 while a thing stands on the crates
  const eye = new THREE.Vector3(), aim = new THREE.Vector3(), v = new THREE.Vector3();
  const place = (t: number, swing: number) => {
    const w = canvas.width / canvas.height;
    if (opts.pavement) {
      const { distance, turn, step } = opts.pavement;
      const x = 2.12 + 0.24 * Math.sin(distance * 0.65);
      const y = 1.61 + (calm ? 0 : Math.sin(step) * 0.024);
      const z = distance + 1.72;
      camera.fov = w < 0.85 ? 64 : 51;
      camera.position.set(x, y, z);
      const bearing = Math.atan2(x - 0.23, z - 0.24) + turn;
      camera.lookAt(x - Math.sin(bearing), y - 0.11 / (1 + distance * 0.28), z - Math.cos(bearing));
      camera.aspect = w;
      camera.updateProjectionMatrix();
      return;
    }
    const tall = w < 0.9;
    const bottom = cover?.bottom ?? (tall ? 0.4 : 0), right = cover?.right ?? 0, top = (cover?.top ?? 0) * Math.min(1, big.room * 10);
    const freeW = w * (1 - right), freeH = 1 - bottom - top;
    const tan = Math.tan((FOV * Math.PI) / 360);
    // how much street must fit in the free part, in metres at the driver
    const face = close * close * (3 - 2 * close);
    const mixed = (a: number, b: number) => a + (b - a) * face;
    const wide = mixed(2.5 - zoom * 0.66 + guest * 0.1 + big.room * 0.75, 1.14), high = mixed((tall ? 2.9 : 3.4) - zoom * 0.62 + big.room * 1.25, tall ? 1.4 : 1.6);
    // See over the bonnet to the petrol line. Return to eye level for a close-up.
    const line = lookNow === "queue" && !ride.walks ? 1 - face : 0;
    const dist = Math.max(wide / (2 * tan * freeW), high / (2 * tan * freeH)) * (1 - swing * 0.14) * (1 + line * 0.13);
    const mid = (tall ? 1.42 : 1.3) - zoom * 0.02;
    const drift = calm ? 0 : 1;
    const az = mixed(AZ, CLOSE_AZ) + Math.sin(t * 0.13) * 0.028 * drift + swing * 0.16;
    const lat = 0.13 + zoom * 0.12 + guest * (tall ? 0.19 : 0.1);
    aim.set(mixed(Math.cos(AZ) * lat, CLOSE.x + 0.09), mixed(mid + big.room * 0.62, tall ? 1.36 : 1.3), mixed(-Math.sin(AZ) * lat, CLOSE.z));
    const up = mixed(1.55, 1.42) + line * 1.02 - swing * 0.28 + Math.sin(t * 0.17 + 1) * 0.035 * drift; // he is close, and a little taller than you
    if (near > 0) { // a seller walks round his cart, past the edge of a phone: the camera goes along with him
      const at = driver.root.position, cos = Math.cos(az), sin = Math.sin(az), side = (at.x - aim.x) * cos - (at.z - aim.z) * sin;
      const depth = (at.x - aim.x) * sin + (at.z - aim.z) * cos; // the nearer he comes, the less of him fits
      const half = tan * freeW * Math.max(1, dist - depth), soft = Math.min(0.8, half * 0.6), past = Math.abs(side) - Math.max(0.15, half - 0.95);
      const go = past <= 0 ? 0 : (past < soft ? (past * past) / (2 * soft) : past - soft / 2) * Math.sign(side);
      aim.x += cos * go;
      aim.z -= sin * go;
    }
    eye.set(aim.x + Math.sin(az) * dist, up, aim.z + Math.cos(az) * dist);
    if (film > 0) { // the music video: the camera belongs to the song
      const shot = shotAt(beat, song?.hit ?? lastHit), k = film * film * (3 - 2 * film), at = driver.root.position, far = Math.max(shot.high / (2 * tan * freeH), 0.96 / (2 * tan * freeW));
      v.set(at.x + Math.cos(shot.az) * 0.02, shot.aim + PAVE, at.z - Math.sin(shot.az) * 0.02);
      aim.lerp(v, k);
      eye.lerp(v.set(v.x + Math.sin(shot.az) * far, shot.up + PAVE, v.z + Math.cos(shot.az) * far), k);
    }
    if (big.shake) { eye.y += big.shake; aim.y += big.shake * 0.8; }
    camera.position.copy(eye);
    camera.up.set(0, 1, 0);
    camera.lookAt(aim);
    camera.aspect = w;
    // slide the picture so that the driver is in the middle of the part the app leaves free
    camera.setViewOffset(1000 * w, 1000, right * 500 * w, (bottom - top) * 500, 1000 * w, 1000);
    camera.updateProjectionMatrix();
  };

  // ---- quality. Drop the costly things one by one until the phone keeps up.
  const touch = matchMedia("(pointer: coarse)").matches;
  const weak = (navigator.hardwareConcurrency || 8) <= 4 || ((navigator as { deviceMemory?: number }).deviceMemory ?? 8) <= 3;
  let level = opts.quality === "low" ? 2 : opts.quality === "high" ? 0 : weak ? 1 : 0;
  const RATIO = [2, 1.6, 1.35, 1.1, 0.85];
  let most = touch ? 1.5e6 : 2.6e6; // pixels in one picture
  const resize = () => {
    const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight;
    const budget = most / (level > 1 ? 1.6 : 1);
    renderer.setPixelRatio(Math.min(devicePixelRatio, RATIO[level]!, Math.max(0.75, Math.sqrt(budget / (w * h)))));
    renderer.setSize(w, h, false);
  };
  const applyLevel = () => {
    traffic.level(level < 3 ? 1 : 0);
    key.castShadow = level < 4;
    resize();
  };
  const watcher = new ResizeObserver(resize);
  watcher.observe(canvas);
  applyLevel();
  let watched = 0, spent = 0, slow = 0;
  const judge = (ms: number) => {
    if (opts.quality === "high" || opts.quality === "low" || time < 2.5 || ms > 400) return;
    spent += ms;
    if (++watched < 50) return;
    const mean = spent / watched;
    watched = spent = 0;
    slow = mean > 20.5 ? slow + 1 : 0; // under about 49 frames a second, twice in a row
    if (slow < 2 || level >= RATIO.length - 1) return;
    slow = 0;
    const before = stage.quality;
    level++;
    applyLevel();
    if (stage.quality !== before) canvas.dispatchEvent(new CustomEvent("street:quality", { detail: stage.quality }));
  };

  // ---- the auto comes and goes
  let gaitNow = 0, hiss = false, revved = true, angryExit = false;
  let tripAge = 0, speed = 0, roll = 0, wheel = 0;
  let nod = 0, nodSpeed = 0; // the body on its springs
  let toss = 0, tossSpeed = 0; // the marigolds
  const START = -24, COME = 2.6, WALK_IN = -10;
  let struck = -9; // the last beat that shook the auto
  const drive = (dt: number, t: number) => {
    tripAge += dt;
    const r = ride.root;
    // ---- on his feet: out, close to you, and back again
    const home = ride.stand ? 0 : 1;
    if (sigh > 0 && (sigh -= dt) <= 0) { cross = false; driver.cross(false); }
    const out = (cross || song !== null) && trip === "here";
    const waves = Boolean(ride.stand) && !angryExit && !calm && tripAge < 0.8; // a person who stands says goodbye first
    aboardTo = trip === "here" ? (out || near > 0 ? 0 : home) : trip === "going" ? (near > 0 || waves ? 0 : 1) : 1;
    const flees = trip === "going" && !calm; // he has had enough: everything is faster
    const was = aboard, wasNear = near;
    if (aboard !== aboardTo) aboard = calm ? aboardTo : aboardTo ? Math.min(1, aboard + dt / (flees && !ride.stand ? 0.34 : 0.5)) : Math.max(0, aboard - dt / (out ? 0.36 : 0.5));
    // The door of the taxi does not open. A cloud hides how he gets through it.
    if (ride.stand && !ride.walks && !calm && aboard !== was && (was === 0 || was === 1)) for (const [px, py, pz] of DOOR) smoke.puff(px, py, pz, 1.75);
    if (out ? aboard === 0 : near > 0) {
      const long = walks[city.vehicle.kind].getLength(), v = song ? Math.max(2.8, long * 1.7) : out ? 2.5 + long * 0.35 : flees ? long * 2 : 1.9;
      near = calm ? (out ? 1 : 0) : out ? Math.min(1, near + (v * dt) / long * (1.1 - near * near * 0.55)) : Math.max(0, near - (v * dt) / long);
      steps += Math.abs(near - wasNear) * long * 4.6;
    }
    const goes = near !== wasNear && !calm;
    if (aboard !== was || near !== wasNear) settle();
    gaitNow += ((goes ? 1 : 0) - gaitNow) * (calm ? 1 : 1 - Math.exp(-dt * 11));
    let to: number | null = null;
    if (goes) { walks[city.vehicle.kind].getTangentAt(Math.min(1, near), ahead); to = Math.atan2(ahead.x, ahead.z) + (out ? 0 : Math.PI); }
    else if (near > 0) to = Math.atan2(camera.position.x - driver.root.position.x, camera.position.z - driver.root.position.z);
    driver.walk(ride.stand ? Math.min(1, near * 5) : 1 - aboard, to, steps, gaitNow);
    close += ((out && (!ride.walks || near > 0.45) ? 1 : 0) - close) * (calm ? 1 : 1 - Math.exp(-dt * (out ? 3.4 : 2.6)));
    // everybody on the street wants to see this
    if (cross && out && close > 0.7 && hiss !== (hiss = true)) sound.play("steam", 0, 0.1); else if (!out) hiss = false;
    if (out && near > 0) { crowd.call(true); traffic.stare(CLOSE.x, CLOSE.z); } else if (big.slip) { crowd.call(true); traffic.stare(big.spot.x, big.spot.z); } else if (!out) { crowd.call(false); traffic.carryOn(); }
    crowd.update(t, dt, driver.root.position, song ? beat : null);
    if (trip === "going" && (near > 0 || (!ride.stand && aboard < 1))) tripAge = 0; // first he gets in
    else if (trip === "going" && !revved) { revved = true; sound.play(ride.walks ? "cart" : ride.stand ? "carrev" : "rev", ride.stand ? (angryExit ? 0.45 : 0.9) : 0); }
    const wait = angryExit ? (ride.stand ? 0.55 : 0.3) : ride.stand ? 1.65 : 0.75; // time to start the engine
    let z = r.position.z, push = 0;
    if (trip === "going") {
      if (tripAge > wait) { const a = 2.6 * Math.min(1, (tripAge - wait) * 2); speed = Math.min(ride.walks ?? 8, speed + a * dt); push = -a; }
      z += speed * dt;
      if (calm && tripAge > wait) z = 14;
      if (z > 13) { trip = "away"; r.visible = false; }
    } else if (trip === "coming") {
      const u = calm ? 1 : Math.min(1, tripAge / COME), k = 1 - (1 - u) ** 2.6, to = (ride.walks ? WALK_IN : START) * (1 - k);
      speed = (to - z) / Math.max(dt, 0.001);
      push = 2.4 * u;
      z = to;
      if (u === 1) { trip = "here"; speed = 0; z = 0; nodSpeed += 0.5; driver.setState(state); }
    }
    const merge = Math.max(0, Math.min(1, z / 7));
    r.position.set(-0.75 * merge * merge, 0, z);
    r.rotation.y = -0.12 * Math.sin(Math.min(1, z / 9) * Math.PI) * (z > 0 ? 1 : 0);
    shared.auto.value.set(r.position.x, trip === "away" ? 90 : z, r.rotation.y);
    wheel += (speed * dt) / 0.225;
    if (trip !== "here") ride.spin(wheel, -r.rotation.y * 1.4);
    nodSpeed += (push * 0.012 - nod) * 90 * dt - nodSpeed * 7 * dt;
    nod += nodSpeed * dt;
    const hum = calm ? 0 : trip === "going" ? 0.0022 : 0.0008;
    if (!calm) roll += (((state === "listening" ? 0.012 : 0) + Math.sin(t * 0.8) * 0.0012) - roll) * (1 - Math.exp(-dt * 5));
    ride.body.rotation.set(-nod, 0, -roll);
    ride.body.position.y = ride.walks ? Math.abs(speed) * 0.002 * Math.sin(z * 21) : Math.sin(t * 47) * hum;
    if (song && trip === "here" && beat > -2) { // and his auto dances behind him
      const most = ride.walks ? 0.4 : ride.stand ? 0.6 : 1, side = Math.floor(beat) % 2 ? 1 : -1, b = beat - Math.floor(beat), hop = beat < 0 || beat >= song.hit + 1 ? 0 : Math.sin(Math.min(1, b / 0.7) * Math.PI);
      ride.body.position.y += hop * 0.085 * most;
      ride.body.rotation.z += side * hop * 0.055 * most;
      if (Math.floor(beat) !== struck) {
        struck = Math.floor(beat);
        if (beat >= 0) { nodSpeed += (struck % BAR === 0 ? 0.6 : 0.28) * most * (struck % 2 ? -1 : 1); tossSpeed = 0.55; if (struck % BAR === 0) jumpSpeed = 1.3; }
        if (struck === song.hit) { petals.throwAt(driver.root.position.x + 0.1, 1.55, driver.root.position.z + 0.25); traffic.startle(); }
      }
    }
    if (ride.walks && aboard === 1) driver.root.position.y = ride.seat.y + Math.abs(Math.sin(z * 2.6)) * 0.035 * Math.min(1, Math.abs(speed));
    sound.engine(trip === "away" || ride.walks ? 0 : trip === "going" ? 1.9 : 1, 1 + Math.min(0.7, Math.abs(speed) * 0.09) + (trip === "going" && tripAge < wait ? 0.25 : 0));
  };
  const npc = (s: NpcState, atOnce = false) => {
    if (s === state && !atOnce && !(s === "angry" && !cross)) return;
    state = s;
    zoomTo = s === "listening" || s === "confused" ? 1 : s === "talking" || s === "annoyed" || s === "happy" ? 0.6 : 0;
    sound.duck(s === "listening" || s === "talking" || s === "angry");
    if (s === "angry") {
      if (!cross) { sound.play("horn2", 0.1, -0.5, 0.92); sound.play("horn1", 0.75, 0.6); sound.play("horn2", 1.15, -0.2, 1.08); sound.play("steps", 0.4); }
      cross = true;
      sigh = 0;
    } else if (cross && (s === "idle" || s === "happy" || s === "leaving") && sigh <= 0) cross = false;
    if (s === "leaving") { cross = false; sigh = 0; }
    driver.cross(cross);
    if (s === "leaving") {
      driver.setState(s);
      if (trip === "here" || trip === "coming") { trip = "going"; tripAge = 0; speed = 0; revved = false; angryExit = near > 0 || (!ride.stand && aboard < 1); settle(); }
      return;
    }
    if (trip === "going" && ride.root.position.z < 0.05) { trip = "here"; speed = 0; revved = true; } // he changed his mind before he moved
    if (trip === "going" || trip === "away") {
      trip = "coming";
      tripAge = 0;
      ride.root.visible = true;
      ride.root.position.z = ride.walks ? WALK_IN : START;
      seat(1);
      driver.setState("leaving"); // hands on the bar until he stops
      sound.play(ride.walks ? "cart" : ride.stand ? "cararrive" : "arrive");
    } else if (trip === "here") driver.setState(s);
  };
  /** "Sorry" was heard: a long breath out, a wave of the hand, and back to his seat. */
  const calmed = () => {
    if (!cross || sigh > 0) return;
    sigh = calm ? 0.001 : 0.95;
    driver.sigh();
    sound.play("sorry", 0.3);
    if (state === "angry") { state = "idle"; driver.setState("idle"); }
  };

  // ---- another city: built in the background, then a bus drives past and it is there
  let turn = 0, coming: City | null = null;
  const setScene = (id: string) => {
    const next = cityOf(id), mine = ++turn;
    if (next === (coming ?? city)) return;
    coming = next;
    void Promise.all([corner.dress(next, breath), loadSignFont(next.script)]).then(async ([showCorner]) => {
      if (mine !== turn || !alive) return;
      await breath();
      if (next.vehicle.kind === "taxi") await prepareTaxi(breath);
      if (next.vehicle.kind !== "auto") await driver.prepare(breath, next.driver);
      rideFor(next);
      await breath();
      if (mine !== turn || !alive) return;
      const safe = (f: () => void) => () => { try { f(); } catch (why) { console.warn("street: a part of the new city is missing.", why); } }; // once, never in each frame
      const steps = [...dress(next, showCorner), () => setLook(lookNow), () => { if (mine === turn) coming = null; }].map(safe).map((f, i) => (opts.lab ? () => { const a = performance.now(); f(); marks.push(`${next.id} step${i} ${Math.round(performance.now() - a)}`); } : f));
      if (running) { wipe.go(steps, next.bus); if (!wipe.mesh.visible) sound.play("bus", 0, 0, 1.25); } else for (const f of steps) f();
    }).catch((why) => { if (mine === turn) coming = null; console.warn("street: the city stays as it is.", why); });
  };

  // ---- meter: the number runs to its new value and ticks
  let fareNow: number | null = null, fareTo: number | null = null, fareWait = 0, jump = 0, jumpSpeed = 0;
  /** A spring breaks when one step is too long: then a slow phone loses the meter. So: short steps. */
  const springs = (dt: number, move: (h: number) => void) => { const n = Math.ceil(dt / 0.02); for (let i = 0; i < n; i++) move(dt / n); };
  const count = (dt: number) => {
    springs(dt, (h) => { jumpSpeed += (-jump * 420 - jumpSpeed * 16) * h; jump += jumpSpeed * h; });
    meter.group.scale.setScalar(1 + (calm ? 0 : jump));
    if (fareNow === fareTo || (fareWait -= dt) > 0) return;
    if (fareNow === null || fareTo === null || calm) fareNow = fareTo;
    else { const d = fareTo - fareNow; fareNow += Math.sign(d) * Math.max(1, Math.min(Math.abs(d), Math.ceil(Math.abs(d) * 0.3))); }
    fareWait = 0.06;
    jumpSpeed = 1.1;
    meter.set(fareNow);
    if (fareNow !== null) sound.play("tick", 0, -0.2);
  };

  // ---- the good deal
  let winAge = -1, won: (() => void) | null = null;
  const win = () => new Promise<void>((done) => {
    won?.();
    won = done;
    winAge = 0;
    npc("happy");
    driver.headAt(aim2);
    petals.throwAt(aim2.x + 0.25, 1.35, aim2.z + 0.35);
    sound.play("win");
  });
  const dance = (next: Song | null) => {
    if (calm && next) return;
    song = next;
    struck = -9;
    if (next) { winAge = -1; won?.(); won = null; crowd.call(true); }
    else driver.dance(null);
  };
  const aim2 = new THREE.Vector3(), gripL = new THREE.Vector3(), gripR = new THREE.Vector3();

  // WebGPU: colours are finished inside each material, so there is no second full-screen pass
  const direct = old || !(renderer.backend as { isWebGPUBackend?: boolean }).isWebGPUBackend ? null : new THREE.DirectRenderPipeline(renderer);
  /** Build the shaders in the background, in the same form that `paint` will ask for. */
  const compile = async () => {
    const d = direct as unknown as { _update(): void; _contextNode: typeof renderer.contextNode } | null;
    if (!d) return void (await renderer.compileAsync(scene, camera));
    d._update();
    const { contextNode, toneMapping, outputColorSpace } = renderer;
    Object.assign(renderer, { contextNode: d._contextNode, toneMapping: THREE.NoToneMapping, outputColorSpace: THREE.LinearSRGBColorSpace });
    try { const all = renderer.compileAsync(scene, camera); mark("shader text"); await all; } finally { Object.assign(renderer, { contextNode, toneMapping, outputColorSpace }); }
  };
  const paint = () => { if (direct) direct.render(scene, camera); else renderer.render(scene, camera); };

  let time = 0, last = 0, painted: () => void;
  const firstFrame = new Promise<void>((r) => { painted = r; });
  const tick = (ms: number) => {
    const real = last ? ms - last : 16;
    const dt = Math.min(0.1, real / 1000);
    last = ms;
    time += dt;
    judge(real);
    shared.time.value = calm ? 0 : time;
    zoom += (zoomTo - zoom) * (calm ? 1 : 1 - Math.exp(-dt * 2.4)); // with reduced motion the camera cuts
    guest += ((shown ? 1 : 0) - guest) * (calm ? 1 : 1 - Math.exp(-dt * 4));
    let swing = 0;
    if (winAge >= 0) {
      winAge += dt;
      const u = Math.min(1, winAge / 3);
      swing = calm ? 0 : Math.sin(Math.PI * u) ** 2;
      shared.glow.value = mood.glow * (1 + 0.5 * Math.sin(Math.PI * u) * (calm ? 0.4 : 1));
      if (u === 1) { winAge = -1; won?.(); won = null; }
    }
    if (song) {
      beat = ((song.at() - song.first) * song.bpm) / 60;
      lastHit = song.hit;
      driver.dance(beat, song.hit, styleOf(city.id), ride.sells ?? (city.id === "chennai" ? "bull" : "ride"));
      shared.glow.value = mood.glow * (1 + (beat < 0 ? 0 : 0.75 * pulse(beat, 4)));
    } else if (film > 0 && winAge < 0) shared.glow.value = mood.glow;
    film = song ? Math.min(1, film + dt / 0.75) : Math.max(0, film - dt / 0.9);
    wipe.update(dt, canvas.width / canvas.height);
    place(time, swing);
    drive(dt, time);
    ride.body.position.y -= big.sag;
    count(dt);
    if (ride.root.visible) {
      ride.body.updateWorldMatrix(true, false);
      const m = ride.body.matrixWorld, near = ride.lean && aboard < 0.6 ? ride.lean : ride.gripLeft;
      driver.update(time, dt, camera.position, gripL.copy(near).applyMatrix4(m), gripR.copy(ride.gripRight).applyMatrix4(m));
    }
    props.update(time, dt);
    big.roof.set(ride.root.position.x - (ride.stand ? 0.95 : 0), ride.stand ? 1.42 : 1.86, ride.root.position.z - (ride.stand ? 0.85 : 0.15));
    big.edge = ride.garland ? 0.8 : 0; // only the auto has a roof that a lizard likes
    driver.headAt(big.him);
    big.you.copy(camera.position);
    big.update(time, dt);
    petals.update(dt);
    if (trip === "going" && revved && !ride.walks && !calm && (puffIn -= dt) < 0) { puffIn = 0.13; smoke.puff(ride.root.position.x + ride.shade[0] + 0.3, 0.3, ride.root.position.z + ride.shade[1] - ride.shade[3] - 0.1); }
    smoke.update(dt);
    traffic.update(calm ? 0 : time, calm ? 0 : dt);
    for (let i = 0; i < 2; i++) {
      const l = ride.lamps[i];
      corner.halos.place(i ? 39 : 0, ride.root.position.x + (l?.[0] ?? 0), l?.[1] ?? 0, ride.root.position.z + (l?.[2] ?? 0), ride.walks ? 0.36 : 0.55, l && ride.root.visible ? (song && beat > 0 ? ((Math.floor(beat * 2) + i) % 2 ? 0.15 : 0.7 + 1.1 * pulse(beat * 2, 3)) : 0.7) : 0);
    }
    corner.halos.flush();
    ride.charm.rotation.z = calm ? 0 : Math.sin(time * 1.7) * 0.06;
    ride.charm.rotation.x = nod * 4;
    if (ride.garland) {
      springs(dt, (h) => { tossSpeed += (-toss * 300 - tossSpeed * 7) * h; toss += tossSpeed * h; });
      ride.garland.position.y = toss;
      ride.garland.rotation.z = toss * 0.5;
    }
    sound.update(dt);
    key.shadow.needsUpdate = (frames & 1) === 0 || frames < 4; // the shadow moves at half the pace; nobody sees it
    paint();
    afterPaint?.();
    if (++frames < 3) mark(`frame ${frames}`);
    if (frames === 2) painted();
    if (frames === shootAt) facades.shoot(renderer, scene, [corner.group]); // the road starts to reflect the shops
    if (frames === 40) idle();
  };
  const idle = () => {
    // build the other props while nobody waits for them
    const pause = () => new Promise<void>((r) => { if ("requestIdleCallback" in window) requestIdleCallback(() => r(), { timeout: 120 }); else setTimeout(r, 24); });
    void driver.prepare(pause, city.driver).then(() => props.prepare(heardIn(city), pause)).then(() => crowd.prepare(pause)).then(() => prepareTaxi(pause)).catch(() => { /* a prop that is not ready is built when it is asked for */ });
  };
  let paused = false, alive = true, running = false;
  let afterPaint: (() => void) | null = null;
  setLook("dusk");
  mark("light, facades");
  try { await compile(); } catch { /* the first frame compiles instead */ }
  mark("shaders");

  /** Time a few pictures before anybody sees one, and choose the sharpness that this graphics chip can hold. */
  const probe = async () => {
    const back = renderer.backend as unknown as { device?: { queue: { onSubmittedWorkDone(): Promise<void> } }; gl?: WebGL2RenderingContext };
    const pixel = new Uint8Array(4);
    let ms = 1e9;
    const until = performance.now() + 700; // a person is waiting for the street
    place(0, 0);
    for (let i = 0; i < 6 && ms > 17 && (i < 2 || performance.now() < until); i++) { // the first pictures are slow on every chip, so a slow one gets more tries
      const a = performance.now();
      paint();
      if (back.device) await back.device.queue.onSubmittedWorkDone();
      else if (back.gl) back.gl.readPixels(0, 0, 1, 1, back.gl.RGBA, back.gl.UNSIGNED_BYTE, pixel);
      if (i) ms = Math.min(ms, performance.now() - a);
    }
    mark(`probe ${ms.toFixed(1)} ms`);
    if (ms > 90 && level < 2) { level = 2; applyLevel(); } // far too slow: start plain, `judge` does the rest
    if (ms > 17) { most = Math.max(4e5, canvas.width * canvas.height * Math.max(0.2, 7 / (ms - 8))); resize(); } // about half of a slow frame does not depend on the size
  };
  if (opts.quality !== "high" && opts.quality !== "low" && !document.hidden) try { await probe(); } catch { /* `judge` finds out later */ }

  const run = () => {
    const should = alive && !paused && !document.hidden;
    sound.hold(!should);
    if (should === running) return;
    running = should;
    last = 0;
    void renderer.setAnimationLoop(should ? tick : null);
  };
  document.addEventListener("visibilitychange", run);
  run();
  if (document.hidden) painted!(); // a tab in the background paints later; do not hold the app
  renderer.onDeviceLost = (info) => { if (alive) { alive = false; run(); fail(info); } };

  const stage: Stage = {
    get quality() { return level < 2 ? "high" as const : "low" as const; },
    firstFrame,
    setScene,
    npc,
    mouth: driver.mouth,
    calmed,
    warm: driver.warm,
    nod: driver.nod,
    prop(kind) {
      const old = shown;
      shown = props.show(kind);
      if (shown) {
        driver.attend(props.spot);
        sound.play("pop", 0, 0.3);
        sound.play(PROP_SOUND[shown], 0.16, 0.3);
      } else if (old) {
        // his eyes follow it until it is gone
        sound.play("away", 0.16, 0.4);
        sound.play(PROP_SOUND[old], 0.02, 0.45, 1.3);
        if (calm) driver.attend(null);
      }
    },
    big(kind, mood) { if (kind && !calm && !big.on) sound.play("fall", 0, 0.3); big.drop(kind, mood); },
    prepareBig: (kinds) => big.prepare(kinds, () => new Promise<void>((r) => { if ("requestIdleCallback" in window) requestIdleCallback(() => r(), { timeout: 120 }); else setTimeout(r, 24); })),
    after(f) { afterPaint = f; },
    fare(n) { fareTo = n === null || !Number.isFinite(n) ? null : Math.max(0, Math.round(n)); fareWait = 0; },
    sound: sound.on,
    stream: sound.stream,
    look: setLook,
    win,
    dance,
    frame(c) { cover = c; },
    pause() { paused = true; run(); },
    resume() { paused = false; run(); },
    dispose() {
      alive = false;
      run();
      won?.();
      watcher.disconnect();
      document.removeEventListener("visibilitychange", run);
      sound.dispose();
      scene.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        o.geometry.dispose();
        for (const m of [o.material].flat()) m.dispose();
      });
      env?.dispose();
      facades.dispose();
      direct?.dispose();
      noise.dispose();
      renderer.dispose();
    },
  };
  if (opts.lab) {
    /** Milliseconds for one frame, waiting for the graphics chip each time. */
    const bench = async (n = 30) => {
      paused = true;
      run();
      const device = (renderer.backend as unknown as { device?: { queue: { onSubmittedWorkDone(): Promise<void> } } }).device;
      const wait = async () => { if (device) await device.queue.onSubmittedWorkDone(); };
      const one = (i: number) => tick(last + 16 + (i & 1));
      for (let i = 0; i < 4; i++) { one(i); await wait(); }
      let script = 0;
      const t0 = performance.now(), info = renderer.info.render, d0 = info.drawCalls, r0 = info.triangles;
      renderer.info.autoReset = false;
      for (let i = 0; i < n; i++) { const a = performance.now(); one(i); script += performance.now() - a; await wait(); }
      const draws = Math.round((info.drawCalls - d0) / n), triangles = Math.round((info.triangles - r0) / n);
      renderer.info.autoReset = true;
      const all = (performance.now() - t0) / n;
      paused = false;
      run();
      return { ms: +all.toFixed(1), script: +(script / n).toFixed(1), draws, triangles, size: `${canvas.width}x${canvas.height}` };
    };
    let filmed = 0;
    /** Stop the clock and move it by hand: one frame, as a picture. For films with a steady pace. */
    const step = (ms: number) => { if (!paused) { paused = true; run(); } tick((filmed += ms)); return canvas.toDataURL("image/jpeg", 0.95); };
    Object.assign(canvas, { lab: { wipe, step, city: () => (ride.walks ? `${city.id}-${city.vehicle.kind}` : city.id), marks, renderer, scene, camera, ground, traffic, corner, crowd, near: () => [aboard, near, close], ride: () => ride, driver, key, rain, bench, THREE, level: (l: number) => { level = l; applyLevel(); return bench(); } } });
  }
  return stage;
}
