// The contract between the app and the 3D street.
// Owner: street. The app codes to this file and loads the street with a dynamic import:
//   const { createStreet } = await import("./street/index");
//   const street = createStreet(canvas);
// Every call is safe at any time, also before `ready` and when `quality` is "off".
//
// Changes (additive only):
// 25 Dec: the canvas sends a DOM event "street:quality" when `quality` changes while it runs.
// 25 Dec: the state "angry", calmed(), warm().
// 25 Dec: sound(), look(), win(), frame(), and the option `backend`.
// 28 Dec: nod().
// 28 Dec: dance().
// 26 Dec: big(), prepareBig(), after(): the literal street of the home page (literal.ts).

/** "angry": the driver gets out (a seller comes round the cart), walks close to the player and tells the player off. People
 *  stop and look. He stays there through "talking", "listening", "annoyed" and "confused", until `calmed()`, "idle" or
 *  "happy" send him back to his seat. "leaving" sends him back too, and then he drives away: that is every "no deal". */
export type NpcState = "idle" | "listening" | "talking" | "happy" | "annoyed" | "confused" | "angry" | "leaving";

export type StreetLook = "dusk" | "day" | "night" | import("../contract").RideDay;

export interface StreetOptions {
  /** Optional eye position on the playable pavement. No effect in the regular ride. */
  pavement?: { distance: number; turn: number; step: number };
  quality?: "auto" | "high" | "low";
  reducedMotion?: boolean;
  /** "webgl" skips WebGPU, for tests. Safari, and so every browser on an iPhone, always gets WebGL 2. */
  backend?: "auto" | "webgl";
  /** For measuring only: puts the stage on `canvas.lab`, and sets edge smoothing by hand. */
  lab?: { smooth?: boolean };
}

export interface StreetHandle {
  /** Resolves when the first frame is on screen, or when `quality` became "off". It never rejects. */
  ready: Promise<void>;
  setScene(id: string): void;
  npc(state: NpcState): void;
  /** 0 to 1, from the level of the character's voice. Drives the mouth. */
  mouth(level: number): void;
  /** The player said sorry to an angry driver: he breathes out, waves it off and goes back to his seat. Call it once, then
   *  go on with `npc("talking")` or any other state. Without an angry driver it does nothing. */
  calmed(): void;
  /** The player said a kind word: a nod and a hand on the chest, 1.6 s, on top of any state. Call it once for each time. */
  warm(): void;
  /** He heard something and thinks about it: two small nods, or the head to one side. About 1 s, on top of any state. */
  nod(kind: "nod" | "tilt"): void;
  /** Show a thing the street heard ("lizard", "tooth", "rat"). `null` takes it away. */
  prop(kind: string | null): void;
  /** The big moment: the thing falls out of the sky next to the driver, lands and grows. "slip" makes it as big as the auto and
   *  people run to look; "right" keeps it friendly. It takes about 1.6 s. `null` takes it away. Not for the ride: that has prop(). */
  big(kind: string | null, mood?: "slip" | "right"): void;
  /** Build these shapes while nobody waits, so that big() does not stop the picture. Call it after `ready`. */
  prepareBig(kinds: readonly string[]): Promise<void>;
  /** Called after each painted picture, while the pixels can still be read. For a clip or a photo. `null` ends it. */
  after(paint: (() => void) | null): void;
  /** The number on the fare meter. `null` hides it. */
  fare(amount: number | null): void;
  pause(): void;
  resume(): void;
  dispose(): void;
  /** What the street picked for this device. "off" means no 3D: the app shows a still picture. */
  readonly quality: "high" | "low" | "off";

  /** Street sounds. Call `sound(true)` from a tap: browsers block sound before one. Starts silent. */
  sound(on: boolean): void;
  /** The street sounds as a stream, for a clip that is recorded on this device. Null while there is no sound. */
  stream(): MediaStream | null;
  /** Time of day. "night" also brings rain. Default "dusk". */
  look(name: StreetLook): void;
  /** The deal is done: a short camera move and marigold petals. Resolves when it ends (about 3 s). */
  win(): Promise<void>;
  /** He gets out, comes close and dances to a song that the app plays: the camera cuts on its lines, and the auto and the people
   *  hop to it. `null` ends it, and he goes back to his seat. With reduced motion nothing happens. */
  dance(song: import("./dance").Song | null): void;
  /** The part of the canvas that the app covers, as fractions. Default: `bottom` 0.4 in portrait, 0 in landscape. */
  frame(cover: { bottom?: number; right?: number; top?: number } | null): void;
}

export type CreateStreet = (canvas: HTMLCanvasElement, opts?: StreetOptions) => StreetHandle;
