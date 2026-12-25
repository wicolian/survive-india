// The literal street: the word the street heard falls out of the sky, and grows until nobody can look at anything else.
// A slip lands on the roof of the auto: "There is no seat for a lizard in my auto!" The right thing lands on the pavement, and
// stays friendly. The small things on the milk crates (props.ts) are for the ride.
import * as THREE from "three/webgpu";
import type { V3 } from "./kit";
import type { Materials } from "./materials";
import { PAVE } from "./layout";
import { kindOf, shapeOf, type PropKind } from "./props";
import { HOMES, isHome, PETS } from "./literal-things";
import { now as atOnce, slowly } from "./sculpt";

export type BigMood = "slip" | "right";

/** Where the right thing lands: on the pavement behind the auto, so that he stays in the picture. A slip lands on the roof, and the stage knows how high that is. */
const LAND: V3 = [1.2, PAVE, -1.45];
const FALL = 0.46, FIRST = 0.95, SECOND = 1.55; // seconds after the call: it lands, it grows, it grows again
/** Metres, after each beat: as high as the auto itself at the end. A small tooth is a tooth. A tooth like that is a joke. */
const SIZE: Record<BigMood, [number, number, number]> = { slip: [0.66, 1.1, 1.55], right: [0.7, 1.1, 1.42] };

export interface Literal {
  group: THREE.Group;
  /** The middle of the thing, in the world: the driver looks here. */
  spot: THREE.Vector3;
  /** 0 to 1: how much the camera must step back for it. */
  room: number;
  /** Metres that the auto sinks under it. */
  sag: number;
  /** The middle of the roof. */
  roof: THREE.Vector3;
  /** From the middle of the roof to its front edge, where a pet looks down. 0: this ride has no roof for a pet. */
  edge: number;
  /** The face of the driver, and the eye of the camera: a pet looks at one, then at the other. */
  him: THREE.Vector3;
  you: THREE.Vector3;
  /** Metres that the camera shakes, in this frame. */
  shake: number;
  on: boolean;
  /** On the roof now: a slip. */
  slip: boolean;
  drop(kind: string | null, mood?: BigMood): void;
  update(t: number, dt: number): void;
  prepare(kinds: readonly string[], breath: () => Promise<void>): Promise<void>;
}

export interface LiteralNews {
  /** 0: it hits the ground. 1 and 2: it grows. */
  beat(n: 0 | 1 | 2, kind: string, mood: BigMood, at: THREE.Vector3): void;
  gone(): void;
}

