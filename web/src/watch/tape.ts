import type { DrillOut, EarReport, Lang, TurnOut } from "../contract";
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
export interface Deck {
  net: Transport;
  recorder: Recorder;
  /** The line that comes next. */
  next(): Step | undefined;
  correction(): Promise<{ turn: TurnOut; clip: Clip } | null>;
  /** From here the learner says these steps. The start and the correction bring the steps of the tape back. */
  take(steps: Step[]): void;
  /** An explicit check never changes what happens on the tape. */
  check(): Promise<EarReport>;
  live(): number | null;
}

/** The tape provides every answer during playback. */
export function createDeck(tape: Tape, real: Transport, speaker: Speaker, answerMs = 650, delay = wait): Deck {
  let at = 0;
  let run = 0;
  const slip = tape.steps.findIndex((s) => s.kind === "turn" && s.out.ear?.words.some((w) => w.verdict === "slip"));
  let steps = tape.steps;
  let clips: Promise<Clip | null>[] = [];
  /** The clips of the tape. The check at the end needs one of them, whatever was taken. */
  let own = clips;
  let live: number | null = null;

  const load = (all: Step[]) => all.map((s) => clipFrom(s.clip).catch(() => null));
  const fetchAll = () => {
    steps = tape.steps;
    clips = own = load(steps);
    const lines = [tape.start.npc, ...tape.steps.flatMap((s) => (s.kind === "turn" ? s.out.npc : (s.out.turn?.npc ?? [])))];
    for (const l of lines) if (l.audio) void fetch(l.audio).catch(() => {});
  };

  async function check() {
    const line = tape.steps[slip];
    const audio = (await own[slip])?.wav;
    if (!audio || line?.kind !== "turn" || !line.out.ear) throw new Error("Missing clip");
    const began = performance.now();
    const report = await real.ear({ audio, text: line.out.ear.meant, lang: line.out.ear.lang, ui: tape.ui });
    live = report.sarvam?.cached ? null : (performance.now() - began) / 1000;
    return report;
  }

  const none = () => Promise.reject(new Error("not on the tape"));
  return {
    next: () => steps[at],
    async correction() {
      const step = tape.steps[slip];
      const clip = await own[slip];
      if (!clip || step?.kind !== "turn") return null;
      run++;
      at = slip + 1;
      steps = tape.steps;
      clips = own;
      return { turn: step.out, clip };
    },
    take(next) {
      run++;
      at = 0;
      steps = next;
      clips = load(next);
    },
    check,
    live: () => live,
    recorder: {
      async record(o = {}): Promise<Clip> {
        const step = steps[at];
        const id = run;
        const wav = (await clips[at])?.wav ?? new Blob();
        if (id !== run) throw new DOMException("cancelled", "AbortError");
        const began = performance.now();
        o.onOpen?.();
        const how = await speaker.play(wav, { onLevel: (l) => o.onLevel?.(l, performance.now() - began) });
        if (how === "stopped") throw new DOMException("cancelled", "AbortError");
        if (how !== "played") await delay((step?.seconds ?? 1) * 1000);
        return { wav, seconds: step?.seconds ?? 1, spoke: true };
      },
      finish: () => {},
      cancel: () => {},
    },
    net: {
      voice: none,
      street: none,
      ear: none,
      plan: none,
      own: none,
      choose: none,
      phrases: none,
      phrase: none,
      open: async () => ({ open: true }),
      scenes: async () => [tape.start.scene],
      async start() {
        run++;
        at = 0;
        live = null;
        fetchAll();
        await delay(answerMs);
        return tape.start;
      },
      async turn() {
        const step = steps[at];
        if (step?.kind !== "turn") return none();
        const id = run;
        await delay(answerMs);
        if (id !== run) return none();
        at++;
        return step.out;
      },
      async drill() {
        const step = steps[at];
        if (step?.kind !== "drill") return none();
        const id = run;
        await delay(answerMs);
        if (id !== run) return none();
        at++;
        return step.out;
      },
      carryOn: none,
      means: async () => ({}),
      receipt: none,
      say: none,
      call: none,
      review: none,
    },
  };
}
