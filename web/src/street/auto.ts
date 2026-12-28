// The auto rickshaw. It points to +Z. The driver's side door is open towards +X, where the player stands.
import * as THREE from "three/webgpu";
import type { City } from "./cities";
import { Kit, dice, recolour, type V3 } from "./kit";
import { applyLivery, type Materials } from "./materials";
import { block, carve, egg, meet, melt, sculpt } from "./sculpt";
import { board, letter, type Sign, type Signs } from "./signs";

const SEAT = 0x7d1f1b, PIPING = 0x3c0d0b;
const BLACK = { c: 0x14110f, r: 0.55 };
const RUBBER = { c: 0x15130f, r: 0.9 };
const CHROME = { c: 0xd8dadd, r: 0.16, m: 1 };
const STEEL = { c: 0x5c5f63, r: 0.4, m: 0.8 };

export interface Ride {
  root: THREE.Group;
  /** Body on its springs. The driver sits in here. */
  body: THREE.Group;
  charm: THREE.Group;
  /** The string of marigolds over the windscreen. */
  garland?: THREE.Mesh;
  /** Where the driver holds the bar, in body space. */
  gripRight: THREE.Vector3;
  gripLeft: THREE.Vector3;
  seat: THREE.Vector3;
  /** Where he waits when he does not wait on his seat, and where his hand leans then. */
  stand: THREE.Vector3 | null;
  lean: THREE.Vector3 | null;
  /** A cart: the seller walks behind it at this speed (metres in a second). There is no engine. */
  walks?: number;
  /** What lies on the cart. */
  sells?: "fruit" | "flowers";
  /** Its own lamp near the face: x, y, z, power. */
  bulb?: [number, number, number, number];
  lamps: V3[];
  /** The dark ground under it: middle x and z, half width, half length. */
  shade: [number, number, number, number];
  spin(angle: number, steer: number): void;
  /** Paint, boards and seat of this city. */
  dress(city: City): void;
}

export interface Meter {
  group: THREE.Group;
  set(amount: number | null): void;
}

export const WHEEL_R = 0.225;
export const WHEELS: V3[] = [[0, WHEEL_R, 0.94], [0.52, WHEEL_R, -0.74], [-0.52, WHEEL_R, -0.74]];

function noseShape(x: number, y: number, z: number): number {
  const bend = z + 0.2 * (x / 0.6) * (x / 0.6) * (0.6 + 0.4 * Math.min(1, y));
  let d = block(x, y - 0.63, bend - 0.74, 0.6, 0.39, 0.1, 0.09);
  d = melt(d, egg(x, y - 0.64, bend - 0.86, 0.33, 0.33, 0.2), 0.16);
  // the mudguard over the front wheel
  const wheel = Math.sqrt((y - WHEEL_R) ** 2 + (z - 0.94) ** 2);
  d = melt(d, meet(meet(wheel - 0.32, Math.abs(x) - 0.125, 0.05), 0.2 - y, 0.03), 0.09);
  // hollow behind the shield, so there is room for knees and pedals
  d = carve(d, block(x, y - 0.6, bend - 0.5, 0.545, 0.4, 0.2, 0.06), 0.03);
  // room for the wheel
  d = carve(d, Math.max(wheel - 0.262, Math.abs(x) - 0.088), 0.015);
  return d;
}

function tubShape(x: number, y: number, z: number): number {
  let d = block(x, y - 0.575, z + 0.82, 0.61, 0.345, 0.34, 0.1);
  d = melt(d, block(x, y - 0.42, z + 0.42, 0.6, 0.18, 0.2, 0.05), 0.05);
  // flared arches over the back wheels
  const ax = Math.abs(x) - 0.58;
  const ring = Math.sqrt((y - WHEEL_R) ** 2 + (z + 0.74) ** 2);
  d = melt(d, meet(meet(ring - 0.335, Math.abs(ax) - 0.085, 0.06), 0.2 - y, 0.03), 0.09);
  d = carve(d, Math.max(ring - 0.262, Math.abs(ax) - 0.12), 0.02);
  return d;
}

