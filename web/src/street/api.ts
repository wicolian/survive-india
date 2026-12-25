// The contract between the app and the 3D street.
// Owner: street. The app codes to this file and loads the street with a dynamic import.

export type NpcState = "idle" | "listening" | "talking" | "happy" | "annoyed" | "confused" | "leaving";

export interface StreetOptions {
  quality?: "auto" | "high" | "low";
  reducedMotion?: boolean;
}

export interface StreetHandle {
  /** Resolves when the first frame is on screen. */
  ready: Promise<void>;
  setScene(id: string): void;
  npc(state: NpcState): void;
  /** 0 to 1, from the level of the character's voice. Drives the mouth. */
  mouth(level: number): void;
  /** Show a thing the street heard ("lizard", "tooth", "rat"). `null` takes it away. */
  prop(kind: string | null): void;
  /** The number on the fare meter. `null` hides it. */
  fare(amount: number | null): void;
  pause(): void;
  resume(): void;
  dispose(): void;
  /** What the street picked for this device. "off" means no 3D: the app shows a still picture. */
  readonly quality: "high" | "low" | "off";
}

export type CreateStreet = (canvas: HTMLCanvasElement, opts?: StreetOptions) => StreetHandle;
