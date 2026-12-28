// The clip to take away: the street, the two words and the sound, painted and recorded on this phone. Nothing leaves it.
import { ADDRESS, brush, CREAM, INK, tape, TALL, WIDE, YELLOW } from "./reel";
import type { Scene } from "./scene";
import { openSound, speaker } from "./voice";
import { words } from "./words";

export { ADDRESS, TALL, WIDE };

export interface Reel {
  /** From now on the clip ends: the sentence of the page takes the place of the words. */
  close(): void;
  stop(): Promise<File>;
  drop(): void;
}

const RED = "#b3261e", GREEN = "#1f6b45";

/** What the page shows is what the clip shows: the words, the tiles and the reply are read from the hero. */
export function roll(hero: HTMLElement, scene: Scene, voice: string): Reel {
  const canvas = Object.assign(document.createElement("canvas"), { width: WIDE, height: TALL }), g = canvas.getContext("2d", { alpha: false })!;
  const css = getComputedStyle(hero), find = (what: string) => hero.querySelector<HTMLElement>(what)!;
  const token = (name: string, spare: string) => css.getPropertyValue(name).trim() || spare;
  const color = { ink: token("--meter-black", INK), cream: token("--jasmine", CREAM), red: token("--kumkum", RED), green: token("--auto-green", GREEN), yellow: token("--auto-yellow", YELLOW) };
  const board = getComputedStyle(find("h1")).fontFamily, own = getComputedStyle(find("[data-words]")).fontFamily;
  const picture = find("picture img") as HTMLImageElement, drawn = find("[data-thing]") as HTMLImageElement;
  let ending = false, frame = 0, open = true;

  const { font, fit, box, lines, cover } = brush(g, board);

  const tile = (p: HTMLElement, x: number) => {
    if (p.hidden) return;
    const tone = p.dataset.tone, w = 324, y = 44, fill = tone === "slip" ? color.red : tone === "ok" ? color.green : tone === "ask" ? color.yellow : color.cream;
    const [label, script, english] = ["span", "b", "i"].map((t) => p.querySelector(t)?.textContent ?? "") as [string, string, string];
    box(x, y, w, 176, fill);
    g.fillStyle = tone === "slip" || tone === "ok" ? color.cream : color.ink;
    fit(label, 28, w - 104, 500);
    g.fillText(label, x + 24, y + 42);
    fit(english || script, 56, w - 44, 700, english ? board : own);
    g.fillText(english || script, x + 24, y + 104);
    if (english) { fit(script, 34, w - 44, 600, own); g.fillText(script, x + 24, y + 152); }
    if (!p.hasAttribute("data-ok")) return;
    g.strokeStyle = color.green;
    g.lineWidth = 8;
    g.lineCap = g.lineJoin = "round";
    g.beginPath(); g.moveTo(x + w - 54, y + 34); g.lineTo(x + w - 42, y + 46); g.lineTo(x + w - 22, y + 20); g.stroke();
  };

  const say = () => {
    const items = [...find("[data-words]").children].map((li) => ({ text: li.querySelector("b")!.textContent!, now: li.hasAttribute("data-now") }));
    let size = 46;
    const gap = 18, long = () => items.reduce((n, i) => n + g.measureText(i.text).width + gap, -gap);
    font(size, 600, own);
    if (long() > WIDE - 112) { size = Math.floor((size * (WIDE - 112)) / long()); font(size, 600, own); }
    const wide = long(), y = 960;
    box(32, y, WIDE - 64, 150, color.cream, 28);
    let x = (WIDE - wide) / 2;
    for (const i of items) {
      const w = g.measureText(i.text).width;
      if (i.now) box(x - 9, y + 20, w + 18, size * 1.5, color.yellow, 12);
      g.fillStyle = color.ink;
      g.fillText(i.text, x, y + 24 + size);
      x += w + gap;
    }
    const means = find("[data-means]").textContent!;
    fit(means, 30, WIDE - 112, 500);
    g.textAlign = "center";
    g.fillText(means, WIDE / 2, y + 126);
    g.textAlign = "left";
  };

  const reply = (bubble: HTMLElement) => {
    const script = bubble.querySelector("b")?.textContent ?? "", english = bubble.querySelector("span")!.textContent!;
    font(44);
    const rows = lines(english, WIDE - 150), tall = rows.length * 52 + (script ? 48 : 0) + 48, y = 1120 - tall;
    box(32, y, WIDE - 64, tall, color.cream, 28);
    g.fillStyle = color.cream;
    g.beginPath(); g.moveTo(WIDE / 2 - 22, y + 2); g.lineTo(WIDE / 2, y - 24); g.lineTo(WIDE / 2 + 22, y + 2); g.fill();
    g.textAlign = "center";
    g.fillStyle = color.ink;
    if (script) { fit(script, 32, WIDE - 120, 500, own); g.fillText(script, WIDE / 2, y + 52); }
    font(44);
    rows.forEach((r, i) => g.fillText(r, WIDE / 2, y + (script ? 48 : 0) + 58 + i * 52));
    g.textAlign = "left";
  };

  const paint = () => {
    if (!open) return;
    g.fillStyle = color.ink;
    g.fillRect(0, 0, WIDE, TALL);
    if (scene.live()) cover(scene.canvas, scene.canvas.width, scene.canvas.height);
    else {
      cover(picture, picture.naturalWidth, picture.naturalHeight);
      const glad = hero.querySelector<HTMLImageElement>("picture:not([hidden]) ~ picture:not([hidden]) img");
      if (glad?.naturalWidth) cover(glad, glad.naturalWidth, glad.naturalHeight);
      if (!drawn.hidden && drawn.naturalWidth) { const h = 460, w = (h * drawn.naturalWidth) / drawn.naturalHeight; g.drawImage(drawn, (WIDE - w) / 2, 330, w, h); }
    }
    if (!find("[data-split]").hidden) { tile(find("[data-wrote]"), 28); tile(find("[data-heard]"), WIDE - 28 - 324); }
    const bubble = find("[data-bubble]");
    if (ending) {
      box(32, 930, WIDE - 64, 190, color.ink, 28);
      g.textAlign = "center";
      g.fillStyle = color.cream;
      fit(words.forgives, 46, WIDE - 120);
      g.fillText(words.forgives, WIDE / 2, 1010);
      g.fillStyle = color.yellow;
      g.fillText(words.doesNot, WIDE / 2, 1076);
      g.textAlign = "left";
    } else if (!bubble.hidden) reply(bubble);
    else if (find("[data-split]").hidden) say();
    g.fillStyle = color.ink;
    g.fillRect(0, 1160, WIDE, 120);
    g.fillStyle = color.yellow;
    font(44);
    g.fillText(ADDRESS, 36, 1236);
    g.fillStyle = color.cream;
    g.textAlign = "right";
    font(24, 500);
    g.fillText(voice, WIDE - 36, 1232);
    g.textAlign = "left";
  };
  const turn = () => { paint(); frame = requestAnimationFrame(turn); };
  // The 3D canvas can be read only right after it was painted.
  if (scene.live()) scene.after(paint); else turn();
  paint();

  const rec = tape(canvas, openSound, (mix) => {
    const out = speaker(), street = scene.stream(), far = street ? openSound().createMediaStreamSource(street) : null;
    out.connect(mix);
    far?.connect(mix);
    return () => { out.disconnect(mix); far?.disconnect(); };
  });

  const end = () => { open = false; cancelAnimationFrame(frame); scene.after(null); };
  const still = () => new Promise<File>((ok, no) => canvas.toBlob((b) => (b ? ok(new File([b], "survive-india.png", { type: "image/png" })) : no(new Error("no picture"))), "image/png"));
  return {
    close() { ending = true; },
    async stop() {
      const film = await rec?.stop();
      end();
      return film ?? still();
    },
    drop() { rec?.drop(); end(); },
  };
}

/** Where the voice starts and ends in a recording, in seconds. */
export function spoken(b: AudioBuffer): { from: number; to: number } {
  const d = b.getChannelData(0), step = Math.round(b.sampleRate / 50), loud: number[] = [];
  for (let i = 0; i + step <= d.length; i += step) { let s = 0; for (let k = i; k < i + step; k++) s += d[k]! ** 2; loud.push(Math.sqrt(s / step)); }
  const bar = Math.max(...loud, 0) * 0.12, first = loud.findIndex((v) => v > bar), last = loud.findLastIndex((v) => v > bar);
  const from = Math.max(0, first / 50 - 0.15);
  return { from, to: Math.min(b.duration, last / 50 + 0.25, from + 4) };
}