/** The canvas hood: an arch pulled along the auto, open at the sides and closed around the back seat. */
function hoodShape(): THREE.BufferGeometry {
  const nu = 40, nv = 44;
  const pos: number[] = [], index: number[] = [];
  const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  for (let j = 0; j <= nv; j++) {
    const t = j / nv;
    const z = 0.66 - 1.8 * t;
    const top = 1.8 + 0.055 * Math.sin(Math.PI * Math.min(1, t * 1.15)) - 0.2 * smooth(0.82, 1, t) + 0.012 * Math.cos(t * 34);
    const low = 1.56 - 0.68 * smooth(-0.34, -0.56, z);
    const wide = 0.635 - 0.05 * smooth(0.12, 0, t) - 0.06 * smooth(0.9, 1, t);
    for (let i = 0; i <= nu; i++) {
      const a = Math.PI * (i / nu);
      const cx = Math.cos(a), sy = Math.sin(a);
      const x = wide * Math.sign(cx) * Math.pow(Math.abs(cx), 0.3);
      const y = low + (top - low) * Math.pow(sy, low < 1.2 ? 0.34 : 0.62);
      pos.push(x, y, z);
    }
  }
  const w = nu + 1;
  for (let j = 0; j < nv; j++)
    for (let i = 0; i < nu; i++) {
      const a = j * w + i;
      index.push(a, a + w, a + 1, a + 1, a + w, a + w + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

export function makeWheel(hub = 0xc9a227): THREE.BufferGeometry {
  const k = new Kit();
  const side: V3 = [0, 0, Math.PI / 2];
  k.lathe([[0.1, -0.05], [0.168, -0.056], [0.192, -0.044], [0.2, -0.02], [0.2, 0.02], [0.192, 0.044], [0.168, 0.056], [0.1, 0.05]], [0, 0, 0], RUBBER, 28, side);
  k.lathe([[0, -0.035], [0.05, -0.05], [0.06, -0.035], [0.1, -0.03], [0.128, -0.052], [0.128, 0.052], [0.1, 0.03], [0.06, 0.035], [0.05, 0.05], [0, 0.035]], [0, 0, 0], { c: hub, r: 0.45, m: 0.3 }, 20, side);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    for (const s of [-1, 1]) k.ball(0.011, [s * 0.05, Math.cos(a) * 0.075, Math.sin(a) * 0.075], CHROME, 1, 6);
  }
  return k.build().scale(1, WHEEL_R / 0.2, WHEEL_R / 0.2);
}

function bodyKit(): THREE.BufferGeometry {
  const k = new Kit();
  // floor and step
  k.soft([1.16, 0.05, 1.36], [0, 0.285, -0.02], { c: 0x2a2622, r: 0.8 });
  for (let i = 0; i < 6; i++) k.box([0.95, 0.008, 0.02], [0, 0.314, 0.42 - i * 0.12], { c: 0x4b4640, r: 0.6 });
  for (const s of [-1, 1]) k.soft([0.035, 0.035, 0.86], [s * 0.6, 0.29, 0.1], CHROME, undefined, 0.015);
  k.box([0.9, 0.12, 1.5], [0, 0.22, -0.1], { c: 0x0b0a09, r: 0.95 });
  // passenger seat
  k.soft([1.06, 0.13, 0.42], [0, 0.66, -0.42], { c: SEAT, r: 0.42 }, undefined, 0.05, 4);
  k.soft([1.06, 0.5, 0.12], [0, 0.95, -0.62], { c: SEAT, r: 0.42 }, [-0.14, 0, 0], 0.05, 4);
  for (let i = -2; i <= 2; i++) k.soft([0.012, 0.44, 0.02], [i * 0.2, 0.96, -0.553], { c: PIPING, r: 0.6 }, [-0.14, 0, 0], 0.005);
  // driver's seat
  k.soft([0.62, 0.1, 0.36], [0.16, 0.585, 0.06], { c: 0x1c1917, r: 0.45 }, undefined, 0.04, 4);
  k.pipe([[-0.14, 0.6, 0.235], [0.16, 0.61, 0.245], [0.46, 0.6, 0.235]], 0.009, { c: 0xc4342a, r: 0.4 });
  k.soft([0.5, 0.25, 0.3], [0.14, 0.42, 0.05], { c: 0x231f1c, r: 0.8 });
  k.bar([-0.2, 0.85, -0.14], [0.42, 0.85, -0.14], 0.014, STEEL);
  k.bar([-0.2, 0.55, -0.12], [-0.2, 0.85, -0.14], 0.014, STEEL);
  // windscreen frame and hood frame
  const px = 0.57;
  for (const s of [-1, 1]) {
    k.pipe([[s * 0.55, 0.98, 0.6], [s * px, 1.3, 0.62], [s * 0.565, 1.6, 0.6], [s * 0.5, 1.73, 0.575]], 0.022, BLACK, 8);
    k.pipe([[s * 0.6, 0.88, -0.52], [s * 0.612, 1.3, -0.5], [s * 0.6, 1.6, -0.48]], 0.018, BLACK, 8);
    k.pipe([[s * 0.6, 1.56, 0.64], [s * 0.628, 1.555, 0.2], [s * 0.632, 1.55, -0.3]], 0.013, BLACK, 6);
  }
  k.pipe([[-0.55, 1.0, 0.6], [-0.3, 1.01, 0.735], [0, 1.015, 0.78], [0.3, 1.01, 0.735], [0.55, 1.0, 0.6]], 0.022, BLACK, 8);
  k.pipe([[-0.54, 1.72, 0.6], [-0.3, 1.775, 0.655], [0, 1.79, 0.67], [0.3, 1.775, 0.655], [0.54, 1.72, 0.6]], 0.024, BLACK, 8);
  // name board on the roof
  k.soft([0.96, 0.185, 0.03], [0, 1.905, 0.5], { c: 0x7a1712, r: 0.5 }, [-0.1, 0, 0], 0.012);
  // dashboard shelf with small gods of the road: a flower, a tiny lamp
  k.soft([0.9, 0.05, 0.13], [0, 0.97, 0.6], { c: 0x1b1714, r: 0.7 }, undefined, 0.02);
  // steering column and bar
  k.bar([0, 0.35, 0.62], [0, 0.98, 0.46], 0.03, STEEL);
  k.soft([0.17, 0.09, 0.13], [0, 1.0, 0.45], { c: 0x26221f, r: 0.5 }, [-0.3, 0, 0], 0.035, 3);
  k.ball(0.028, [0, 1.055, 0.43], { c: 0xf6f3e4, r: 0.3, g: 0.35 }, [1, 0.35, 1], 12);
  k.pipe([[-0.33, 1.0, 0.36], [-0.2, 1.0, 0.44], [0.2, 1.0, 0.44], [0.33, 1.0, 0.36]], 0.012, CHROME, 8);
  for (const s of [-1, 1]) {
    k.bar([s * 0.25, 1.0, 0.415], [s * 0.36, 1.0, 0.345], 0.021, RUBBER);
    k.bar([s * 0.22, 0.985, 0.46], [s * 0.35, 0.965, 0.4], 0.006, CHROME, 5);
  }
  // headlamp
  k.lathe([[0, -0.03], [0.1, -0.03], [0.118, 0], [0.108, 0.022], [0.096, 0.014]], [0, 0.72, 1.075], CHROME, 28, [Math.PI / 2, 0, 0]);
  k.lathe([[0.1, 0.004], [0.075, 0.02], [0.04, 0.03], [0, 0.034]], [0, 0.72, 1.075], { c: 0xffedc4, r: 0.12, g: 1.3 }, 24, [Math.PI / 2, 0, 0]);
  for (const s of [-1, 1]) {
    k.ball(0.034, [s * 0.36, 0.86, 0.83], { c: 0xff7a12, r: 0.25, g: 0.9 }, [1, 1, 0.6], 12);
    k.ring(0.034, 0.006, [s * 0.36, 0.86, 0.838], CHROME, undefined, 14);
    // tail lamps
    k.soft([0.09, 0.13, 0.03], [s * 0.5, 0.72, -1.165], { c: 0xff2414, r: 0.3, g: 1.6 });
  }
  // one mirror, on the road side: the kerb side stays clear so that his face is never hidden
  k.pipe([[-0.56, 1.2, 0.62], [-0.7, 1.26, 0.68], [-0.76, 1.32, 0.68]], 0.008, CHROME, 6);
  k.soft([0.13, 0.09, 0.03], [-0.78, 1.37, 0.685], BLACK, [0, -0.25, 0], 0.014);
  // bumper
  k.pipe([[-0.4, 0.42, 0.93], [-0.24, 0.42, 1.09], [0, 0.42, 1.16], [0.24, 0.42, 1.09], [0.4, 0.42, 0.93]], 0.017, CHROME, 8);
  // wiper
  k.bar([0.05, 1.03, 0.79], [-0.2, 1.42, 0.765], 0.007, BLACK, 5);
  // a small steel lamp and jasmine on the shelf
  k.lathe([[0.03, 0], [0.012, 0.012], [0.012, 0.04], [0.032, 0.055]], [-0.24, 0.995, 0.6], { c: 0xd9a63a, r: 0.25, m: 1 }, 12);
  k.ball(0.012, [-0.24, 1.062, 0.6], { c: 0xffb347, r: 0.5, g: 5 }, [0.8, 1.5, 0.8], 8);
  for (let i = 0; i < 9; i++) k.ball(0.011, [-0.17 + i * 0.013, 1.0 + 0.006 * (i % 2), 0.6], { c: 0xfffbe8, r: 0.8 }, 1, 6);
  // interior bulb
  k.ball(0.03, [0, 1.76, 0.1], { c: 0xffe0a8, r: 0.4, g: 4 }, [1, 0.55, 1], 10);
  return k.build();
}

/** Lime and chillies on a string: it hangs from the bumper and swings. */
function charmKit(): THREE.BufferGeometry {
  const k = new Kit();
  k.bar([0, 0, 0], [0, -0.17, 0], 0.002, { c: 0x111111 }, 4);
  for (let i = 0; i < 5; i++) {
    const s = i % 2 ? 1 : -1;
    k.pipe([[0, -0.045 - i * 0.014, 0], [s * 0.024, -0.05 - i * 0.014, 0.004], [s * 0.05, -0.066 - i * 0.014, 0]], 0.006, { c: 0x2f9a2a, r: 0.35 }, 5, 6);
  }
  k.ball(0.026, [0, -0.15, 0], { c: 0xd8e021, r: 0.4 }, [1, 1.15, 1], 12);
  return k.build();
}

function decals(city: City): Sign[] {
  const [top, low, ink] = city.vehicle.board;
  const dark = new THREE.Color(city.vehicle.high).getHSL({ h: 0, s: 0, l: 0 }).l < 0.3;
  const side = (x: number, rotY: number): Sign => ({
    w: 0.46, h: 0.2, at: [x, 0.84, -0.84], rot: [0, rotY, 0], glow: 0.04,
    draw: (c, w, h) => letter(c, city.side, w / 2, h * 0.42, w * 0.94, h * 0.5, dark ? "#ffd23f" : "#b3261e", { edge: dark ? "#15110d" : "#fff4d6" }),
  });
  return [
    {
      w: 0.92, h: 0.15, at: [0, 1.905, 0.523], rot: [-0.1, 0, 0], glow: 0.3,
      draw: (c, w, h) => { board(c, w, h, [top, low], ink, 0.4); letter(c, city.board, w / 2, h * 0.56, w * 0.8, h * 0.66, ink); },
    },
    {
      w: 0.32, h: 0.085, at: [0, 0.49, 1.19], rot: [-0.06, 0, 0], glow: 0.08,
      draw: (c, w, h) => { board(c, w, h, "#f7c600", "#111", 0.3); letter(c, city.plate, w / 2, h * 0.55, w * 0.86, h * 0.56, "#141414"); },
    },
    side(0.668, Math.PI / 2),
    side(-0.668, -Math.PI / 2),
  ];
}

const SEG = [0b1110111, 0b0100100, 0b1011101, 0b1101101, 0b0101110, 0b1101011, 0b1111011, 0b0100101, 0b1111111, 0b1101111];

export function makeMeter(kitMat: THREE.Material): Meter {
  const group = new THREE.Group();
  const k = new Kit();
  k.soft([0.31, 0.205, 0.12], [0, 0, 0], { c: 0x8e1b15, r: 0.35 }, undefined, 0.03, 4);
  k.soft([0.27, 0.135, 0.02], [0, -0.012, 0.056], CHROME, undefined, 0.01, 2);
  k.soft([0.25, 0.115, 0.012], [0, -0.012, 0.064], { c: 0x050303, r: 0.2 }, undefined, 0.005);
  k.bar([0, -0.09, -0.02], [0, -0.2, -0.06], 0.02, STEEL);
  const shell = new THREE.Mesh(k.build(), kitMat);
  group.add(shell);

  const canvas = document.createElement("canvas");
  canvas.width = 320;
  canvas.height = 140;
  const c = canvas.getContext("2d")!;
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const mat = new THREE.MeshBasicNodeMaterial({ map, fog: false });
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.105), mat);
  screen.position.set(0, -0.012, 0.0715);
  group.add(screen);

  const digit = (n: number, x: number, y: number, w: number, h: number, t: number) => {
    const on = n >= 0 ? SEG[n]! : 0;
    const bar = (bit: number, bx: number, by: number, bw: number, bh: number) => {
      const lit = (on >> bit) & 1;
      c.shadowBlur = lit ? 16 : 0;
      c.shadowColor = "#ff2a12";
      c.fillStyle = lit ? "#ff5a3a" : "#260706";
      c.beginPath();
      c.roundRect(bx, by, bw, bh, t * 0.45);
      c.fill();
    };
    const half = (h - t) / 2, g = t * 0.28;
    bar(0, x + g + t * 0.5, y, w - t - 2 * g, t); // top
    bar(1, x, y + t * 0.5 + g, t, half - 2 * g); // upper left
    bar(2, x + w - t, y + t * 0.5 + g, t, half - 2 * g); // upper right
    bar(3, x + g + t * 0.5, y + half, w - t - 2 * g, t); // middle
    bar(4, x, y + half + t * 0.5 + g, t, half - 2 * g); // lower left
    bar(5, x + w - t, y + half + t * 0.5 + g, t, half - 2 * g); // lower right
    bar(6, x + g + t * 0.5, y + h - t, w - t - 2 * g, t); // bottom
  };
  let shown: number | null | undefined;
  const set = (amount: number | null) => {
    if (amount === shown) return;
    shown = amount;
    c.shadowBlur = 0;
    c.fillStyle = "#0a0202";
    c.fillRect(0, 0, 320, 140);
    const text = amount === null ? "" : String(Math.max(0, Math.min(9999, Math.round(amount))));
    const cells = Math.max(3, text.length);
    const w = cells > 3 ? 48 : 60, gap = 14;
    let x = 306 - cells * w - (cells - 1) * gap;
    for (let i = 0; i < cells; i++, x += w + gap) digit(i < cells - text.length ? -1 : Number(text[i - (cells - text.length)]), x, 22, w, 98, 13);
    c.fillStyle = amount === null ? "#3a0c08" : "#ff5a3a";
    c.shadowBlur = amount === null ? 0 : 12;
    c.font = "800 84px system-ui, sans-serif";
    c.textAlign = "left";
    c.textBaseline = "middle";
    c.fillText("₹", 10, 74);
    map.needsUpdate = true;
  };
  set(null);
  shell.castShadow = screen.castShadow = true;
  return { group, set };
}

