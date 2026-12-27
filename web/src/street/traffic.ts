// What moves behind the driver: a bus, cars, scooters, other autos, the metro, people on foot.
// Each kind is one instanced mesh. Nothing is allocated while it runs.
import * as THREE from "three/webgpu";
import type { StreetLook } from "./api";
import type { City } from "./cities";
import { Kit, dice, recolour, type Look, type V3 } from "./kit";
import { figure, STALL, type Halos } from "./corner";
import { FAR_KERB, KERB, PAVE } from "./layout";
import type { Materials } from "./materials";
import { letter, makeSigns } from "./signs";

const TYRE: Look = { c: 0x121110, r: 0.9 };
// stand-ins: `dress` paints them in the colours of the city
const AUTO_LOW = 0x0b5d34, AUTO_HIGH = 0xf0b010, BUS_LOW = 0x1f62c4, BUS_HIGH = 0xf2f4f6;
const GLASS: Look = { c: 0x1c2836, r: 0.1, m: 0.2 };
const HEAD: Look = { c: 0xfff0cc, r: 0.3, g: 3.5 };
const TAIL: Look = { c: 0xff2010, r: 0.3, g: 2.6 };

function wheel(k: Kit, x: number, y: number, z: number, r: number, w: number): void {
  k.cyl(r, r, w, [x, y, z], TYRE, [0, 0, Math.PI / 2], 18);
  k.cyl(r * 0.55, r * 0.55, w + 0.02, [x, y, z], { c: 0xb8bcc2, r: 0.4, m: 0.6 }, [0, 0, Math.PI / 2], 12);
}

function car(): THREE.BufferGeometry {
  const k = new Kit(), P: Look = { c: 0xffffff, r: 0.28 };
  k.soft([1.6, 0.62, 3.6], [0, 0.62, 0], P, undefined, 0.2, 4);
  k.soft([1.42, 0.62, 1.95], [0, 1.12, -0.25], P, undefined, 0.24, 4);
  k.soft([1.46, 0.36, 1.5], [0, 1.14, -0.25], GLASS, undefined, 0.1, 2);
  k.soft([1.2, 0.4, 1.99], [0, 1.12, -0.25], GLASS, undefined, 0.14, 2);
  for (const s of [-1, 1]) {
    wheel(k, s * 0.72, 0.3, 1.12, 0.3, 0.2);
    wheel(k, s * 0.72, 0.3, -1.12, 0.3, 0.2);
    k.soft([0.34, 0.15, 0.06], [s * 0.56, 0.7, 1.78], HEAD, undefined, 0.03);
    k.soft([0.26, 0.18, 0.06], [s * 0.6, 0.76, -1.78], TAIL, undefined, 0.03);
  }
  k.soft([0.5, 0.12, 0.03], [0, 0.45, 1.81], { c: 0xf0f0e8, r: 0.5 });
  k.soft([0.5, 0.12, 0.03], [0, 0.5, -1.81], { c: 0xf0f0e8, r: 0.5 });
  return k.build();
}

function scooter(): THREE.BufferGeometry {
  const k = new Kit(), P: Look = { c: 0xffffff, r: 0.3 };
  wheel(k, 0, 0.24, 0.62, 0.24, 0.1);
  wheel(k, 0, 0.24, -0.52, 0.24, 0.1);
  k.soft([0.36, 0.4, 0.74], [0, 0.58, -0.42], P, undefined, 0.14, 3);
  k.soft([0.36, 0.62, 0.1], [0, 0.62, 0.42], P, [-0.25, 0, 0], 0.05, 3);
  k.soft([0.3, 0.06, 0.55], [0, 0.32, 0.12], { c: 0x2a2a2c, r: 0.7 }, undefined, 0.02);
  k.soft([0.28, 0.1, 0.7], [0, 0.83, -0.4], { c: 0x1c1a1a, r: 0.6 }, undefined, 0.04);
  k.bar([-0.3, 1.02, 0.36], [0.3, 1.02, 0.36], 0.022, TYRE, 6);
  k.ball(0.085, [0, 0.98, 0.46], HEAD, [1, 1, 0.6], 10);
  k.soft([0.16, 0.08, 0.05], [0, 0.7, -0.81], TAIL);
  return k.build();
}

