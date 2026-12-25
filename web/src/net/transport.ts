import type { DrillOut, EarReport, Lang, SarvamReceipt, SceneInfo, StreetError, StreetOpen, StreetReading, TurnOut } from "../contract";

/** Everything the app asks of a server. `http.ts` is the real one, `mock.ts` is canned. */
export interface Transport {
  scenes(ui: Lang): Promise<SceneInfo[]>;
  /** Is there room for one more ride today? It costs nothing. */
  open(): Promise<StreetOpen>;
  start(a: { city: string; scene?: string; ui: Lang }): Promise<TurnOut>;
  turn(a: { session: string; audio: Blob; line?: string }, signal?: AbortSignal): Promise<TurnOut>;
  drill(a: { session: string; word: string; audio: Blob }, signal?: AbortSignal): Promise<DrillOut>;
  /** What the whole ride used at Sarvam. */
  receipt(session: string): Promise<SarvamReceipt>;
  /** The player's own voice says a line or a word. */
  voice(a: { session: string; line?: string; word?: string; sample: Blob }): Promise<Blob>;
  /** Reads a photo of a sign. */
  street(a: { photo: Blob; lang: Lang; player: Lang }, signal?: AbortSignal): Promise<StreetReading>;
  ear(a: { audio: Blob; text: string; lang: Lang; ui: Lang }, signal?: AbortSignal): Promise<EarReport>;
}

export type Failure = StreetError["error"] | "offline" | "late";

export class NetError extends Error {
  constructor(
    readonly failure: Failure,
    /** From the server, in the player's language. */
    readonly said?: string,
    readonly retryAfter?: number,
    /** The language that is on the photo, when it is not the one that was asked for. */
    readonly seen?: Lang,
    /** For "budget": the limit of the whole street, or of this address. */
    readonly full?: "street" | "you",
  ) {
    super(failure);
  }
}
