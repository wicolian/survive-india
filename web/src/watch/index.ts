import { chime } from "../audio/chime";
import type { Clip } from "../audio/recorder";
import { createSpeaker, type PlayOptions, type Speaker } from "../audio/speaker";
import { openGame } from "../game/live";
import type { Game, State } from "../game/store";
import type { Transport } from "../net/transport";
import { tellPage, whenHeld } from "../one-player";
import { street } from "../stage/street";
import type { Watch } from "./context";
import { play } from "./hands";
import { LINES } from "./lines";
import { goesOn, otherSounds, rightClip, roadOf, type Road } from "./roads";
import { createDeck, type Step, type Tape } from "./tape";
import ride from "./ride.json";

// Cut from the first quote to the final counteroffer. Keep both sides of that exchange.
const full = ride as unknown as Tape;
const [hello, village, fix, bid, counter, deal] = full.steps;
function shortRide(): Tape {
  if (!hello || !village || fix?.kind !== "drill" || !fix.out.turn || counter?.kind !== "turn" || !deal)
    return full;
  const turn = { ...fix.out.turn, say: counter.out.say };
  return { ...full, steps: [hello, village, { ...fix, out: { ...fix.out, turn } }, deal] };
}

/** The price that waited for the word, and the learner who offers less for it. A viewer who picks the right line hears both. */
const quote = fix?.kind === "drill" ? fix.out.turn : undefined;
const bargain = bid?.kind === "turn" && counter?.kind === "turn" && deal ? [{ ...bid, out: { ...bid.out, say: counter.out.say } }, deal] : [];

