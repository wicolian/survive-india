// Hand-painted signs. Every sign is drawn on one shared canvas, so all of them cost one draw call.
import * as THREE from "three/webgpu";
import { attribute, texture, float, mix } from "three/tsl";
import type { Script } from "./cities";
import type { V3 } from "./kit";
import { shared, type N } from "./materials";

let family = "Street knda";
export const signFont = (px: number) => `800 ${px}px "${family}", sans-serif`;

const loaded = new Map<Script, Promise<void>>();
/** The sign painter's letters: one small cut of the Baloo family (open licence) for each script, only the letters the signs need. */
export function loadSignFont(script: Script): Promise<void> {
  let p = loaded.get(script);
  if (!p) {
    p = new FontFace(`Street ${script}`, `url(${import.meta.env.BASE_URL}street/fonts/${script}.woff2)`, { weight: "800" }).load()
      .then((face) => { document.fonts.add(face); }).catch(() => { /* the phone's own font is used instead */ });
    loaded.set(script, p);
  }
  return p;
}
/** From now on signs are painted in this script. */
export const useScript = (script: Script) => { family = `Street ${script}`; };

export interface Sign {
  /** Size in metres. */
  w: number;
  h: number;
  at: V3;
  rot?: V3;
  /** 0: painted board. 1: lit from inside. */
  glow?: number;
  draw: (c: CanvasRenderingContext2D, w: number, h: number) => void;
}

/** Draw text that always fits its box. */
export function letter(c: CanvasRenderingContext2D, text: string, x: number, y: number, maxW: number, px: number, fill: string, o: { shade?: string; edge?: string } = {}): void {
  c.font = signFont(px);
  const wide = c.measureText(text).width;
  if (wide > maxW) c.font = signFont((px * maxW) / wide);
  c.textAlign = "center";
  c.textBaseline = "middle";
  const d = px * 0.055;
  if (o.shade) {
    c.fillStyle = o.shade;
    for (let i = 1; i <= 3; i++) c.fillText(text, x + d * i * 0.6, y + d * i * 0.6);
  }
  if (o.edge) {
    c.strokeStyle = o.edge;
    c.lineWidth = px * 0.11;
    c.lineJoin = "round";
    c.strokeText(text, x, y);
  }
  c.fillStyle = fill;
  c.fillText(text, x, y);
}

/** A board with a painted frame and years of weather on it. */
export function board(c: CanvasRenderingContext2D, w: number, h: number, bg: string | [string, string], frame: string, wear = 1): void {
  if (typeof bg === "string") c.fillStyle = bg;
  else {
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, bg[0]);
    g.addColorStop(1, bg[1]);
    c.fillStyle = g;
  }
  c.fillRect(0, 0, w, h);
  c.strokeStyle = frame;
  c.lineWidth = Math.max(3, h * 0.045);
  const e = c.lineWidth * 1.1;
  c.strokeRect(e, e, w - 2 * e, h - 2 * e);
  let seed = w * 31 + h;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 26 * wear; i++) {
    const x = rnd() * w;
    c.fillStyle = `rgba(40,25,15,${0.03 + rnd() * 0.07})`;
    c.fillRect(x, 0, 1 + rnd() * 5, h * (0.2 + rnd() * 0.8));
  }
}

export interface Signs {
  mesh: THREE.Mesh;
  /** Paint a new set over the old one. The material stays, so nothing is compiled again. */
  paint(signs: Sign[]): void;
}

/** A canvas of `SIZE_W` by `SIZE_H` for a group of signs that move together. */
export function makeSigns(SIZE_W: number, SIZE_H: number, pxPerMetre: (s: Sign) => number): Signs {
  const canvas = document.createElement("canvas");
  canvas.width = SIZE_W;
  canvas.height = SIZE_H;
  const c = canvas.getContext("2d")!;
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const mat = new THREE.MeshStandardNodeMaterial({ roughness: 0.55, transparent: true, alphaTest: 0.4 });
  const t: N = texture(map);
  const gl: N = attribute("glow", "float");
  mat.colorNode = t.rgb.mul(mix(float(1), float(0.5), gl));
  mat.opacityNode = t.a;
  mat.emissiveNode = t.rgb.mul(gl).mul(shared.glow).mul(1.5);
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), mat);
  mesh.frustumCulled = false;
  return {
    mesh,
    paint(signs) {
      c.clearRect(0, 0, SIZE_W, SIZE_H);
      mesh.geometry.dispose();
      mesh.geometry = lay(signs, c, SIZE_W, SIZE_H, pxPerMetre);
      map.needsUpdate = true;
    },
  };
}

function lay(signs: Sign[], c: CanvasRenderingContext2D, SIZE_W: number, SIZE_H: number, pxPerMetre: (s: Sign) => number): THREE.BufferGeometry {
  // find the places first. Too many signs for the canvas: all of them get a little smaller, until they fit.
  const pack = (small: number) => {
    let x = 2, y = 2, row = 0;
    const order = signs.map((s) => { const k = pxPerMetre(s) * small; return { s, w: Math.round(s.w * k), h: Math.round(s.h * k), x: 0, y: 0 }; }).sort((a, b) => b.h - a.h);
    for (const o of order) {
      if (x + o.w + 4 > SIZE_W) { x = 2; y += row + 4; row = 0; }
      if (o.w + 6 > SIZE_W || y + o.h > SIZE_H) return null;
      o.x = x;
      o.y = y;
      x += o.w + 4;
      row = Math.max(row, o.h);
    }
    return order;
  };
  let small = 1, order = pack(1);
  while (!order && small > 0.05) order = pack((small *= 0.9));
  if (small < 1) console.warn(`street: too many signs for one canvas, painted at ${Math.round(small * 100)}%.`);
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], glow: number[] = [], index: number[] = [];
  const m = new THREE.Matrix4(), v = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler();
  for (const { s, w, h, x, y } of order ?? []) {
    c.save();
    c.beginPath();
    c.rect(x, y, w, h);
    c.clip();
    c.translate(x, y);
    s.draw(c, w, h);
    c.restore();
    q.setFromEuler(e.set(...(s.rot ?? [0, 0, 0])));
    m.compose(v.set(...s.at), q, new THREE.Vector3(1, 1, 1));
    const n = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
    const base = pos.length / 3;
    for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
      v.set((sx * s.w) / 2, (sy * s.h) / 2, 0).applyMatrix4(m);
      pos.push(v.x, v.y, v.z);
      nor.push(n.x, n.y, n.z);
      uv.push((x + ((sx + 1) / 2) * w) / SIZE_W, 1 - (y + ((1 - sy) / 2) * h) / SIZE_H);
      glow.push(s.glow ?? 0.12);
    }
    index.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute("glow", new THREE.Float32BufferAttribute(glow, 1));
  g.setIndex(index);
  return g;
}
