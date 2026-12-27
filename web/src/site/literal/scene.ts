// The street behind the hero: the 3D one when the phone can draw it, and the picture with a drawn thing on it when it cannot.
import type { NpcState, StreetHandle, StreetLook } from "../../street/api";
import { canDraw } from "../../stage/street";

export type Mood = "slip" | "right";
export const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Drawings in public/things for a thing that has another name there. A picture cannot rain. */
const DRAWN: Record<string, string> = { rain: "smile" };

export interface Scene {
  /** True when the 3D street is on the screen. */
  live(): boolean;
  /** Starts the 3D street. It resolves to false when the picture stays. */
  open(): Promise<boolean>;
  city(scene: string, things: readonly (string | null)[]): void;
  npc(state: NpcState): void;
  warm(): void;
  win(): void;
  mouth(level: number): void;
  drop(kind: string | null, mood?: Mood): void;
  sound(on: boolean): void;
  /** The street sounds, for the clip. */
  stream(): MediaStream | null;
  /** The part of the picture that the sheet covers. `top` is what the two tiles cover while a big thing is on the street. */
  cover(c: { bottom?: number; right?: number; top?: number }): void;
  canvas: HTMLCanvasElement;
  /** Called after each painted picture of the 3D street. */
  after(paint: (() => void) | null): void;
}

export function makeScene(root: HTMLElement): Scene {
  const canvas = root.querySelector("canvas")!, drawn = root.querySelector<HTMLImageElement>("[data-thing]")!;
  let street: StreetHandle | null = null, on = false, opening: Promise<boolean> | null = null;
  let place = "", want: string[] = [], frame: { bottom?: number; right?: number; top?: number } = {}, state: NpcState = "idle", sounds = false;
  let look: StreetLook = "dusk", last: { kind: string | null; mood: Mood } = { kind: null, mood: "slip" }, painted: (() => void) | null = null;

  // The picture has one face. Its glad one lies over it, cut like the picture, and it loads when the mic opens.
  let glad: HTMLPictureElement | null = null;
  const gladFace = () => {
    if (glad) return glad;
    glad = root.querySelector("picture")!.cloneNode(true) as HTMLPictureElement;
    for (const s of glad.querySelectorAll("source")) if (s.type === "image/avif") s.remove(); else s.srcset = "/site/street-phone-glad.webp";
    Object.assign(glad.querySelector("img")!, { alt: "", src: "/site/street-glad.webp" });
    glad.hidden = true;
    canvas.before(glad);
    return glad;
  };

  const off = () => {
    street?.dispose();
    street = null;
    on = false;
    root.removeAttribute("data-live");
  };
  const build = async () => {
    if (!canDraw()) return false;
    const { createStreet } = await import("../../street/index");
    const made = createStreet(canvas, { reducedMotion: calm });
    street = made;
    canvas.addEventListener("street:quality", () => { if (made.quality === "off") off(); });
    if (place) made.setScene(place);
    made.frame(frame);
    if (look !== "dusk") made.look(look);
    made.npc(state);
    if (sounds) made.sound(true);
    await made.ready;
    if (made.quality === "off" || street !== made) return false;
    if (painted) made.after(painted);
    on = true;
    root.dataset.live = "";
    if (last.kind) { // the joke did not wait for the 3D street: the drawn thing gives its place to the real one
      const { kind, mood } = last;
      if (kind === "rain") drawn.hidden = true;
      else void made.prepareBig([kind]).then(async () => {
        if (last.kind !== kind || street !== made) return;
        made.big(kind, mood);
        if (!calm) await new Promise((r) => setTimeout(r, 420)); // it falls: the drawn one stays until it lands
        if (last.kind === kind) drawn.hidden = true;
      });
    } else void made.prepareBig(want);
    // The street rests when nobody looks at it.
    new IntersectionObserver(([e]) => (e!.isIntersecting ? made.resume() : made.pause())).observe(root);
    return true;
  };

  return {
    canvas,
    live: () => on,
    open: () => (opening ??= build().catch((why) => { console.warn("The 3D street did not start. The picture stays.", why); off(); return false; })),
    city(id, things) {
      want = things.filter((t): t is string => t !== null && t !== "rain");
      if (place !== id) street?.setScene(id);
      place = id;
      if (on) void street?.prepareBig(want);
    },
    npc(s) { state = s; street?.npc(s); if (s === "listening" && !on) gladFace(); },
    warm: () => street?.warm(),
    win: () => void street?.win(),
    mouth: (l) => street?.mouth(l),
    drop(kind, mood = "slip") {
      last = { kind, mood };
      // Rain is the one right thing that is not a thing.
      const next = kind === "rain" ? "night" : "dusk";
      if (next !== look) street?.look((look = next));
      if (on) { drawn.hidden = true; return street!.big(kind === "rain" ? null : kind, mood); }
      if (mood === "right" || glad) gladFace().hidden = mood !== "right";
      const file = kind === null ? null : DRAWN[kind] ?? kind;
      drawn.hidden = !file;
      if (!file) return;
      drawn.dataset.mood = mood;
      drawn.src = `/things/${file}.webp`;
      drawn.style.animation = "none";
      void drawn.offsetWidth;
      drawn.style.animation = "";
    },
    sound(v) { sounds = v; street?.sound(v); },
    stream: () => street?.stream() ?? null,
    cover(c) { frame = c; street?.frame(c); },
    after(f) { painted = f; if (on) street?.after(f); },
  };
}