/** Separate from the scooter, so that the paint colour does not colour him too. */
function rider(): THREE.BufferGeometry {
  const k = new Kit();
  const S: Look = { c: 0x8f5636, r: 0.7 }, T: Look = { c: 0x34405e, r: 0.9 }, C: Look = { c: 0xd8d2c4, r: 0.9 };
  for (const e of [-1, 1]) {
    k.bar([e * 0.1, 0.92, -0.32], [e * 0.15, 0.86, 0.08], 0.075, T, 7);
    k.bar([e * 0.15, 0.86, 0.08], [e * 0.13, 0.4, 0.14], 0.055, T, 7);
    k.bar([e * 0.2, 1.36, -0.26], [e * 0.27, 1.12, -0.02], 0.05, C, 7);
    k.bar([e * 0.27, 1.12, -0.02], [e * 0.26, 1.04, 0.32], 0.036, S, 7);
  }
  k.put(new THREE.CapsuleGeometry(0.16, 0.32, 5, 12), C, [0, 1.17, -0.28], [0.1, 0, 0], [1.1, 1, 0.8]);
  k.ball(0.15, [0, 1.62, -0.24], { c: 0x23262e, r: 0.2 }, [0.95, 1.02, 1.1], 16);
  k.soft([0.2, 0.1, 0.05], [0, 1.6, -0.105], { c: 0x8f5636, r: 0.7 }, undefined, 0.02);
  return k.build();
}

function autoFar(): THREE.BufferGeometry {
  const k = new Kit(), Y: Look = { c: AUTO_HIGH, r: 0.5 }, G: Look = { c: AUTO_LOW, r: 0.35 };
  k.soft([1.2, 0.42, 1.0], [0, 0.48, -0.75], G, undefined, 0.1, 3);
  k.soft([1.2, 0.22, 1.0], [0, 0.8, -0.75], Y, undefined, 0.08, 3);
  k.soft([1.14, 0.5, 0.36], [0, 0.5, 0.72], G, undefined, 0.14, 3);
  k.soft([1.1, 0.3, 0.32], [0, 0.86, 0.7], Y, undefined, 0.12, 3);
  k.soft([1.2, 0.08, 1.8], [0, 0.3, 0], TYRE);
  k.soft([1.26, 0.24, 1.86], [0, 1.68, -0.24], Y, undefined, 0.12, 4);
  k.soft([1.24, 0.95, 0.5], [0, 1.25, -0.95], Y, undefined, 0.1, 3);
  for (const s of [-1, 1]) {
    k.bar([s * 0.55, 0.95, 0.64], [s * 0.55, 1.62, 0.56], 0.025, TYRE, 6);
    wheel(k, s * 0.52, 0.22, -0.74, 0.22, 0.11);
    k.soft([0.1, 0.12, 0.04], [s * 0.48, 0.62, -1.26], TAIL);
  }
  wheel(k, 0, 0.22, 0.92, 0.22, 0.11);
  k.ball(0.1, [0, 0.72, 0.9], HEAD, [1, 1, 0.5], 12);
  k.soft([0.9, 0.4, 0.12], [0, 0.8, -0.3], { c: 0x6a1c18, r: 0.6 });
  k.put(new THREE.CapsuleGeometry(0.16, 0.3, 5, 10), { c: 0xb8965a, r: 0.9 }, [0.05, 1.0, 0.1], undefined, [1.1, 1, 0.8]);
  k.ball(0.14, [0.05, 1.42, 0.12], { c: 0x8f5636, r: 0.7 }, 1, 12);
  k.ball(0.146, [0.05, 1.46, 0.09], { c: 0x14100d, r: 0.6 }, 1, 12);
  return k.build();
}

