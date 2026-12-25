import type { CreateStreet, NpcState, StreetHandle } from "../street/api";

/** The 3D street, when it is built. The glob is empty until then, and the still picture stays. */
const built = import.meta.glob<Record<string, unknown>>("../street/index.ts");

let handle: StreetHandle | null = null;
/** The cities that the 3D street has. The street module can export CITIES. The others keep their still picture. */
let cities: readonly string[] = ["bengaluru"];
const now = { scene: "", npc: "idle" as NpcState, prop: null as string | null, fare: null as number | null, sound: false, cover: null as { bottom?: number; right?: number } | null };

/** Remembers what the app asked for, so a street that loads late starts in the right state. */
export const street = {
  setScene(id: string) {
    if (id !== now.scene) handle?.setScene(id);
    now.scene = id;
  },
  npc(state: NpcState) {
    if (state !== now.npc) handle?.npc(state);
    // The still picture has one move: he drives off, and the next one comes.
    document.querySelector(".stage")?.setAttribute("data-npc", state);
    now.npc = state;
  },
  mouth: (level: number) => handle?.mouth(level),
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
  /** The part of the picture that the sheet covers, as fractions. */
  frame(cover: { bottom?: number; right?: number }) {
    now.cover = cover;
    handle?.frame(cover);
  },
  off: () => handle?.quality === "off",
  has: (city: string | undefined) => !!city && cities.includes(city),
  pause: () => handle?.pause(),
  resume: () => handle?.resume(),
};

/** A browser that draws 3D on the processor would freeze the talk button. It keeps the still picture.
 *  `?street=3d` and `?street=still` choose by hand. */
function canDraw(): boolean {
  const wish = new URLSearchParams(location.search).get("street");
  if (wish) return wish === "3d";
  const gl = document.createElement("canvas").getContext("webgl2", { failIfMajorPerformanceCaveat: true });
  if (!gl) return false;
  const info = gl.getExtension("WEBGL_debug_renderer_info");
  const by = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  gl.getExtension("WEBGL_lose_context")?.loseContext();
  return !/swiftshader|llvmpipe|software|basic render/i.test(by);
}

/** Resolves to true when the first 3D frame is on the canvas. False: keep the still picture. */
export async function openStreet(canvas: HTMLCanvasElement): Promise<boolean> {
  const load = Object.values(built)[0];
  if (!load || handle || !canDraw()) return false;
  try {
    const mod = await load();
    const create = (mod.createStreet ?? mod.default) as CreateStreet;
    if (Array.isArray(mod.CITIES)) cities = mod.CITIES as string[];
    const made = create(canvas, {
      quality: "auto",
      reducedMotion: matchMedia("(prefers-reduced-motion: reduce)").matches,
    });
    if (made.quality === "off") {
      made.dispose();
      return false;
    }
    document.documentElement.dataset.street = made.quality;
    if (now.scene) made.setScene(now.scene);
    made.npc(now.npc);
    made.prop(now.prop);
    made.fare(now.fare);
    if (now.cover) made.frame(now.cover);
    if (now.sound) made.sound(true);
    handle = made;
    await made.ready;
    return true;
  } catch (e) {
    console.warn("The 3D street did not start. The still picture stays.", e);
    handle = null;
    return false;
  }
}

export function closeStreet() {
  handle?.dispose();
  handle = null;
}
