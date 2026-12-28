import { askMic } from "../audio/recorder";
import { audioRole } from "../audio/session";
import type { Speaker } from "../audio/speaker";
import { NetError } from "../net/transport";
import { cleanRate } from "./clean";
import type { Call } from "./recorded";
import type { Tongue, Way } from "./tongues";

export interface Said {
  who: "manju" | "you";
  text: string;
}
/** What a call tells the page. A live call and the recorded one say the same things. */
export interface Hears {
  said(line: Said): void;
  /** Who can be heard now. */
  turn(who: Said["who"]): void;
  /** Live only: whose words Sarvam is taking down. People answer while his voice still plays, so this is not `turn`. */
  hearing?(who: Said["who"]): void;
  /** Hold both the local clip and the outgoing microphone during a spoken hint. */
  muted?(): boolean;
  /** 0..1, many times a second: do not put it in React state. */
  level(who: Said["who"], level: number): void;
  /** Only in a recorded call: it waits, and the page says which way. */
  asks(): void;
  /** Once, however it ended. */
  over(): void;
}
/** Ends the call. More than once is fine. */
export type HangUp = () => void;

/** Our server signs the address and pays, so the page never has a key. Of the path it reads only which Manju. */
const ASK = { org_id: "survive-india", workspace_id: "phone" };
const PATIENCE_S = 12;
/** The gap between two sentences of his. Shorter than this is not the player's turn. */
const PAUSE_MS = 600;
const SOUND_LATE_MS = 3000;
/** One percent of full sound, in 16-bit little-endian PCM. */
const voiced = (pcm: Uint8Array) => {
  const view = new DataView(pcm.buffer, pcm.byteOffset, pcm.byteLength);
  for (let i = 0; i + 1 < pcm.length; i += 2) if (Math.abs(view.getInt16(i, true)) > 327) return true;
  return false;
};

/** A live call. The voice goes from the browser straight to Sarvam Voice Agents. */
export async function dial(tongue: Tongue, hears: Hears, input: (pcm: Uint8Array) => void, signal: AbortSignal): Promise<HangUp> {
  if (import.meta.env.VITE_TRANSPORT === "mock") {
    const { mockCall } = await import("./mock");
    return mockCall(tongue, hears, input);
  }
  // The SDK opens the line first and asks for the microphone second. A "no" would then cost a call.
  await askMic();
  signal.throwIfAborted();
  const { ConversationAgent, BrowserAudioInterface, InteractionType, AgentState } = await import("@sarvam/voice-agents-sdk/browser");
  signal.throwIfAborted();
  const loud = { manju: 0.2, you: 0.12 };
  let greeted = false;
  let ended = false;
  let until = 0;
  let due: ReturnType<typeof setTimeout> | undefined;
  const his = () => {
    clearTimeout(due);
    if (!ended) hears.turn("manju");
  };
  const yoursIn = (ms: number) => {
    clearTimeout(due);
    due = setTimeout(() => !ended && hears.turn("you"), ms);
  };
  /** His words are known, but their sound can come seconds later, or never. */
  const speaks = () => {
    if (performance.now() < until) return;
    his();
    yoursIn(SOUND_LATE_MS);
  };
  const over = () => {
    if (ended) return;
    ended = true;
    clearTimeout(due);
    audioRole("playback");
    hears.over();
  };
  // Tap the SDK's own 16 kHz mono PCM. Never open another microphone for the check.
  class CallAudio extends BrowserAudioInterface {
    private readonly rate = cleanRate();

    constructor(rate: number) {
      super(rate);
      this["resampleForOutput"] = (sound: Float32Array, from: number, to: number) => this.rate.change(sound, from, to);
    }

    override start(send: (pcm: Uint8Array, frames: number) => Promise<void>) {
      return super.start((pcm, frames) => {
        if (ended || signal.aborted) return Promise.resolve();
        if (hears.muted?.()) return send(new Uint8Array(pcm.byteLength), frames);
        input(pcm);
        return send(pcm, frames);
      });
    }

    // The SDK estimates LISTENING from network messages, seconds before or after the sound.
    // Sarvam also streams silence between his sentences, so only a chunk with a voice in it counts.
    override async output(pcm: Uint8Array, rate?: number) {
      await super.output(pcm, rate);
      if (!voiced(pcm)) return;
      // The SDK (0.0.42) plays chunks one after another and keeps the end of the last one.
      const left = (this["nextPlayTime"] - (this["playbackContext"]?.currentTime ?? 0)) * 1000;
      until = performance.now() + left;
      his();
      yoursIn(left + PAUSE_MS);
    }

    override interrupt() {
      super.interrupt();
      this.rate.clear();
      until = 0;
      yoursIn(PAUSE_MS);
    }
  }
  const agent = new ConversationAgent({
    apiKey: "",
    baseUrl: `${location.origin}/api/phone/`,
    customHeaders: { "x-phone": "1" },
    config: {
      ...ASK,
      app_id: tongue.agent,
      user_identifier: crypto.randomUUID(),
      user_identifier_type: "custom",
      interaction_type: InteractionType.CALL,
      input_sample_rate: 16_000,
      // The most a call can give (27 Dec): Sarvam answers 24,000 with an error 500.
      output_sample_rate: 22_050,
    } as ConstructorParameters<typeof ConversationAgent>[0]["config"],
    audioInterface: new CallAudio(16_000),
    transcriptCallback: async ({ role, content }) => {
      const who = String(role) === "user" ? "you" : "manju";
      hears.said({ who, text: content });
      if (who === "manju") speaks();
    },
    stateCallback: async (state) => {
      if (state === AgentState.SPEAKING) {
        // Sarvam sends the greeting as sound only.
        if (!greeted) hears.said({ who: "manju", text: tongue.greeting });
        greeted = true;
        hears.hearing?.("manju");
        speaks();
      } else if (state === AgentState.LISTENING && greeted) hears.hearing?.("you");
    },
    audioLevelCallback: ({ direction, rms }) => {
      const who = direction === "input" ? "you" : "manju";
      hears.level(who, Math.min(1, rms / loud[who]));
    },
    endCallback: async () => over(),
  });
  const stop = () => void agent.stop().catch(() => {}).finally(over);
  signal.addEventListener("abort", stop, { once: true });
  try {
    await agent.start();
    signal.throwIfAborted();
    if (!(await agent.waitForConnect(PATIENCE_S))) throw new NetError("late");
  } catch (e) {
    signal.removeEventListener("abort", stop);
    ended = true;
    clearTimeout(due);
    audioRole("playback");
    void agent.stop().catch(() => {});
    const status = (e as { statusCode?: number }).statusCode;
    throw e instanceof NetError ? e : new NetError(status === 429 ? "budget" : e instanceof TypeError || !navigator.onLine ? "offline" : "server");
  }
  return stop;
}

