import type { DrillOut, EarReport, EarWord, Lang, TurnOut } from "../contract";
import type { Clip, Recorder } from "../audio/recorder";
import type { Speaker } from "../audio/speaker";
import { clipFrom } from "../ear/samples";
import type { Transport } from "../net/transport";

/** One thing the learner says, and what the real server answered. */
export type Step = { clip: string; seconds: number } & (
  | { kind: "turn"; line: string; out: TurnOut }
  | { kind: "drill"; out: DrillOut }
);

/** A ride that was played once against the real server. Made by scripts/watch.py. */
export interface Tape {
  made: string;
  ui: Lang;
  start: TurnOut;
  steps: Step[];
}

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const verdicts = (r: EarReport) => r.words.map((w) => w.verdict + (w.proof ?? "")).join();

export interface Deck {
  net: Transport;
  recorder: Recorder;
  /** The line that comes next. */
  next(): Step | undefined;
  /** Seconds the ear took when it checked the slip again, now. Null: the recorded answer was used. */
  live(): number | null;
}

/** Plays a tape in the place of a microphone and a server. The ear hears the line with the slip again, live, and its answer
 *  is used when it comes in time and agrees with the tape. `answerMs`: about what the server takes for one line. Nothing here can fail: without a network the tape is enough. */
export function createDeck(tape: Tape, real: Transport, speaker: Speaker, answerMs = 650): Deck {
  let at = 0;
  const slip = tape.steps.findIndex((s) => s.kind === "turn" && s.out.ear?.words.some((w) => w.verdict === "slip"));
  let clips: Promise<Clip | null>[] = [];
  let now: { report: EarReport; seconds: number | null } | null = null;
  let live: number | null = null;

  const fetchAll = () => {
    clips = tape.steps.map((s) => clipFrom(s.clip).catch(() => null));
    const lines = [tape.start.npc, ...tape.steps.flatMap((s) => (s.kind === "turn" ? s.out.npc : (s.out.turn?.npc ?? [])))];
    for (const l of lines) if (l.audio) void fetch(l.audio).catch(() => {});
  };

  async function hearAgain() {
    const line = tape.steps[slip];
    const audio = (await clips[slip])?.wav;
    if (!audio || line?.kind !== "turn" || !line.out.ear) return;
    const began = performance.now();
    try {
      const report = await real.ear({ audio, text: line.out.ear.meant, lang: line.out.ear.lang, ui: tape.ui, fixed: "yes" });
      if (verdicts(report) !== verdicts(line.out.ear)) return;
      const words = report.words.map((w, i) => ({ ...line.out.ear!.words[i], ...w }) as EarWord);
      // A kept answer was not made now, so the page does not say it was.
      const seconds = report.sarvam?.cached ? null : (performance.now() - began) / 1000;
      now = { report: { ...report, words }, seconds };
    } catch {
      // No network, or a busy ear. The tape has the answer.
    }
  }

  const none = () => Promise.reject(new Error("not on the tape"));
  return {
    next: () => tape.steps[at],
    live: () => live,
    recorder: {
      async record(o = {}): Promise<Clip> {
        const step = tape.steps[at];
        const wav = (await clips[at])?.wav ?? new Blob();
        const began = performance.now();
        o.onOpen?.();
        const how = await speaker.play(wav, { onLevel: (l) => o.onLevel?.(l, performance.now() - began) });
        if (how === "stopped") throw new DOMException("cancelled", "AbortError");
        if (how !== "played") await wait((step?.seconds ?? 1) * 1000);
        return { wav, seconds: step?.seconds ?? 1, spoke: true };
      },
      finish: () => {},
      cancel: () => {},
    },
    net: {
      ...real,
      open: async () => ({ open: true }),
      scenes: async () => [tape.start.scene],
      async start() {
        at = 0;
        now = live = null;
        fetchAll();
        void hearAgain();
        await wait(answerMs);
        return tape.start;
      },
      async turn() {
        const step = tape.steps[at];
        if (step?.kind !== "turn") return none();
        await wait(answerMs);
        const out = at === slip && now ? { ...step.out, ear: now.report } : step.out;
        if (at === slip && now) live = now.seconds;
        at++;
        return out;
      },
      async drill() {
        const step = tape.steps[at];
        if (step?.kind !== "drill") return none();
        await wait(answerMs);
        at++;
        return step.out;
      },
      carryOn: none,
      receipt: none,
      say: none,
      call: none,
      review: none,
    },
  };
}