/** The string of marigolds. It has its own mesh, so that it can jump. */
function garlandKit(): THREE.BufferGeometry {
  const k = new Kit();
  // marigolds across the top of the windscreen, the way drivers dress an auto for luck
  const rnd = dice(5);
  const flower = (x: number, y: number, z: number, s = 1) =>
    k.ball(0.024 * s, [x, y, z], { c: rnd() < 0.62 ? 0xff8a00 : 0xffc400, r: 0.85 }, [1, 0.82, 1], 7);
  for (let i = 0; i <= 34; i++) {
    const u = i / 34, x = -0.54 + 1.08 * u;
    const swag = Math.abs(Math.sin(u * Math.PI * 3));
    flower(x, 1.745 - swag * 0.085, 0.63 + 0.085 * Math.sin(u * Math.PI));
  }
  for (const x of [-0.54, -0.18, 0.18, 0.54]) {
    const z = 0.635 + 0.085 * Math.cos((x / 1.08) * Math.PI);
    for (let i = 0; i < 4; i++) flower(x, 1.71 - i * 0.036, z, 1 - i * 0.08);
    k.ball(0.014, [x, 1.572, z], { c: 0x2f7a2c, r: 0.8 }, [1, 1.7, 1], 6);
  }
  return k.build();
}

export function makeAuto(mats: Materials, meter: Meter, signs: Signs): Ride {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const cast = (o: THREE.Mesh, receive = true) => {
    o.castShadow = true;
    o.receiveShadow = receive;
    return o;
  };

  // paint: nose and tub in one mesh
  const nose = sculpt(noseShape, [-0.68, 0.12, 0.42], [0.68, 1.08, 1.24], 0.031);
  const tub = sculpt(tubShape, [-0.74, 0.1, -1.22], [0.74, 1.0, -0.14], 0.041);
  body.add(cast(new THREE.Mesh(join(nose, tub), mats.paint)));
  body.add(cast(new THREE.Mesh(hoodShape(), mats.hood)));
  const fittings = cast(new THREE.Mesh(bodyKit(), mats.kit));
  body.add(fittings);
  const garland = cast(new THREE.Mesh(garlandKit(), mats.kit));
  body.add(garland);

  const wheels = new THREE.InstancedMesh(makeWheel(), mats.kit, 3);
  cast(wheels);
  wheels.frustumCulled = false;
  root.add(wheels);

  // windscreen
  const pane = new THREE.PlaneGeometry(1.08, 0.72, 12, 1);
  const p = pane.getAttribute("position");
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), up = p.getY(i) > 0;
    const curve = Math.cos((x / 1.08) * Math.PI);
    p.setXYZ(i, x * (up ? 0.98 : 1), up ? 1.735 + 0.045 * curve : 1.005, (up ? 0.6 : 0.6) + (up ? 0.065 : 0.17) * curve);
  }
  pane.computeVertexNormals();
  const glass = new THREE.Mesh(pane, mats.glass);
  glass.renderOrder = 4;
  body.add(glass);

  const charm = new THREE.Group();
  charm.position.set(0.17, 0.41, 1.135);
  charm.add(cast(new THREE.Mesh(charmKit(), mats.kit)));
  body.add(charm);

  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, "YXZ"), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  const spin = (angle: number, steer: number) => {
    for (let i = 0; i < 3; i++) {
      q.setFromEuler(e.set(angle, i === 0 ? steer : 0, 0));
      wheels.setMatrixAt(i, m.compose(v.set(...WHEELS[i]!), q, one));
    }
    wheels.instanceMatrix.needsUpdate = true;
  };
  spin(0, 0);

  return {
    root, body, charm, garland, spin,
    seat: new THREE.Vector3(0.33, 0.655, 0),
    stand: null, lean: null,
    lamps: [[0, 0.74, 1.16]],
    shade: [0, -0.02, 0.5, 0.98],
    dress(city) {
      body.add(meter.group, signs.mesh);
      meter.group.position.set(0.5, 1.13, 0.75);
      meter.group.rotation.set(-0.06, 0.5, 0, "YXZ");
      applyLivery(city.vehicle);
      signs.paint(decals(city));
      const seat = new THREE.Color(city.vehicle.seat);
      recolour(fittings.geometry, [[SEAT, city.vehicle.seat], [PIPING, seat.multiplyScalar(0.4).getHex()]]);
    },
    gripRight: new THREE.Vector3(-0.31, 1.0, 0.38),
    gripLeft: new THREE.Vector3(0.31, 1.0, 0.38),
  };
}

function join(a: THREE.BufferGeometry, b: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  const na = a.getAttribute("position").count;
  for (const name of ["position", "normal"]) {
    const x = a.getAttribute(name).array as Float32Array, y = b.getAttribute(name).array as Float32Array;
    const all = new Float32Array(x.length + y.length);
    all.set(x);
    all.set(y, x.length);
    g.setAttribute(name, new THREE.BufferAttribute(all, 3));
  }
  g.setIndex([...Array.from(a.index!.array), ...Array.from(b.index!.array, (i) => i + na)]);
  return g;
}
