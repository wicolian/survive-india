// The street as films: the driver of each scene, filmed once for Street Stories, now also in the ride and on the front page.
// It is painted on one canvas, so the song can be recorded from it. The contract is that of the 3D street (api.ts).
import { dearData, dropFilms, fetchFilm } from "../majestic/film";
import type { CreateStreet, NpcState, StreetLook } from "./api";
import { makeSound, PROP_SOUND, type Sound } from "./sound";

/** The folder of each scene in public/majestic. */
export const FILMS: Readonly<Record<string, string>> = {
  "bengaluru-auto": "village", "bengaluru-flowers": "flowers", "bengaluru-fruit": "fruit", "chennai-auto": "rain", "delhi-auto": "ox", "kochi-auto": "person",
  "amritsar-auto": "promise", "kolkata-taxi": "taxi", "mumbai-auto": "bridge", "ahmedabad-auto": "vehicle", "hyderabad-auto": "old", "bhubaneswar-auto": "empty",
};
export const pictureOf = (scene: string) => `/majestic/${FILMS[scene] ?? "village"}/actor.webp`;

type Name = "listen" | "less" | "ask" | "hint" | "nod" | "calm" | "rage" | "win";
/** In the order that a ride needs them. */
const ORDER: readonly Name[] = ["listen", "less", "ask", "nod", "rage", "hint", "calm", "win"];
/** He says other words here than in these films. They play without sound, only while his voice is heard. */
const TALKS: readonly Name[] = ["less", "ask", "hint"];
/** The second of the angry film where he points at you with his mouth shut. Every driver has it there. */
const GLARE = 0.4;
/** A voice has small holes between two words. */
const HOLE = 320, FADE = 100, WIDE = 540, TALL = 960, FACE = 0.27;

interface Petal { x: number; y: number; vx: number; vy: number; turn: number; size: number; gold: boolean }

