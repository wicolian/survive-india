import type { CreateStreet, NpcState, StreetHandle, StreetLook } from "../street/api";
import type { Feel } from "../game/tone";

/** The filmed street. `?street=3d` shows the one that we built before it. */
const old3d = () => new URLSearchParams(location.search).get("street") === "3d";

let handle: StreetHandle | null = null;
let broken = false, painted = false;
let picture: HTMLCanvasElement | null = null;
let unguard = () => {};
/** The cities that the street has. A city that is not here keeps its still picture. */
const cities: readonly string[] = ["bengaluru", "chennai", "hyderabad", "delhi", "kolkata", "mumbai", "kochi", "ahmedabad", "amritsar", "bhubaneswar"];
const now = { look: "dusk" as StreetLook, scene: "", npc: "idle" as NpcState, out: false, prop: null as string | null, fare: null as number | null, sound: false, cover: null as { bottom?: number; right?: number } | null };

/** Remembers what the app asked for, so a street that loads late starts in the right state. */
export const street = {
  setScene(id: string) {
    if (id !== now.scene) handle?.setScene(id);
    now.scene = id;
  },
  look(name: StreetLook) {
    if (name !== now.look) handle?.look(name);
    now.look = name;
  },
  npc(feel: Feel) {
    const stage = document.querySelector<HTMLElement>(".stage");
    // The still picture moves by these two: see styles/stage.css. It has the same rule as the 3D street: an angry driver stays
    // out while he talks and listens.
    if (feel === "angry") now.out = true;
    else if (feel === "idle" || feel === "happy" || feel === "calmed" || feel === "leaving") now.out = false;
    stage?.toggleAttribute("data-out", now.out);
    stage?.setAttribute("data-npc", feel === "calmed" || feel === "warm" ? "happy" : feel);
    if (feel === "calmed" || feel === "warm") {
      handle?.[feel]();
      return;
    }
    if (feel !== now.npc) handle?.npc(feel);
    now.npc = feel;
  },
  nod: (kind: "nod" | "tilt") => void handle?.nod(kind),
  mouth(level: number) {
    handle?.mouth(level);
    if (!handle) document.querySelector<HTMLElement>(".stage")?.style.setProperty("--mouth", level.toFixed(2));
  },
  prop(kind: string | null) {
    if (kind !== now.prop) handle?.prop(kind);
    now.prop = kind;
  },
  fare(amount: number | null) {
    if (amount !== now.fare) handle?.fare(amount);
    now.fare = amount;
  },
  /** Street noise. Off while the microphone is open: the ear must hear the player, not our own traffic. */
  sound(on: boolean) {
    if (on !== now.sound) handle?.sound(on);
    now.sound = on;
  },
  win: () => void handle?.win(),
  /** Can he dance here? Only on a street that shows this city, and not for a person who asked for less motion. */
  dances: (city: string | undefined) => painted && !street.off() && street.has(city) && !matchMedia("(prefers-reduced-motion: reduce)").matches,
  dance: (song: Parameters<StreetHandle["dance"]>[0]) => void handle?.dance(song),
  /** The canvas for a film, when the phone keeps up with the street. `paint` is called after each picture. */
  camera: () => (painted && handle?.quality === "high" ? picture : null),
  after: (paint: (() => void) | null) => void handle?.after(paint),
  /** The part of the picture that the sheet covers, as fractions. */
  frame(cover: { bottom?: number; right?: number }) {
    now.cover = cover;
    handle?.frame(cover);
  },
  off: () => broken || handle?.quality === "off",
  has: (city: string | undefined) => !!city && cities.includes(city),
  pause: () => handle?.pause(),
  resume: () => handle?.resume(),
};

/** `?street=still` keeps the picture. */
export const isStill = () => new URLSearchParams(location.search).get("street") === "still";

/** A browser that draws 3D on the processor would freeze the talk button. It keeps the still picture.
 *  `?street=3d` and `?street=still` choose by hand. */
export function canDraw(): boolean {
  const wish = new URLSearchParams(location.search).get("street");
  if (wish) return wish === "3d";
  const gl = document.createElement("canvas").getContext("webgl2", { failIfMajorPerformanceCaveat: true });
  if (!gl) return false;
  const info = gl.getExtension("WEBGL_debug_renderer_info");
  const by = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  gl.getExtension("WEBGL_lose_context")?.loseContext();
  return !/swiftshader|llvmpipe|software|basic render/i.test(by);
}

/** A street that throws on every frame is a frozen street. Three errors, and the still picture comes back. */
function guard(canvas: HTMLCanvasElement) {
  let errors = 0;
  const seen = (e: ErrorEvent) => {
    if (!String(e.error?.message ?? e.message).startsWith("street:") || ++errors < 3) return;
    broken = true;
    closeStreet();
    canvas.dispatchEvent(new CustomEvent("street:quality", { detail: "off" }));
  };
  window.addEventListener("error", seen);
  return () => window.removeEventListener("error", seen);
}

/** Resolves to true when the first frame is on the canvas. False: keep the still picture. */
export async function openStreet(canvas: HTMLCanvasElement): Promise<boolean> {
  if (handle || (old3d() ? !canDraw() : isStill())) return false;
  try {
    const { createStreet }: { createStreet: CreateStreet } = old3d() ? await import("../street/index") : await import("../street/filmed");
    const made = createStreet(canvas, {
      quality: "auto",
      reducedMotion: matchMedia("(prefers-reduced-motion: reduce)").matches,
    });
    if (made.quality === "off") {
      made.dispose();
      return false;
    }
    document.documentElement.dataset.street = made.quality;
    if (now.scene) made.setScene(now.scene);
    if (now.look !== "dusk") made.look(now.look);
    if (now.out) made.npc("angry");
    made.npc(now.npc);
    made.prop(now.prop);
    made.fare(now.fare);
    if (now.cover) made.frame(now.cover);
    if (now.sound) made.sound(true);
    handle = made;
    unguard = guard(canvas);
    await made.ready;
    picture = canvas;
    painted = handle === made;
    return !street.off();
  } catch (e) {
    console.warn("The street did not start. The still picture stays.", e);
    closeStreet();
    return false;
  }
}

export function closeStreet() {
  unguard();
  handle?.dispose();
  handle = null;
  painted = false;
  picture = null;
}