/** The screens follow the recorded learner. The viewer has a separate speaker to study a line while paused. */
export function openWatch(real: Transport, audio = new Audio(), voice = createSpeaker(undefined, audio)): { game: Game; watch: Watch } {
  const tape = shortRide();
  const at = tape.steps.findIndex((s) => s.kind === "turn" && s.out.misheard);
  const slip = tape.steps[at] as Step & { kind: "turn" };
  const before = tape.steps[at - 1];
  const line = before?.kind === "turn" ? before.out.say.find((l) => l.id === slip.line) : undefined;
  const studied = new Audio();
  const study = createSpeaker(undefined, studied);
  let last: { src: string | Blob; options?: PlayOptions } | undefined;
  let resume: (() => void) | undefined;
  let gate: Promise<void> | undefined;
  let active = false;
  /** The viewer stopped the sound. A gate without this lets the line that plays come to its end. */
  let stopped = false;
  const wait = async (ms: number) => {
    await new Promise((r) => setTimeout(r, ms));
    while (gate) await gate;
  };
  function pause(value: boolean) {
    if (!value && gate && moved) takeRoad();
    if (value && !stopped) {
      stopped = true;
      gate ??= new Promise((r) => (resume = r));
      audio.pause();
      street.sound(false);
    } else if (!value && gate) {
      study.stop();
      if (stopped) tellPage();
      stopped = false;
      gate = undefined;
      resume?.();
      if (active && audio.paused && !audio.ended) void audio.play().catch(() => {});
      street.sound(game.get().screen === "street" && game.get().mic === "off");
    }
  }
  audio.addEventListener("playing", () => { if (stopped) audio.pause(); });
  for (const sound of [audio, studied]) sound.addEventListener("playing", tellPage);
  whenHeld(() => {
    study.stop();
    pause(true);
  });
  const speaker: Speaker = {
    ...voice,
    async play(src, options = {}) {
      last = { src, options };
      active = true;
      audio.muted = false;
      const result = await voice.play(src, options);
      active = false;
      if (gate) await gate;
      return result;
    },
  };
  const deck = createDeck(tape, real, speaker, 320, wait);
  const game = openGame(deck.net, tape.ui, { recorder: deck.recorder, speaker, wait, save: () => {}, load: () => null });
  game.forgetVoice();

  // The viewer can say the line of the slip too. The ride waits, and then it goes on with what the driver heard.
  let tries = 0;
  let passed = 0;
  /** What the viewer said on the street, in order, and what they said at the bill. */
  let picks: boolean[] = [];
  let late: boolean[] = [];
  /** A pick since the ride stopped. */
  let moved = false;
  let taken: Road | null = null;
  let said: Clip | null = null;
  /** What stands on the road, when it is the viewer's doing and not the tape's: the lizard that they sent away, or called back. */
  let road: string | null | undefined;
  const inner = { get: game.get, watch: game.watch };
  const seen = new Set<() => void>();
  let from: State | undefined;
  let shown: State | undefined;
  game.get = () => {
    const s = inner.get();
    if (road === undefined || s.prop === road) return s;
    if (s !== from || shown?.prop !== road) shown = { ...(from = s), prop: road };
    return shown!;
  };
  game.watch = (f) => {
    const off = inner.watch(f);
    seen.add(f);
    return () => {
      seen.delete(f);
      return off();
    };
  };
  const ready = () => {
    for (const { clip } of LINES) void fetch(clip).catch(() => {});
    if (game.get().screen !== "street") return;
    void rightClip().then((clip) => (said = clip));
    for (const sound of otherSounds) void fetch(sound).catch(() => {});
  };
  const put = (kind: string | null) => {
    road = kind;
    street.prop(kind);
    for (const f of seen) f();
  };
  const slipAgain = () => {
    tries = passed = 0;
    road = undefined;
    picks = [];
    late = [];
    moved = false;
    taken = null;
  };
  /** The pick is made: the ride goes on with the answers that the server gave to such a word. */
  function takeRoad() {
    moved = false;
    const state = inner.get();
    const next = roadOf(picks);
    if (!next || !quote || !state.ear || state.screen !== "street") return;
    const to = goesOn(next, { state, quote, bargain, said });
    taken = next;
    active = false;
    if (next === "right" && quote.npc.audio) last = { src: quote.npc.audio };
    road = undefined;
    deck.take(to.steps);
    street.npc(next === "left" ? "confused" : "idle");
    game.goOn(to.next);
  }

  play(game, deck.next, wait);
  game.watch(() => {
    if (gate) street.sound(false);
    if (game.get().screen === "start") {
      study.stop();
      moved = false;
      pause(false);
    }
  });

  return {
    game,
    watch: {
      check: deck.check,
      live: deck.live,
      play() {
        speaker.unlock();
        slipAgain();
        pause(false);
        tellPage();
        game.board();
      },
      pause,
      again() {
        const { mode, ear } = game.get();
        if (mode === "review" && ear) void study.play(ear.clip.wav);
        else if (last) void study.play(last.src, { from: last.options?.from, to: last.options?.to });
      },
      caption({ audio }) {
        if (audio) void study.play(audio);
      },
      compare(right) {
        const ear = game.get().ear;
        const word = ear?.report.words[ear.open];
        if (!ear || !word) return;
        if (right && word.audio) void study.play(word.audio);
        else void study.play(ear.clip.wav, { from: Math.max(0, word.start - 0.04), to: word.end + 0.04 });
      },
      async correction() {
        const marker = await deck.correction();
        if (!marker || game.get().screen !== "street") return;
        slipAgain();
        game.replay(marker.turn, marker.clip);
        pause(false);
      },
      hold() {
        gate ??= new Promise((r) => (resume = r));
        stopped = moved = false;
        // He finishes what he was saying.
        if (active && audio.paused && !audio.ended) void audio.play().catch(() => {});
        street.sound(false);
        ready();
      },
      meet() {
        voice.stop();
        ready();
        put(slip.out.misheard?.prop ?? null);
        street.npc("confused");
      },
      leave() {
        study.stop();
        put(null);
        street.npc("happy");
      },
      slip: { line, answer: slip.out.npc },
      hear(line) {
        audio.muted = true;
        return study.play(line.clip);
      },
      async say(line) {
        audio.muted = true;
        tries++;
        const riding = game.get().screen === "street";
        (riding ? picks : late).push(line.right);
        moved = riding;
        if (line.right) {
          study.stop();
          passed ||= tries;
          put(null);
          street.npc("happy");
          chime("good");
          // The right word at once is the word that he waited for. After the lizard he wants to hear the line again.
          if (passed !== 1 || !quote?.npc.audio) return;
          street.fare(quote.money.asked);
          const how = await study.play(quote.npc.audio, { onLevel: street.mouth });
          if (how !== "stopped") street.npc("happy");
        } else if (slip.out.npc.audio) {
          street.npc("talking");
          const how = await study.play(slip.out.npc.audio, { onLevel: street.mouth });
          if (how !== "stopped") street.npc("idle");
        }
      },
      passed: () => passed,
      quote,
      road: () => taken,
      late: () => late[0] ?? null,
    },
  };
}