export function makeLiteral(mats: Materials, calm: boolean, news: LiteralNews): Literal {
  const group = new THREE.Group();
  const made = new Map<string, THREE.Object3D>();
  const PET = "lizard^"; // the one with a head of its own
  const nameOf = (name: string) => (isHome(name) ? name : kindOf(name));
  const get = (name: string, shape?: THREE.BufferGeometry) => {
    let m = made.get(name);
    if (!m) {
      m = new THREE.Mesh(shape ?? atOnce(isHome(name) ? HOMES[name]() : shapeOf(name as PropKind)), mats.kit);
      m.castShadow = m.receiveShadow = true;
      m.visible = false;
      m.rotation.y = 0.66;
      group.add(m);
      made.set(name, m);
    }
    return m;
  };

  const pet = (body: THREE.BufferGeometry, head: THREE.BufferGeometry) => {
    const root = new THREE.Group(), a = new THREE.Mesh(body, mats.kit), b = new THREE.Mesh(head, mats.kit);
    for (const m of [a, b]) m.castShadow = m.receiveShadow = true;
    b.position.set(...PETS.lizard.neck);
    b.scale.setScalar(1.28);
    root.add(a, b);
    root.visible = false;
    group.add(root);
    made.set(PET, root);
    return root;
  };
  const getPet = () => made.get(PET) ?? pet(atOnce(PETS.lizard.body()), atOnce(PETS.lizard.head()));
  const face = new THREE.Vector3(), headTurn = new THREE.Euler(0, 0, 0, "YXZ");
  let yaw = 0, yawSpeed = 0, pitch = 0, pitchSpeed = 0;

  let it: THREE.Object3D | null = null, petted = false, name = "", mood: BigMood = "slip", age = 0, beats = 0, leaving = -1;
  let unit = 1; // metres to scale: a flat thing and a tall one end up the same size to the eye
  let size = 1, speed = 0, target = 1, squash = 0, squashSpeed = 0, jolt = 0, round = 0;
  let after: [string, BigMood] | null = null;

  const start = (kind: string, how: BigMood) => {
    name = nameOf(kind);
    mood = how;
    petted = name === "lizard" && how === "slip" && big.edge > 0;
    it = petted ? getPet() : get(name);
    it.visible = true;
    if (petted) unit = 1 / SIZE.slip[2];
    else {
      const { geometry } = it as THREE.Mesh;
      geometry.computeBoundingBox();
      const box = geometry.boundingBox!;
      unit = 1 / Math.max(box.max.y - box.min.y, (box.max.x - box.min.x) * 0.66);
    }
    yaw = yawSpeed = pitchSpeed = 0;
    pitch = 0.5;
    age = 0;
    beats = 0;
    leaving = -1;
    size = target = calm ? SIZE[how][2] : SIZE[how][0];
    speed = squash = squashSpeed = jolt = 0;
    big.on = true;
    big.slip = how === "slip";
    if (calm) { news.beat(0, name, mood, big.spot); beats = 3; }
  };
  const end = () => {
    if (it) it.visible = false;
    it = null;
    big.on = big.slip = false;
    leaving = -1;
    if (after) { const [k, m] = after; after = null; start(k, m); } else news.gone();
  };

  const big: Literal = {
    group, on: false, slip: false, room: 0, shake: 0, sag: 0,
    spot: new THREE.Vector3(...LAND), roof: new THREE.Vector3(0, 1.86, -0.15), edge: 0, him: new THREE.Vector3(), you: new THREE.Vector3(),
    drop(kind, how = "slip") {
      after = kind ? [kind, how] : null;
      if (it) { if (calm) end(); else if (leaving < 0) leaving = 0; } else if (after) { after = null; start(kind!, how); }
    },
    update(t, dt) {
      const want = it && leaving < 0 ? (petted ? 0.12 : mood === "slip" ? 0.62 : 0.3) * (age < FIRST ? 0.62 : age < SECOND ? 0.8 : 1) : 0;
      big.room += (want - big.room) * (calm ? 1 : 1 - Math.exp(-dt * 5));
      jolt *= Math.exp(-dt * 7);
      big.shake = calm ? 0 : jolt * Math.sin(t * 71);
      if (!it || mood === "right") big.sag *= Math.exp(-dt * 9);
      if (!it) return;
      age += dt;
      if (beats < 3) {
        const next = [FALL, FIRST, SECOND][beats]!;
        if (age >= next) {
          target = SIZE[mood][beats]!;
          if (beats === 0) { squashSpeed = -12; jolt = 0.09; } else if (SIZE[mood][beats] !== SIZE[mood][beats - 1]) { speed = 9; jolt = 0.03; }
          news.beat(beats as 0 | 1 | 2, name, mood, big.spot);
          beats++;
        }
      }
      const steps = Math.ceil(Math.min(dt, 0.1) / 0.012), h = Math.min(dt, 0.1) / steps;
      for (let i = 0; i < steps; i++) {
        speed += ((target - size) * 210 - speed * 13) * h; size += speed * h;
        squashSpeed += (-squash * 260 - squashSpeed * 11) * h; squash += squashSpeed * h;
      }
      let up = 0, turn = 0, whole = 1;
      if (!calm && age < FALL) { const u = age / FALL; up = 5.2 * (1 - u * u); squash = 0.22 * u; turn = (1 - u) * 2.4; }
      if (leaving >= 0) { leaving += dt; const u = Math.min(1, leaving / 0.26); whole = 1 - u * u; turn = u * u * 3; if (u === 1) return end(); }
      // it breathes, and now and then it hops: a thing this big is very pleased with itself
      const live = calm || age < SECOND + 0.6 ? 0 : 1, p = (t % 2.6) / 2.6;
      const hop = live * Math.max(0, Math.sin(p * Math.PI * 5)) * (p < 0.4 ? 1 : 0);
      if (mood === "slip") { // the roof gives way under it
        big.sag = calm ? 0.05 : beats ? Math.max(-0.05, (0.05 + 0.04 * (size - SIZE.slip[0])) * whole - squash * 0.3 - hop * 0.02) : 0;
        it.position.set(big.roof.x, big.roof.y - big.sag + up * 0.8 + (petted ? 0 : hop * 0.07), big.roof.z + (petted ? big.edge : 0));
      } else it.position.set(LAND[0], LAND[1] + up + hop * 0.05, LAND[2]);
      const s = Math.max(0.001, size * unit * whole), w = s * (1 - squash * 0.55);
      it.scale.set(w, s * (1 + squash + hop * 0.05 + live * Math.sin(t * 2.2) * 0.012), w);
      if (petted) {
        it.rotation.set(-big.sag * 0.15, turn, live * Math.sin(t * 2.2) * 0.012);
        // First it looks where it landed, then at him, then at you, and so on.
        const head = it.children[1]!, u = age - SECOND - 0.1, look = u < 0 ? null : u % 4.6 < 1.9 ? big.him : big.you;
        it.updateWorldMatrix(false, true);
        head.getWorldPosition(face);
        big.spot.copy(face);
        const dx = look ? look.x - face.x : 0, dy = look ? look.y - face.y : -0.5, dz = look ? look.z - face.z : 1;
        const wantYaw = Math.max(-1.2, Math.min(1.2, Math.atan2(dx, dz))), wantPitch = Math.max(-0.5, Math.min(0.9, Math.atan2(-dy, Math.hypot(dx, dz))));
        if (calm) { yaw = wantYaw; pitch = wantPitch; } else for (let i = 0; i < steps; i++) {
          yawSpeed += ((wantYaw - yaw) * 110 - yawSpeed * 13) * h; yaw += yawSpeed * h;
          pitchSpeed += ((wantPitch - pitch) * 110 - pitchSpeed * 11) * h; pitch += pitchSpeed * h;
        }
        headTurn.set(pitch, yaw, live * Math.sin(t * 1.3) * 0.12);
        head.quaternion.setFromEuler(headTurn);
        return;
      }
      it.rotation.set(0, 0.66 + turn + live * Math.sin(t * 1.1) * 0.08, live * Math.sin(t * 2.2) * 0.02);
      big.spot.set(it.position.x, it.position.y + 0.4 * size * whole, it.position.z);
    },
    async prepare(kinds, breath) {
      const mine = ++round;
      for (const kind of kinds) {
        const k = nameOf(kind);
        if (k === "lizard" && big.edge > 0) {
          if (made.has(PET)) continue;
          const a = await slowly(PETS.lizard.body(), breath), b = await slowly(PETS.lizard.head(), breath);
          if (!made.has(PET)) pet(a, b);
          await breath();
          if (mine !== round) return;
          continue;
        }
        if (made.has(k)) continue;
        const shape = await slowly(isHome(k) ? HOMES[k]() : shapeOf(k as PropKind), breath);
        if (mine !== round) return;
        if (!made.has(k)) get(k, shape);
        await breath();
      }
    },
  };
  return big;
}
