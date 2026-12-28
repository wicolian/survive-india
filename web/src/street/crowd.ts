// Three people who come to look when the driver gets angry: one films it, one shakes the head, one is just curious.
// They are built in a quiet moment, and they cost nothing while nobody is angry.
import * as THREE from "three/webgpu";
import { Kit, type Look, type V3 } from "./kit";
import { PAVE } from "./layout";
import type { Materials } from "./materials";

interface Folk { skin: number; top: number; low: number; hair: number; tall: number; sari?: boolean; old?: boolean; films?: boolean }
const FOLK: Folk[] = [
  { skin: 0xa8683f, top: 0x2f7fd0, low: 0x2c3040, hair: 0x14100d, tall: 1.0, films: true },
  { skin: 0xb57549, top: 0xf0b429, low: 0xc2325e, hair: 0x15100d, tall: 0.94, sari: true },
  { skin: 0x8f5636, top: 0xf3efe4, low: 0xe4dccb, hair: 0xd8d4cc, tall: 0.97, old: true },
];
/** Where they stand, and from where they come. Behind him, where the camera sees them past his shoulder. */
const SPOTS: V3[] = [[0.98, 0, -1.95], [1.5, 0, -1.35], [0.42, 0, -2.7]];
const FROM: V3[] = [[1.5, 0, -10.5], [2.5, 0, -9], [1.9, 0, -12]];

const HEAD = 1.46; // the neck

function body(f: Folk): THREE.BufferGeometry {
  const k = new Kit();
  const S: Look = { c: f.skin, r: 0.7, g: 0.2 }, T: Look = { c: f.top, r: 0.9 }, L: Look = { c: f.low, r: 0.9 };
  if (f.sari) {
    k.lathe([[0.21, 0], [0.2, 0.3], [0.165, 0.75], [0.15, 0.96]], [0, 0.03, 0], L, 16);
    k.bar([-0.15, 1.36, 0.05], [0.14, 0.92, 0.13], 0.075, L, 8);
    k.bar([-0.14, 1.38, -0.04], [-0.1, 0.8, -0.17], 0.07, L, 8);
  } else for (const e of [-1, 1]) {
    k.bar([e * 0.085, 0.88, 0], [e * 0.1, 0.1, 0.01], f.old ? 0.088 : 0.075, L, 10);
    k.put(new THREE.CapsuleGeometry(0.045, 0.12, 3, 8), { c: 0x231a14, r: 0.8 }, [e * 0.1, 0.045, 0.05], [Math.PI / 2, 0, 0]);
  }
  k.put(new THREE.CapsuleGeometry(0.16, 0.34, 6, 16), T, [0, 1.14, 0], undefined, [1.14, 1, 0.8]);
  k.bar([0, 1.38, 0], [0, 1.5, 0.01], 0.055, S, 10);
  const arm = (s: number, elbow: V3, hand: V3) => {
    k.bar([s * 0.19, 1.34, 0], elbow, 0.052, T, 8);
    k.bar(elbow, hand, 0.037, S, 8);
    k.ball(0.047, hand, S, [0.9, 1.1, 0.9], 10);
  };
  if (f.films) {
    arm(1, [0.27, 1.14, 0.16], [0.09, 1.38, 0.36]);
    arm(-1, [-0.27, 1.14, 0.16], [-0.09, 1.38, 0.36]);
    k.soft([0.2, 0.1, 0.014], [0, 1.44, 0.385], { c: 0x14161a, r: 0.3 }, undefined, 0.006);
    k.ball(0.013, [0.07, 1.465, 0.394], { c: 0xffffff, r: 0.3, g: 5 }, 1, 8); // its light is on
  } else if (f.sari) {
    arm(1, [0.27, 1.08, 0.06], [0.1, 1.44, 0.2]); // a hand at the mouth
    arm(-1, [-0.27, 1.06, 0], [-0.28, 0.8, 0.06]);
    k.soft([0.1, 0.32, 0.26], [-0.29, 0.55, 0.06], { c: 0x2f9a58, r: 0.85 }, undefined, 0.04);
    k.pipe([[-0.29, 0.7, -0.03], [-0.28, 0.82, 0.05], [-0.29, 0.7, 0.14]], 0.008, { c: 0x1c5a34, r: 0.8 }, 6);
  } else {
    arm(1, [0.29, 1.08, -0.07], [0.05, 0.93, -0.19]); // both hands behind his back
    arm(-1, [-0.29, 1.08, -0.07], [-0.05, 0.93, -0.19]);
  }
  return k.build();
}

