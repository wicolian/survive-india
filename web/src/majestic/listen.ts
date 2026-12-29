import type { EndpointOptions } from "../audio/endpoint";
import type { Clip, Recorder } from "../audio/recorder";
import type { EarReport } from "../contract";

/** Each listen costs money. One street gets so many, and one line of it so many. After that the player gets help, or taps. */
export const PER_LESSON = 14, PER_LINE = 3;
/** The ear answers in one or two seconds. After this the line counts as lost. */
const EAR_MS = 15_000;
/** Nobody says three words in less. It was a knock, a horn or a cough. */
const SHORTEST_LINE_MS = 300;

/** What one line of the player has used up. It stays when the player leaves for a moment and comes back. */
export interface Used {
  sent: number;
  /** The player stops between the words. Then a pause is not the end, and it is not worth a listen. */
  halting?: boolean;
}
export interface Line {
  lang: string;
  text: string;
  endpoint: EndpointOptions;
}
export interface Hooks {
  onOpen(): void;
  onLevel(level: number): void;
  onChecking(): void;
  /** This answer is enough: the microphone does not have to wait for the end of the line. */
  enough(report: EarReport): boolean;
  /** The line began before the microphone, and mostly only a breath of it is lost. With this the ear hears it too, and an answer
   *  that is enough counts. A bad answer proves nothing about the player, so it is only "early". */
  tryEarly?: true;
}
/** "silent": nothing to check. "early": the player talked before the microphone was open. */
export type Heard = EarReport | "silent" | "early";

type Ask = (line: Line, wav: Blob, signal: AbortSignal) => Promise<EarReport>;

/** The microphone and the ear of one street. There is one attempt at a time, and `stop` ends all of it: the recording, what is on
 *  its way to the ear, and the second try. `closed`: this error says that there is no more budget. */
export function createListener(mic: Pick<Recorder, "record" | "finish" | "cancel">, ask: Ask, closed: (e: unknown) => boolean) {
  let left = PER_LESSON;
  let live: AbortController | null = null;

  const may = (used: Used, need = 1) => left >= need && used.sent + need <= PER_LINE;
  const stop = () => {
    live?.abort(new DOMException("stopped", "AbortError"));
    live = null;
    mic.cancel();
  };

  async function listen(line: Line, used: Used, on: Hooks): Promise<Heard> {
    stop();
    if (!may(used)) throw new Error("no listens left");
    const attempt = new AbortController(), gone = attempt.signal;
    live = attempt;
    /** The budget is empty. It ends the recording at once, and it is the answer. */
    let empty: { why: unknown } | null = null;
    const check = () => {
      if (empty) throw empty.why;
      gone.throwIfAborted();
    };

    const send = async (wav: Blob, off = new AbortController()): Promise<EarReport> => {
      check();
      if (off.signal.aborted || !may(used)) throw new Error("not sent");
      left--;
      used.sent++;
      const end = () => off.abort(gone.reason);
      gone.addEventListener("abort", end);
      const clock = setTimeout(() => off.abort(new DOMException("late", "TimeoutError")), EAR_MS);
      // The answer of a net that does not listen to the signal is not waited for.
      const ended = new Promise<never>((_, no) => off.signal.addEventListener("abort", () => no(off.signal.reason)));
      try {
        return await Promise.race([ask(line, wav, off.signal), ended]);
      } catch (why) {
        if (closed(why) && !gone.aborted) {
          empty = { why };
          mic.cancel();
        }
        throw why;
      } finally {
        clearTimeout(clock);
        gone.removeEventListener("abort", end);
      }
    };

    const many = line.text.split(" ").length >= 3;
    const noise = (clip: Clip) => many && clip.voiced !== undefined && clip.voiced < SHORTEST_LINE_MS;
    /** What the player said up to a short pause goes to the ear at once. Mostly that was all of it. */
    let early: { report: Promise<EarReport>; off: AbortController } | null = null;
    let clip: Clip;
    try {
      clip = await mic.record({
        endpoint: line.endpoint,
        onLevel: (level) => gone.aborted || on.onLevel(level),
        onOpen: () => gone.aborted || on.onOpen(),
        onPause(said) {
          // The whole line must still have its own listen after this one.
          if (gone.aborted || used.halting || !may(used, 2)) return;
          const off = new AbortController();
          const mine = { off, report: said.then((c) => (c.spoke && !c.early && !c.headstrong && !noise(c) ? send(c.wav, off) : Promise.reject(new Error("not sent")))) };
          early = mine;
          mine.report.then((r) => { if (early === mine && !gone.aborted && on.enough(r)) mic.finish(); }, () => {});
        },
        onMore() {
          if (!early) return;
          used.halting = true;
          early.off.abort(new DOMException("more", "AbortError"));
          early = null;
        },
      });
    } catch (e) {
      check();
      throw e;
    }
    check();
    if (!clip.spoke || noise(clip)) return "silent";
    if (clip.early) {
      // The next try must still have its own listen after this one.
      if (!on.tryEarly || !may(used, 2)) return "early";
      on.onChecking();
      const report = await send(clip.wav).catch(() => null);
      check();
      return report && on.enough(report) ? report : "early";
    }
    on.onChecking();
    const first = early as { report: Promise<EarReport> } | null;
    const again = (e?: unknown) => {
      check();
      // A line that got lost has a second try, when there is one left.
      if (first && !may(used)) throw e;
      return send(clip.wav);
    };
    const report = await (first ? first.report.catch(again) : again());
    check();
    return report;
  }

  return {
    listen,
    stop,
    may: (used: Used) => may(used),
    get left() {
      return left;
    },
    /** A new street. */
    fresh() {
      left = PER_LESSON;
    },
  };
}
