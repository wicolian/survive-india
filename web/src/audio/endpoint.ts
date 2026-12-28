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
/** Quiet for this long can be the end of a line, and mostly it is. The line can go to the server now, while the microphone still
 *  waits for more words: see `onPause` of the recorder. */
export const PAUSE_MS = 450;
/** One word, not a line: a shorter wait at its end. */
export const WORD: EndpointOptions = { silenceMs: 800, patienceMs: 5000, maxMs: 5000 };

const MIN_LEVEL = 0.012; // a whisper close to the phone
/** A tablet on a table, without the gain of a phone call, gives a normal voice below MIN_LEVEL. In a room that is quieter still,
 *  a level this many times above the room is a voice too. It never makes the gate higher than MIN_LEVEL. */
const FAR_LEVEL = 0.003;
const ABOVE_ROOM = 5;
const ROOM_MS = 200;
/** This much of a far voice, looked for once more at the end of the wait: somebody who talked at once left no quiet moment before it. */
const FAR_MS = 250;
const OPEN_MS = 90; // a click or a knock is shorter than this
/** A voice in the first moment of the microphone began before it. */
const HEAD_MS = 200;
const TAIL_MS = 400;

export function createEndpoint(o: EndpointOptions = LINE) {
  let floor = 0.006;
  let clock = 0;
  let loud = 0;
  let quiet = 0;
  let state: EndpointState = "waiting";
  let head = 0;
  let headMs = 0;
  /** The level of the quiet part at the end. */
  let tail = 0;
  /** The level of the room while nobody talks. It falls in a moment and rises slowly, so a fan is the room and not a voice. */
  let room = 0.006;
  /** So long the voice was there, without the pauses. */
  let voiced = 0;
  const heard: [rms: number, ms: number][] = [];
  const farGate = () => Math.min(MIN_LEVEL, Math.max(FAR_LEVEL, room * ABOVE_ROOM));

  return {
    get state() {
      return state;
    },
    get spoke() {
      return state === "talking" || state === "done";
    },
    /** The player said something, and has been quiet for this long. */
    get resting() {
      return state === "talking" ? quiet : 0;
    },
    /** The player talked before the microphone was open, so the first word is cut. A loud street is not that: it is
     *  loud at the end too. */
    get early() {
      return state === "done" && quiet >= o.silenceMs && headMs >= HEAD_MS && head > Math.max(MIN_LEVEL, tail * 3);
    },
    /** It was loud from the first moment. Only the end shows if that is a line that began too early, or a loud street. */
    get headstrong() {
      return headMs >= HEAD_MS && head > MIN_LEVEL;
    },
    get voiced() {
      return voiced;
    },
    push(rms: number, ms: number): EndpointState {
      if (state === "done" || state === "nothing") return state;
      clock += ms;
      // A microphone that wakes up gives empty blocks first.
      if (headMs < HEAD_MS && (headMs > 0 || rms > 0)) {
        head += (rms * ms) / HEAD_MS;
        headMs += ms;
      }
      tail += (rms - tail) * Math.min(1, ms / TAIL_MS);
      // Follow the noise of the room fast when it drops and slowly when it rises. A traffic jam is not speech.
      floor += (rms - floor) * (rms < floor ? 0.25 : state === "waiting" ? 0.02 : 0.002);
      if (state === "waiting" && rms > 0) {
        room += (rms - room) * Math.min(1, ms / (rms < room ? ROOM_MS : ROOM_MS * 30));
        heard.push([rms, ms]);
      }
      const gate = Math.max(farGate(), floor * 2.6);
      const speech = rms > (state === "talking" ? gate * 0.7 : gate);

      if (speech) {
        loud += ms;
        voiced += ms;
        quiet = 0;
      } else {
        quiet += ms;
        if (quiet > 60) loud = 0;
      }

      if (state === "waiting") {
        if (loud >= OPEN_MS) state = "talking";
        else if (clock >= o.patienceMs) {
          const gate = farGate();
          const far = heard.reduce((sum, [level, long]) => (level > gate ? sum + long : sum), 0);
          voiced = Math.max(voiced, far);
          state = far >= FAR_MS ? "done" : "nothing";
        }
      } else if (quiet >= o.silenceMs) {
        state = "done";
      }
      if (clock >= o.maxMs && state !== "nothing") state = state === "waiting" ? "nothing" : "done";
      return state;
    },
  };
}