/** The passenger is silent for a second before each sentence, so the call can stop there. */
const BREATH_MS = 200;

/** One recorded call in three parts: up to the temple, to the right and the pump, to the left and the bakery. */
function part({ starts }: Call, way?: Way): { from: number; to?: number } {
  const [, right, left] = starts.map((ms) => ms - BREATH_MS) as [number, number, number];
  return way === "left" ? { from: left } : way === "right" ? { from: right, to: left } : { from: 0, to: right };
}

/** How long the last line stays when no sound says where the call ends. */
const LAST_LINE_MS = 4000;

/** A recorded call, with the lines at their real times. It costs nothing. It stops where Manju needs the way, and `way` goes on from there.
 *  A device that cannot play the sound still shows the call: the lines come at the same pace. */
export function replay(call: Call, hears: Hears, speaker: Speaker, way?: Way): HangUp {
  const { from, to } = part(call, way);
  const lines = call.lines.filter(([ms]) => ms >= from && ms < (to ?? Infinity));
  let started = 0;
  let next = 0;
  let open = true;
  let who: Said["who"] = way ? "you" : "manju";
  let clock: ReturnType<typeof setInterval> | undefined;
  const over = () => {
    if (!open) return;
    open = false;
    clearInterval(clock);
    hears.over();
  };
  const until = (ms: number) => {
    for (let line = lines[next]; line && line[0] <= ms; line = lines[++next]) hears.said({ who: line[1], text: line[2] });
  };
  /** The time in the call now. */
  const goOn = (level: number) => {
    started ||= performance.now();
    const ms = from + performance.now() - started;
    until(ms);
    const last = lines[next - 1]?.[0] ?? from;
    const now = call.starts.some((s) => s <= ms && s > last) ? "you" : "manju";
    if (now !== who) hears.turn((who = now));
    hears.level(who, level);
    return ms;
  };
  const end = () => {
    if (!open || !to) return over();
    // A page in the background gets no frames, so a line can still wait here.
    until(to);
    hears.asks();
  };
  hears.turn(who);
  void speaker
    .play(call.sound, {
      from: from / 1000,
      ...(to ? { to: to / 1000 } : {}),
      onLevel: (level) => void (open && goOn(level)),
    })
    .then((how) => {
      if (!open || how === "played") return end();
      if (how === "stopped") return over();
      const stop = to ?? lines.at(-1)![0] + LAST_LINE_MS;
      clock = setInterval(() => {
        if (goOn(0) < stop) return;
        clearInterval(clock);
        end();
      }, 50);
    });
  return () => {
    over();
    speaker.stop();
  };
}
