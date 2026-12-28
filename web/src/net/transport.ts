import type { StartRide, CallOut, DrillOut, EarReport, HeardLang, HeardLanguage, Lang, OwnNo, OwnPart, OwnResult, OwnTalk, OwnTurn, PhraseHeard, ReviewOut, SarvamReceipt, SayOut, SceneInfo, StreetError, StreetOpen, StreetReading, TurnOut } from "../contract";

/** Everything the app asks of a server. `http.ts` is the real one, `mock.ts` is canned. */
export interface Transport {
  scenes(ui: Lang): Promise<SceneInfo[]>;
  /** Is there room for one more ride today? It costs nothing. */
  open(): Promise<StreetOpen>;
  start(a: StartRide): Promise<TurnOut>;
  /** `loud`: next to the first line of the player. 1 is the same, 2 is twice the level. A hint, never a proof.
   *  `at`: the number of the turn that this answers. A line that was sent too early is taken back by sending the whole one. */
  turn(a: { session: string; audio: Blob; line?: string; loud?: number; at?: number }, signal?: AbortSignal): Promise<TurnOut>;
  drill(a: { session: string; word: string; audio: Blob }, signal?: AbortSignal): Promise<DrillOut>;
  /** The player does not say the word of `ask` again. */
  carryOn(a: { session: string }, signal?: AbortSignal): Promise<TurnOut>;
  /** What a line of the player says that the character heard. It comes after the turn, so his answer never waits for it. */
  means(a: { session: string; text: string }): Promise<{ meaning?: string | null }>;
  /** What the whole ride used at Sarvam. */
  receipt(session: string): Promise<SarvamReceipt>;
  /** The player's own voice says a line or a word. */
  voice(a: { session: string; line?: string; word?: string; sample: Blob }): Promise<Blob>;
  /** Reads a photo of a sign. */
  /** `onPart` gets the lines as soon as they are read: first without meanings, then with them. */
  street(a: { photo: Blob; lang: Lang; player: Lang }, signal?: AbortSignal, onPart?: (items: StreetReading["items"]) => void): Promise<StreetReading>;
  /** "How do I say this?" */
  say(a: { audio: Blob; lang: Lang; ui: Lang }, signal?: AbortSignal): Promise<SayOut>;
  /** A phone call: `agent` picks up, then `call` from the last answer goes back with each line. */
  call(a: { agent: string; ui: Lang } | { call: string; audio: Blob; ui: Lang }, signal?: AbortSignal): Promise<CallOut>;
  review(a: { call: string; ui: Lang }): Promise<ReviewOut>;
  /** "Practise your own talk": a wish, spoken or written, becomes a talk of three lines. `onPart` gets each part as it comes. */
  plan(a: { audio?: Blob; wish?: string; ready?: string; lang: Lang; ui: Lang }, signal?: AbortSignal, onPart?: (part: OwnPart) => void): Promise<OwnTalk | { no: OwnNo }>;
  /** One line of that talk, or the one word it waits for. `skip`: the player goes on without it. */
  own(a: { talk: string; audio?: Blob; skip?: "yes"; ui: Lang }, signal?: AbortSignal): Promise<OwnTurn>;
  choose(a: { talk: string; choice: number; ui: Lang }, signal?: AbortSignal): Promise<OwnResult>;
  /** `fixed`: a sample file of the page, so a kept answer will do. Never for the voice of a person. */
  ear(a: { audio: Blob; text: string; lang: Lang; ui: Lang; fixed?: "yes" }, signal?: AbortSignal): Promise<EarReport>;
  /** The languages that Sarvam hears and does not speak, with their ten phrases. */
  phrases(): Promise<HeardLanguage[]>;
  /** What Sarvam heard of one phrase. It is never a verdict. `phrase` is the id. */
  phrase(a: { audio: Blob; lang: HeardLang; phrase: string; ui: Lang }, signal?: AbortSignal): Promise<PhraseHeard>;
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
    /** For "budget": the limit of the whole street today, of this address today, or of all days together. */
    readonly full?: "street" | "you" | "ever",
    /** One line in the player's language that says what to do now. Better than our own text. */
    readonly advice?: string,
  ) {
    super(failure);
  }
}