function face(f: Folk): THREE.BufferGeometry {
  const k = new Kit();
  const S: Look = { c: f.skin, r: 0.65, g: 0.22 }, H: Look = { c: f.hair, r: 0.6 }, D: Look = { c: 0x120c0a, r: 0.3 };
  k.ball(0.132, [0, 0.16, 0.01], S, [0.92, 1.1, 1], 20);
  k.ball(0.14, [0, 0.2, -0.026], H, [0.97, 1, 0.98], 18);
  k.ball(0.024, [0, 0.145, 0.142], S, [1, 1.1, 1.1], 10);
  for (const e of [-1, 1]) {
    k.ball(0.028, [e * 0.047, 0.178, 0.112], { c: 0xf6efe4, r: 0.2 }, [1, 1.1, 0.7], 12);
    k.ball(0.0135, [e * 0.045, 0.176, 0.13], D, [1, 1, 0.6], 8);
    k.bar([e * 0.024, 0.226, 0.132], [e * 0.072, 0.232, 0.112], 0.0075, f.old ? H : D, 6);
    k.ball(0.026, [e * 0.122, 0.16, 0.0], S, [0.6, 1.2, 1], 8);
  }
  k.ball(0.022, [0, 0.082, 0.118], { c: 0x4a1a16, r: 0.6 }, [1, 1.15, 0.6], 10); // the mouth is open: oh!
  if (f.sari) { k.ball(0.075, [0, 0.14, -0.15], H, 1, 12); k.ball(0.009, [0, 0.218, 0.136], { c: 0xc01020, r: 0.5 }, 1, 6); }
  if (f.old) { k.bar([-0.045, 0.114, 0.136], [0.045, 0.114, 0.136], 0.014, H, 8); for (const e of [-1, 1]) k.put(new THREE.TorusGeometry(0.034, 0.004, 6, 18), D, [e * 0.047, 0.176, 0.145]); }
  return k.build();
}

export interface Crowd {
  group: THREE.Group;
  prepare(breath: () => Promise<void>): Promise<void>;
  /** 1: come and look. 0: go home. */
  call(v: boolean): void;
  /** Put them away at once, for example behind the bus. */
  clear(): void;
  /** `beat`: a song plays, and they hop to it. */
  update(t: number, dt: number, him: THREE.Vector3, beat?: number | null): void;
}

export function makeCrowd(mats: Materials, calm: boolean): Crowd {
  const group = new THREE.Group();
  group.visible = false;
  const folk: { root: THREE.Group; neck: THREE.Mesh; at: number; step: number }[] = [];
  const add = (i: number) => {
    const f = FOLK[i]!, root = new THREE.Group();
    const torso = new THREE.Mesh(body(f), mats.kit), neck = new THREE.Mesh(face(f), mats.kit);
    torso.castShadow = torso.receiveShadow = neck.castShadow = neck.receiveShadow = true;
    neck.position.y = HEAD;
    root.add(torso, neck);
    root.scale.setScalar(f.tall);
    group.add(root);
    folk.push({ root, neck, at: 0, step: i * 2 });
  };
  let want = false;
  const all = () => { while (folk.length < FOLK.length) add(folk.length); };
  return {
    group,
    async prepare(breath) { while (folk.length < FOLK.length) { add(folk.length); await breath(); } },
    call(v) { if (v) all(); want = v; },
    clear() { want = false; for (const f of folk) f.at = 0; group.visible = false; },
    update(t, dt, him, beat = null) {
      let any = false;
      folk.forEach((f, i) => {
        const a = FROM[i]!, b = SPOTS[i]!, long = Math.hypot(b[0] - a[0], b[2] - a[2]);
        const was = f.at;
        // they run to see it and walk away slowly
        f.at = calm ? (want ? 1 : 0) : want ? Math.min(1, f.at + ((dt * 4.6) / long) * (1.12 - f.at * f.at * 0.7)) : Math.max(0, f.at - (dt * 1.5) / long);
        const moved = Math.abs(f.at - was) * long, goes = moved > 1e-4 && !calm;
        f.step += moved * 4.4;
        f.root.visible = f.at > 0;
        any ||= f.at > 0;
        const x = a[0] + (b[0] - a[0]) * f.at, z = a[2] + (b[2] - a[2]) * f.at;
        const joins = beat !== null && beat > 0 && !goes && !calm, at = joins ? beat + i * 0.08 : 0;
        const hop = goes ? Math.abs(Math.sin(f.step)) * 0.05 : joins ? Math.abs(Math.sin(at * Math.PI)) * 0.09 : 0;
        f.root.position.set(x, (x > 0.98 ? PAVE : PAVE * Math.max(0, (x - 0.8) / 0.18)) + hop, z);
        const to = Math.atan2(him.x - x, him.z - z), way = goes ? Math.atan2((b[0] - a[0]) * (want ? 1 : -1), (b[2] - a[2]) * (want ? 1 : -1)) : to;
        const turn = Math.atan2(Math.sin(way - f.root.rotation.y), Math.cos(way - f.root.rotation.y));
        f.root.rotation.y += turn * (calm ? 1 : 1 - Math.exp(-dt * 8));
        f.root.rotation.z = joins ? Math.sin(at * Math.PI) * 0.1 : goes ? Math.sin(f.step) * 0.07 : calm ? 0 : Math.sin(t * 1.3 + i * 2) * 0.02;
        // one shakes the head, one tilts it, one follows with the phone
        const s = calm || goes ? 0 : 1;
        f.neck.rotation.set(s * Math.sin(t * 1.7 + i) * 0.04, s * (i === 1 ? Math.sin(t * 5.2) * 0.24 * (Math.sin(t * 0.9) > -0.2 ? 1 : 0) : Math.sin(t * 1.1 + i) * 0.12), s * (i === 2 ? Math.sin(t * 2.3) * 0.13 : 0), "YXZ");
      });
      group.visible = any;
    },
  };
}