function bus(): THREE.BufferGeometry {
  const k = new Kit(), W: Look = { c: BUS_HIGH, r: 0.35 }, B: Look = { c: BUS_LOW, r: 0.35 };
  k.soft([2.3, 1.1, 9], [0, 0.98, 0], B, undefined, 0.16, 3);
  k.soft([2.3, 1.5, 9], [0, 2.1, 0], W, undefined, 0.18, 3);
  k.soft([2.32, 0.1, 9.02], [0, 1.5, 0], { c: 0xffffff, r: 0.4 }, undefined, 0.03);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 7; i++) k.soft([0.05, 0.72, 0.98], [s * 1.14, 2.05, -3.5 + i * 1.12], { c: 0xffe0a0, r: 0.25, g: 0.75 }, undefined, 0.02);
    for (let i = 0; i < 7; i++) if (i % 2) k.ball(0.15, [s * 1.12, 1.96, -3.5 + i * 1.12 + 0.1], { c: 0x2a1c18, r: 0.9 }, [0.25, 1.1, 1], 10);
    wheel(k, s * 1.0, 0.46, 2.9, 0.46, 0.3);
    wheel(k, s * 1.0, 0.46, -2.6, 0.46, 0.3);
    k.soft([0.36, 0.2, 0.06], [s * 0.84, 0.86, 4.5], HEAD, undefined, 0.03);
    k.soft([0.2, 0.42, 0.06], [s * 0.98, 1.05, -4.5], TAIL, undefined, 0.03);
    k.soft([0.06, 0.34, 0.2], [s * 1.28, 2.2, 4.5], TYRE);
  }
  k.soft([2.0, 0.95, 0.06], [0, 1.95, 4.5], { c: 0x31455c, r: 0.08, g: 0.2 }, undefined, 0.02);
  k.soft([1.9, 0.7, 0.06], [0, 2.1, -4.5], { c: 0xffdca0, r: 0.2, g: 0.6 }, undefined, 0.02);
  for (const z of [4.52, -4.52]) k.soft([1.7, 0.32, 0.05], [0, 2.63, z], { c: 0x0a0806, r: 0.4 }, undefined, 0.02);
  return k.build();
}

function train(): THREE.BufferGeometry {
  const k = new Kit();
  for (let i = 0; i < 4; i++) {
    const z = (i - 1.5) * 13;
    k.soft([2.5, 2.3, 12.6], [0, 1.25, z], { c: 0xd4d8de, r: 0.3, m: 0.4 }, undefined, 0.25, 3);
    k.soft([2.54, 0.3, 12.5], [0, 0.55, z], { c: 0x7a3aa8, r: 0.4, g: 0.25 }, undefined, 0.05);
    for (let w = 0; w < 7; w++) k.soft([2.56, 0.78, 1.3], [0, 1.5, z - 5.1 + w * 1.7], { c: 0xfff0cc, r: 0.3, g: 1.5 }, undefined, 0.05);
  }
  return k.build();
}

interface Mover { mesh: THREE.InstancedMesh; i: number; lane: 0 | 1; at: number; dx: number; lights: number; wide: number; h: number; long: number; phase: number }
interface Walker { yaw?: number; stays?: true; mesh: THREE.InstancedMesh; i: number; x: number; z: number; v: number; phase: number }

const FROM = -78, SPAN = 98;
const LANE_X = [-1.85, -4.75] as const;

export interface Traffic {
  look(name: StreetLook, market: boolean): void;
  group: THREE.Group;
  /** 1: everything. 0: an empty road, people stay. */
  level(v: number): void;
  dress(city: City): void;
  /** Everybody on foot stops and turns to this place. `null`: they go on. */
  stare(x: number, z: number): void;
  /** Something fell from the sky: the guests of the tea stall jump back from it. */
  startle(): void;
  carryOn(): void;
  /** Called when a train starts to pass. */
  onTrain: (() => void) | null;
  update(t: number, dt: number): void;
}