export const createStreet: CreateStreet = (canvas, opts = {}) => {
  const g = canvas.getContext("2d", { alpha: false })!, calm = !!opts.reducedMotion, sound: Sound = makeSound();
  let scene = "", films = new Map<Name, HTMLVideoElement>(), still: HTMLImageElement | null = null, before: HTMLImageElement | null = null, changed = 0;
  let npc: NpcState = "idle", out = false, look: StreetLook = "dusk", loud = -1e9, once: Name | null = null, tilt = 0, dark = 0, talk = 0;
  let playing: Name | null = null, last: Name | null = null, swapped = 0, jumped = 0;
  let song: { at(): number } | null = null, thing: { kind: string; picture: HTMLImageElement; from: number; size: number; falls: boolean } | null = null;
  let cover: { bottom?: number; right?: number; top?: number } | null = null, paint: (() => void) | null = null;
  let petals: Petal[] = [], raining = 0, frame = 0, paused = false, gone = false, off = false, then = performance.now();
  let first: () => void;
  const ready = new Promise<void>((r) => { first = r; });

  const image = (src: string) => new Promise<HTMLImageElement>((yes, no) => {
    const i = Object.assign(new Image(), { decoding: "async" as const, src });
    i.onload = () => yes(i);
    i.onerror = () => no(new Error(`street: no picture ${src}`));
  });

  const forget = () => {
    for (const v of films.values()) { v.pause(); v.removeAttribute("src"); v.load(); v.remove(); }
    films = new Map();
    playing = last = once = null;
  };
  /** One film after the other. A film that does not come is not missed: the one before it goes on. */
  async function load(id: string) {
    const folder = `/majestic/${FILMS[id] ?? "village"}`, list = dearData() ? ORDER.slice(0, 2) : ORDER;
    dropFilms(ORDER.map((n) => `${folder}/${n}.mp4`));
    for (const name of list) {
      while (paused && !gone && scene === id) await new Promise((r) => setTimeout(r, 400));
      const src = await fetchFilm(`${folder}/${name}.mp4`).catch(() => null);
      if (gone || scene !== id) return;
      if (!src) continue;
      const v = Object.assign(document.createElement("video"), { muted: true, playsInline: true, preload: "auto", loop: name === "listen", src });
      v.setAttribute("playsinline", "");
      // An iPhone gives no picture of a film that is not in the page.
      Object.assign(v.style, { position: "absolute", width: "1px", height: "1px", opacity: "0", pointerEvents: "none" });
      v.setAttribute("aria-hidden", "true");
      v.tabIndex = -1;
      v.addEventListener("ended", () => { if (once === name) once = null; else if (playing === name && TALKS.includes(name)) talk++; });
      canvas.after(v);
      films.set(name, v);
    }
  }

  const speaks = () => performance.now() - loud < HOLE;
  /** The film for this moment, or null: the picture. */
  function wanted(): Name | null {
    if (calm) return null;
    if (song && films.has("win")) return "win";
    if (once && films.has(once)) return once;
    if (out && films.has("rage")) return "rage";
    if (speaks()) {
      const here = TALKS.filter((n) => films.has(n));
      if (here.length) return here[talk % here.length]!;
    }
    return films.has("listen") ? "listen" : null;
  }
  function turn(now: number) {
    const want = wanted();
    if (want !== playing) {
      if (playing) films.get(playing)?.pause();
      last = playing;
      playing = want;
      swapped = now;
      const v = want && films.get(want);
      if (v && want !== "listen") v.currentTime = want === "rage" ? GLARE : 0;
      jumped = 0;
    }
    const v = playing && films.get(playing);
    if (!v) return;
    if (playing === "win" && song) {
      const at = Math.min(song.at(), v.duration - 0.05);
      // Each jump costs a slow phone some pictures, so it may not jump all the time.
      if (Math.abs(v.currentTime - at) > 0.25 && !v.seeking && now - jumped > 1500) { v.currentTime = at + 0.08; jumped = now; }
    }
    if (playing === "rage" && !speaks()) {
      // Between his lines he holds the look.
      if (!v.paused) { v.pause(); v.currentTime = GLARE; }
      return;
    }
    // Before he smiles again at the end of it, he starts over.
    if (playing === "rage" && v.currentTime > 1.15) v.currentTime = 0.05;
    if (TALKS.includes(playing!) && v.ended) v.currentTime = 0;
    if (v.paused && !paused) void v.play().catch(() => { /* It starts at the next picture. */ });
  }

  /** The part of the canvas that no sheet covers. */
  function free() {
    const { width: w, height: h } = canvas, top = (cover?.top ?? 0) * h;
    return { x: 0, y: top, w: w * (1 - (cover?.right ?? 0)), h: Math.max(1, h * (1 - (cover?.bottom ?? 0)) - top) };
  }
  function size() {
    const box = canvas.getBoundingClientRect(), dense = Math.min(devicePixelRatio || 1, 2);
    const w = Math.max(2, Math.round((canvas.offsetWidth || box.width) * dense)), h = Math.max(2, Math.round((canvas.offsetHeight || box.height) * dense));
    if (w !== canvas.width || h !== canvas.height) { canvas.width = w; canvas.height = h; }
  }
  type Drawn = HTMLVideoElement | HTMLImageElement;
  const has = (d: Drawn | null | undefined): d is Drawn => !!d && (d instanceof HTMLVideoElement ? d.readyState >= 2 && d.videoWidth > 0 && !d.seeking : d.naturalWidth > 0);
  /** Fills the canvas. His face stands in the upper part of what the sheet leaves free. */
  function put(d: Drawn, light: number) {
    const { width: w, height: h } = canvas, f = free(), dances = d === films.get("win"), room = f.w > f.h * 0.9 && h > 460 * Math.min(devicePixelRatio || 1, 2);
    // A wide window would make his face as big as a house, and soft. There he stands in front of his own street, out of focus.
    const fill = room ? h * 1.4 / TALL : Math.max(w / WIDE, Math.max(f.h, h * 0.94) / TALL);
    // While he dances the whole of him is in the picture.
    const k = (dances ? Math.min(fill, f.h * 1.03 / TALL) : fill) * (1 + Math.abs(tilt) * 0.12), dw = WIDE * k, dh = TALL * k, wide = dw < w - 1;
    const y = dances ? f.y + f.h * 1.03 - dh : Math.min(0, Math.max(h - dh, f.y + f.h * (f.h < f.w * 0.75 ? 0.5 : 0.36) - dh * FACE));
    const mid = f.x + f.w / 2;
    g.save();
    g.globalAlpha = light;
    if (wide) backdrop();
    g.translate(mid, h * 0.9);
    g.rotate(tilt * 0.035);
    g.drawImage(d, -dw / 2, y - h * 0.9, dw, dh);
    g.restore();
    if (dances && y + dh < h - 1) {
      // The words of the song stand under his feet, on the dark.
      const end = y + dh, soft = g.createLinearGradient(0, end - dh * 0.13, 0, end);
      soft.addColorStop(0, "rgb(21 16 26 / 0)");
      soft.addColorStop(1, "rgb(21 16 26)");
      g.save();
      g.globalAlpha = light;
      g.fillStyle = soft;
      g.fillRect(0, end - dh * 0.13, w, h - end + dh * 0.13);
      g.restore();
    }
    if (!wide) return;
    const edge = dw * (dances ? 0.12 : 0.2), steps = 28, step = edge / steps;
    for (const side of [-1, 1]) for (let i = 0; i < steps; i++) {
      const part = 1 - i / steps, x = side < 0 ? mid - dw / 2 + i * step : mid + dw / 2 - (i + 1) * step;
      // Whole pixels, or two strips meet in one and leave a line.
      const from = i || side > 0 ? Math.round(x) : Math.floor(x) - 1, to = i || side < 0 ? Math.round(x + step) : Math.ceil(x + step) + 1;
      g.save();
      g.beginPath();
      g.rect(from, 0, to - from, h);
      g.clip();
      g.globalAlpha = light * part * part * (3 - 2 * part);
      backdrop();
      g.restore();
    }
  }
  /** His street out of focus: a very small copy of the picture, made large. Safari has no blur on a canvas. */
  const small = Object.assign(document.createElement("canvas"), { width: 36, height: 26 });
  let smallOf: HTMLImageElement | null = null;
  function backdrop() {
    if (!has(still)) return;
    if (smallOf !== still) {
      const s = small.getContext("2d")!;
      s.imageSmoothingQuality = "high";
      s.drawImage(still, 0, still.naturalHeight * 0.04, still.naturalWidth, still.naturalWidth * 0.72, 0, 0, small.width, small.height);
      s.fillStyle = "rgb(21 16 26 / 0.42)";
      s.fillRect(0, 0, small.width, small.height);
      smallOf = still;
    }
    g.imageSmoothingQuality = "high";
    g.drawImage(small, 0.5, 0.5, small.width - 1, small.height - 1, 0, 0, canvas.width, canvas.height);
  }

  function weather(now: number, dt: number) {
    const { width: w, height: h } = canvas, wet = look === "night" || look === "rain";
    raining += ((wet ? 1 : 0) - raining) * Math.min(1, dt * 3);
    if (raining < 0.02) return;
    g.fillStyle = `rgb(24 30 66 / ${0.38 * raining})`;
    g.fillRect(0, 0, w, h);
    if (calm) return;
    g.strokeStyle = `rgb(214 226 255 / ${0.42 * raining})`;
    g.lineWidth = Math.max(1, w / 420);
    g.beginPath();
    for (let i = 0; i < 90; i++) {
      const x = ((i * 137.5) % 100) / 100 * w * 1.2, fall = ((now * (0.9 + (i % 7) * 0.09)) / 1000 + (i * 0.618) % 1) % 1, y = fall * h * 1.15 - h * 0.1, long = h * 0.045;
      g.moveTo(x - fall * w * 0.12, y);
      g.lineTo(x - fall * w * 0.12 - long * 0.18, y + long);
    }
    g.stroke();
  }
  function throwPetals(count: number) {
    const { width: w, height: h } = canvas;
    for (let i = 0; i < count; i++) petals.push({ x: Math.random() * w, y: -Math.random() * h * 0.5, vx: (Math.random() - 0.5) * w * 0.1, vy: h * (0.22 + Math.random() * 0.2), turn: Math.random() * 6, size: w * (0.012 + Math.random() * 0.012), gold: i % 3 > 0 });
  }
  function flowers(dt: number) {
    for (const p of petals) {
      p.x += (p.vx + Math.sin(p.turn) * canvas.width * 0.05) * dt;
      p.y += p.vy * dt;
      p.turn += dt * 3;
      g.save();
      g.translate(p.x, p.y);
      g.rotate(p.turn);
      g.fillStyle = p.gold ? "#f8b71e" : "#ee7a1b";
      g.beginPath();
      g.ellipse(0, 0, p.size, p.size * 0.55 * Math.abs(Math.cos(p.turn * 0.8)) + 1, 0, 0, 7);
      g.fill();
      g.restore();
    }
    petals = petals.filter((p) => p.y < canvas.height * 1.05);
  }
  function drawThing(now: number) {
    if (!thing || !has(thing.picture)) return;
    const f = free(), age = calm ? 9 : (now - thing.from) / 1000, side = Math.min(f.h * thing.size, f.w * thing.size), ratio = thing.picture.naturalWidth / thing.picture.naturalHeight;
    const w = ratio > 1 ? side : side * ratio, h = w / ratio, x = f.x + f.w * 0.76 - w / 2 + Math.min(0, f.w * 0.24 - w / 2 - f.w * 0.02), floor = f.y + f.h * (f.w > f.h * 1.3 && f.h < 460 * Math.min(devicePixelRatio || 1, 2) ? 0.7 : f.w < 460 * Math.min(devicePixelRatio || 1, 2) ? 0.78 : 0.93); // above his words
    // It falls, squashes when it lands, and stands.
    const fall = thing.falls ? Math.min(1, age / 0.42) : 1, landed = age - (thing.falls ? 0.42 : 0), pop = thing.falls ? 1 : 1 - Math.exp(-Math.max(0, age) * 9);
    const squash = landed > 0 ? Math.exp(-landed * 7) * Math.cos(landed * 22) * 0.22 : 0, alive = Math.sin(now / 420) * 0.012;
    g.save();
    g.fillStyle = `rgb(12 8 16 / ${0.4 * fall})`;
    g.beginPath();
    g.ellipse(x + w / 2, floor, w * 0.42 * fall, h * 0.055, 0, 0, 7);
    g.fill();
    g.translate(x + w / 2, floor - (1 - fall * fall) * (f.h + h));
    g.scale(pop * (1 + squash - alive), pop * (1 - squash + alive));
    g.drawImage(thing.picture, -w / 2, -h, w, h);
    g.restore();
  }

  function draw(now: number) {
    const dt = Math.min(0.1, (now - then) / 1000), { width: w, height: h } = canvas;
    then = now;
    size();
    turn(now);
    const lean = npc === "confused" ? 1 : 0;
    tilt += (lean - tilt) * Math.min(1, dt * 6);
    dark += ((npc === "leaving" ? 1 : 0) - dark) * Math.min(1, dt * 2.5);
    g.fillStyle = "#15101a";
    g.fillRect(0, 0, w, h);
    const film = playing ? films.get(playing) : null, old = last ? films.get(last) : null, mix = Math.min(1, (now - swapped) / FADE);
    if (now - changed < 300 && has(before)) put(before, 1);
    if (has(still)) put(still, Math.min(1, (now - changed) / 300));
    if (has(old) && (mix < 1 || !has(film))) put(old, 1);
    if (has(film)) put(film, has(old) || has(still) ? mix : 1);
    else if (film) swapped = now;
    weather(now, dt);
    drawThing(now);
    if (petals.length) flowers(dt);
    if (dark > 0.01) { g.fillStyle = `rgb(21 16 26 / ${0.6 * dark})`; g.fillRect(0, 0, w, h); }
    sound.update(dt);
    if (has(still)) first();
    paint?.();
  }
  let errors = 0;
  const run = (now: number) => {
    if (gone || paused || off) return;
    frame = requestAnimationFrame(run);
    try { draw(now); errors = 0; } catch (why) {
      if (++errors < 3) return;
      off = true;
      cancelAnimationFrame(frame);
      console.warn("The filmed street stopped. The picture stays.", why);
      canvas.dispatchEvent(new CustomEvent("street:quality", { detail: "off" }));
      first();
    }
  };
  const go = () => { cancelAnimationFrame(frame); then = performance.now(); frame = requestAnimationFrame(run); };

  function setScene(id: string) {
    if (id === scene) return;
    scene = id;
    forget();
    sound.city(id.split("-")[0]!);
    void image(pictureOf(id)).then((i) => {
      if (scene !== id) return;
      before = still;
      still = i;
      changed = performance.now();
    }, (why) => { console.warn(why); off = !still; first(); });
    if (!calm) void load(id);
  }
  function show(kind: string | null, large: number, falls: boolean, pitch: number) {
    if (kind === null) return void (thing = null);
    const from = performance.now();
    void image(`/things/${kind}.webp`).then((picture) => {
      if (gone || wants !== kind) return;
      thing = { kind, picture, from: performance.now(), size: large, falls: falls && !calm };
      if (falls) sound.play("thud", 0.4, 0.3);
      if (kind in PROP_SOUND) sound.play(PROP_SOUND[kind as keyof typeof PROP_SOUND], falls ? 0.5 : 0.1, 0.3, pitch);
    }, () => { /* Not every word has a drawing. The words say it too. */ });
    return void from;
  }
  let wants: string | null = null;
  const play = (name: Name) => {
    if (calm || !films.has(name) || song) return;
    once = name;
    // The same film again starts from its first picture.
    if (playing === name) films.get(name)!.currentTime = 0;
  };

  // A canvas of an app that has not picked a street yet shows the first one.
  queueMicrotask(() => { if (!scene && !gone) setScene("bengaluru-auto"); });
  go();

  return {
    ready,
    setScene,
    npc(state) {
      const same = npc === state;
      npc = state;
      sound.duck(state === "listening" || state === "talking" || state === "angry");
      if (state === "angry") { out = true; once = null; }
      else if (state === "idle" || state === "happy" || state === "leaving") out = false;
      if (state === "happy" && !same) play("nod");
    },
    calmed() {
      if (!out) return;
      out = false;
      npc = "idle";
      play("calm");
      sound.play("sorry", 0.3);
    },
    warm() { if (!out) play("nod"); },
    nod() { if (!out && !speaks()) play("nod"); },
    mouth(level) {
      if (level <= 0.06) return;
      // His voice is more important than a nod.
      if (once === "nod") once = null;
      loud = performance.now();
    },
    prop(kind) { wants = kind; show(kind, 0.42, false, 1); },
    big(kind, mood = "slip") { wants = kind; show(kind, mood === "slip" ? 0.72 : 0.46, true, mood === "slip" ? 0.72 : 1); },
    async prepareBig(kinds) { await Promise.all(kinds.map((k) => image(`/things/${k}.webp`).catch(() => null))); },
    after(p) { paint = p; },
    fare() { /* The price stands on the sheet. */ },
    pause() { if (paused) return; paused = true; cancelAnimationFrame(frame); for (const v of films.values()) v.pause(); sound.hold(true); },
    resume() { if (!paused || gone) return; paused = false; sound.hold(false); go(); },
    dispose() { gone = true; cancelAnimationFrame(frame); forget(); sound.dispose(); },
    get quality() { return off ? "off" : "high"; },
    sound: (on) => sound.on(on),
    stream: () => sound.stream(),
    look(name) { look = name; sound.look(name); },
    async win() {
      sound.play("win");
      play("nod");
      if (calm) return;
      throwPetals(70);
      await new Promise((r) => setTimeout(r, 3000));
    },
    dance(s) {
      song = calm ? null : s;
      if (song) { thing = null; once = null; throwPetals(40); }
    },
    frame(c) { cover = c; },
  };
};
