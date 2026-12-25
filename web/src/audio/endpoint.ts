/** Decides when the player started to talk, and when they are done. Fed with one level (RMS, 0..1) per block. */

export interface EndpointOptions {
  /** Quiet for this long after speech ends the line. Learners stop between words, so it is generous. */
  silenceMs: number;
  /** No speech at all for this long ends the wait. */
  patienceMs: number;
  /** The hard stop. */
  maxMs: number;
}

export type EndpointState = "waiting" | "talking" | "done" | "nothing";

export const LINE: EndpointOptions = { silenceMs: 1300, patienceMs: 6000, maxMs: 10_000 };
/** One word, not a line: a shorter wait at its end. */
export const WORD: EndpointOptions = { silenceMs: 800, patienceMs: 5000, maxMs: 5000 };

const MIN_LEVEL = 0.012; // a whisper close to the phone
const OPEN_MS = 90; // a click or a knock is shorter than this

export function createEndpoint(o: EndpointOptions = LINE) {
  let floor = 0.006;
  let clock = 0;
  let loud = 0;
  let quiet = 0;
  let state: EndpointState = "waiting";

  return {
    get state() {
      return state;
    },
    get spoke() {
      return state === "talking" || state === "done";
    },
    push(rms: number, ms: number): EndpointState {
      if (state === "done" || state === "nothing") return state;
      clock += ms;
      // Follow the noise of the room fast when it drops and slowly when it rises. A traffic jam is not speech.
      floor += (rms - floor) * (rms < floor ? 0.25 : state === "waiting" ? 0.02 : 0.002);
      const gate = Math.max(MIN_LEVEL, floor * 2.6);
      const speech = rms > (state === "talking" ? gate * 0.7 : gate);

      if (speech) {
        loud += ms;
        quiet = 0;
      } else {
        quiet += ms;
        if (quiet > 60) loud = 0;
      }

      if (state === "waiting") {
        if (loud >= OPEN_MS) state = "talking";
        else if (clock >= o.patienceMs) state = "nothing";
      } else if (quiet >= o.silenceMs) {
        state = "done";
      }
      if (clock >= o.maxMs && state !== "nothing") state = state === "waiting" ? "nothing" : "done";
      return state;
    },
  };
}