export function makeTraffic(mats: Materials, halos: Halos): Traffic {
  const group = new THREE.Group();
  const rnd = dice(11);
  const inst = (g: THREE.BufferGeometry, n: number, colours?: number[]) => {
    const m = new THREE.InstancedMesh(g, mats.kit, n);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.frustumCulled = false;
    if (colours) for (let i = 0; i < n; i++) m.setColorAt(i, new THREE.Color(colours[i % colours.length]!));
    group.add(m);
    return m;
  };
  const cars = inst(car(), 4, [0xc8402c, 0xe8e8ea, 0x3a6ea8, 0x9aa0a6]);
  const scooters = inst(scooter(), 5, [0x3fa0a8, 0xe04a3a, 0xf0c040, 0x7a86d8, 0xf0f0f0]);
  const riders = inst(rider(), 5);
  const autos = inst(autoFar(), 4);
  autos.count = 2;
  const coach = inst(bus(), 1);
  const led = makeSigns(512, 128, () => 220);
  group.add(led.mesh);

  const mk = (mesh: THREE.InstancedMesh, i: number, lane: 0 | 1, at: number, lights: number, wide: number, h: number, long: number, dx = 0): Mover => ({ mesh, i, lane, at, dx, lights, wide, h, long, phase: rnd() * 6 });
  const movers: Mover[] = [
    mk(cars, 0, 0, 0, 2, 0.56, 0.7, 1.85), mk(scooters, 0, 0, 13, 1, 0, 0.98, 0.5, 0.4), mk(autos, 0, 0, 27, 1, 0, 0.72, 0.95), mk(scooters, 1, 0, 40, 1, 0, 0.98, 0.5, -0.4), mk(cars, 1, 0, 58, 2, 0.56, 0.7, 1.85), mk(scooters, 2, 0, 78, 1, 0, 0.98, 0.5, 0.3),
    mk(coach, 0, 1, 8, 2, 0.98, 1.05, 4.55), mk(scooters, 3, 1, 26, 1, 0, 0.7, 0.82, 0.5), mk(cars, 2, 1, 40, 2, 0.6, 0.76, 1.8), mk(autos, 1, 1, 55, 2, 0.48, 0.62, 1.28), mk(cars, 3, 1, 70, 2, 0.6, 0.76, 1.8), mk(scooters, 4, 1, 84, 1, 0, 0.7, 0.82, -0.4),
  ];
  const metro = new THREE.Mesh(train(), mats.kit);
  metro.frustumCulled = false;
  group.add(metro);

  // people on foot
  const man = new Kit(), woman = new Kit();
  figure(man, [0, 0, 0], 0, 0xe8e2d6, 0x39415a);
  figure(woman, [0, 0, 0], 0, 0xf0c060, 0xc83a5a, 0.94, 0x8f5636, true);
  const men = inst(man.build(), 7, [0xffffff, 0xb0d0ff, 0xffc0a0, 0xc8ffc8, 0xe0d0ff, 0xfff0d8, 0x90b8f0]), women = inst(woman.build(), 5, [0xffffff, 0xa0ffe0, 0xffe080, 0xd0b0ff, 0xffd0a0]);
  const walkers: Walker[] = [];
  for (let i = 0; i < 9; i++) {
    const near = i % 4 === 3;
    walkers.push({ mesh: i % 2 ? women : men, i: i >> 1, x: near ? KERB + 1.6 + rnd() * 1.2 : FAR_KERB - 0.95 - rnd() * 0.9, z: near ? -8 - rnd() * 26 : 4 - i * 4.4, v: (rnd() < 0.5 ? -1 : 1) * (0.75 + rnd() * 0.5), phase: rnd() * 6 });
  }

  // the guests of the tea stall: they stand, shift their weight, and turn their heads to anything that is louder than tea
  ([[men, 5, -0.55, 0.3, 1.35], [men, 6, 1.15, -0.75, -1.9], [women, 4, 0.9, -1.55, -1.1]] as const).forEach(([mesh, i, x, z, yaw], n) =>
    walkers.push({ mesh, i, x: STALL[0] + x, z: STALL[2] + z, v: 0, phase: n * 2.1, yaw, stays: true }));
  let eyes: THREE.Vector3 | null = null, stop = 0, scare = 99; // scare: seconds since something fell
  const spot = new THREE.Vector3();

  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, "YXZ"), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), gone = new THREE.Vector3(0, 0, 0);
  const front = new THREE.Color(0xfff0d0), back = new THREE.Color(0xff2a14);
  let rails = true, aside = 0, amount = 1, dist0 = 24, dist1 = 30, flow0 = 1, flow1 = 1;
  const all = [cars, scooters, riders, autos, coach];

  let queue = false, quiet = false;
  const showTraffic = () => {
    for (const a of all) a.visible = amount > 0.5 && !quiet;
    led.mesh.visible = coach.visible;
    if (queue) autos.visible = true;
    autos.count = queue ? 4 : 2;
    men.visible = women.visible = !quiet;
  };

  const update = (t: number, dt: number) => {
    if (quiet) return;
    // each lane moves as one, and breathes: a little faster, a little slower. Nobody can crash.
    flow0 = 5.2 + Math.sin(t * 0.21) * 1.8;
    flow1 = 6.0 + Math.sin(t * 0.17 + 2) * 2.0;
    dist0 += flow0 * dt;
    dist1 += flow1 * dt;
    let light = 1; // light 0 belongs to the hero auto
    for (const c of movers) {
      const run = (((c.at + (c.lane ? dist1 : dist0) + Math.sin(t * 0.3 + c.phase) * 1.4) % SPAN) + SPAN) % SPAN;
      const z = c.lane ? FROM + SPAN - run : FROM + run;
      const x = LANE_X[c.lane] + (c.lane ? 0 : aside) + c.dx + Math.sin(t * 0.5 + c.phase) * 0.12;
      const lean = Math.cos(t * 0.5 + c.phase) * (c.lights === 1 ? 0.05 : 0.004);
      q.setFromEuler(e.set(Math.sin(t * 9 + c.phase) * 0.004, c.lane ? Math.PI : 0, lean));
      c.mesh.setMatrixAt(c.i, m.compose(p.set(x, Math.abs(Math.sin(t * 7 + c.phase)) * 0.008, z), q, amount > 0.5 ? one : gone));
      if (c.mesh === scooters) riders.setMatrixAt(c.i, m);
      if (c.mesh === coach) { led.mesh.position.copy(p); led.mesh.quaternion.copy(q); }
      const lit = amount > 0.5 ? Math.min(1, (z - FROM) / 14) : 0;
      for (let s = 0; s < c.lights; s++) {
        const lx = x + (c.lights === 1 ? 0 : s ? c.wide : -c.wide);
        // the lights that face the camera: white in the near lane, red in the far one
        if (c.lane) halos.place(light++, lx, c.h, z + c.long + 0.05, 0.42, 0.75 * lit, back);
        else halos.place(light++, lx, c.h, z + c.long + 0.05, 0.75, 1.0 * lit, front);
      }
    }
    for (const a of all) a.instanceMatrix.needsUpdate = true;

    const mz = ((t * 15 + 60) % 420) - 130;
    metro.position.set(-26, 5.68, -mz);
    const seen = rails && mz > -110 && mz < 130;
    if (seen && !metro.visible) traffic.onTrain?.();
    metro.visible = seen;

    stop += ((eyes ? 1 : 0) - stop) * (1 - Math.exp(-dt * 4));
    scare += dt;
    const shy = scare < 6 ? Math.min(1, scare / 0.16) * Math.exp(-Math.max(0, scare - 1.4) * 1.6) * 0.42 : 0, leap = scare < 0.3 ? Math.sin((scare / 0.3) * Math.PI) * 0.17 : 0;
    for (const w of walkers) {
      w.z += w.v * dt * (1 - stop);
      if (!w.stays) {
        if (w.z > 9) w.z = -44;
        if (w.z < -44) w.z = 9;
        if (w.x > 0 && w.z > -6) w.z = -44; // never in front of the player
      }
      const s = (w.phase += 6.4 * Math.abs(w.v) * dt * (1 - stop)), own = w.yaw ?? (w.v > 0 ? 0 : Math.PI);
      const idle = t * 1.1 + w.x * 3, to = Math.atan2(spot.x - w.x, spot.z - w.z);
      const turn = Math.atan2(Math.sin(to - own), Math.cos(to - own)) * stop;
      const going = w.stays ? 0 : 1 - stop, stands = 1 - going;
      q.setFromEuler(e.set(0.04 * going + 0.07 * stop, own + turn + Math.sin(s) * 0.1 * going + Math.sin(idle * 0.6) * 0.16 * stands * (1 - stop), Math.sin(s) * 0.045 * going + Math.sin(idle) * 0.022 * stands));
      p.set(w.x, PAVE + Math.abs(Math.cos(s)) * 0.035 * going, w.z);
      if (shy && w.stays) { const far = Math.hypot(w.x - spot.x, w.z - spot.z) || 1; p.x += ((w.x - spot.x) / far) * shy; p.z += ((w.z - spot.z) / far) * shy; p.y += leap; }
      w.mesh.setMatrixAt(w.i, m.compose(p, q, one));
    }
    men.instanceMatrix.needsUpdate = women.instanceMatrix.needsUpdate = true;
  };
  const traffic: Traffic = {
    group,
    onTrain: null,
    startle() { scare = 0; },
    stare(x, z) { eyes = spot.set(x, 0, z); },
    carryOn() { eyes = null; },
    dress(city) {
      city.cars.forEach((c, i) => cars.setColorAt(i, new THREE.Color(c)));
      cars.instanceColor!.needsUpdate = true;
      recolour(autos.geometry, [[AUTO_LOW, city.autos[0]], [AUTO_HIGH, city.autos[1]]]);
      recolour(coach.geometry, [[BUS_LOW, city.bus[0]], [BUS_HIGH, city.bus[1]]]);
      led.paint([0, Math.PI].map((r) => ({
        w: 1.6, h: 0.26, at: [0, 2.63, r ? -4.56 : 4.56] as V3, rot: [0, r, 0] as V3, glow: 1,
        draw: (c: CanvasRenderingContext2D, w: number, h: number) => { c.fillStyle = "#120a04"; c.fillRect(0, 0, w, h); letter(c, city.to.join("  "), w / 2, h * 0.56, w * 0.92, h * 0.72, "#ffa21f"); },
      })));
      rails = city.landmark === "metro";
      aside = city.vehicle.kind === "taxi" ? -0.42 : 0; // a car is wider than an auto
    },
    look(name, market) {
      queue = name === "queue" && !market;
      quiet = name === "rain" || name === "home" || name === "first" || name === "queue";
      showTraffic();
      if (quiet) {
        metro.visible = false;
        let light = 1;
        for (const c of movers) for (let i = 0; i < c.lights; i++) halos.place(light++, 0, 0, 0, 0, 0);
      }
      // The usual traffic gives way to the petrol line, even at the lowest detail level.
      if (queue) {
        for (let i = 0; i < autos.count; i++)
          autos.setMatrixAt(i, m.makeRotationY(Math.PI + 0.06 * Math.sin(i * 5)).setPosition(-4.66, 0, -8.7 + 2.88 * i));
        autos.instanceMatrix.needsUpdate = true;
      }
    },
    level(v) { amount = v; showTraffic(); },
    update,
  };
  return traffic;
}
