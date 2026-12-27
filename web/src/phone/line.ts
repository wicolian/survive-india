import { askMic } from "../audio/recorder";
import { audioRole } from "../audio/session";
import type { Speaker } from "../audio/speaker";
import { NetError } from "../net/transport";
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

/** A live call. The voice goes from the browser straight to Sarvam Voice Agents. */
export async function dial(tongue: Tongue, hears: Hears, input: (pcm: Uint8Array) => void): Promise<HangUp> {
  if (import.meta.env.VITE_TRANSPORT === "mock") {
    const { mockCall } = await import("./mock");
    return mockCall(tongue, hears, input);
  }
  // The SDK opens the line first and asks for the microphone second. A "no" would then cost a call.
  await askMic();
  const { ConversationAgent, BrowserAudioInterface, InteractionType, AgentState } = await import("@sarvam/voice-agents-sdk/browser");
  const loud = { manju: 0.2, you: 0.12 };
  let greeted = false;
  let ended = false;
  const over = () => {
    if (ended) return;
    ended = true;
    audioRole("playback");
    hears.over();
  };
  // Tap the SDK's own 16 kHz mono PCM. Never open another microphone for the check.
  class CallAudio extends BrowserAudioInterface {
    override start(send: (pcm: Uint8Array, frames: number) => Promise<void>) {
      return super.start((pcm, frames) => {
        if (!ended) input(pcm);
        return send(pcm, frames);
      });
    }

    // The SDK estimates LISTENING from network messages. The greeting can have
    // no completion message at all. Its browser player (0.0.42) exposes no
    // drain event, but removes each scheduled source on its own ended event.
    private playing = false;
    readonly followPlayback = () => {
      if (ended || !greeted) return;
      const sources: Set<AudioBufferSourceNode> | undefined = this["activeSources"];
      const next = sources?.values().next().value;
      if (next) {
        // A reply can start even if the agent never left SPEAKING.
        if (!this.playing) hears.turn("manju");
        this.playing = true;
        next.addEventListener("ended", this.followPlayback, { once: true });
      } else {
        this.playing = false;
        hears.turn("you");
      }
    };

    override async output(pcm: Uint8Array, rate?: number) {
      await super.output(pcm, rate);
      if (!this.playing && this["activeSources"]?.size) this.followPlayback();
    }
  }
  const audio = new CallAudio(16_000);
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
      output_sample_rate: 16_000,
    } as ConstructorParameters<typeof ConversationAgent>[0]["config"],
    audioInterface: audio,
    transcriptCallback: async ({ role, content }) => hears.said({ who: String(role) === "user" ? "you" : "manju", text: content }),
    stateCallback: async (state) => {
      if (state === AgentState.SPEAKING) {
        // Sarvam sends the greeting as sound only.
        if (!greeted) hears.said({ who: "manju", text: tongue.greeting });
        greeted = true;
        hears.turn("manju");
      } else if (state === AgentState.LISTENING) audio.followPlayback();
    },
    audioLevelCallback: ({ direction, rms }) => {
      const who = direction === "input" ? "you" : "manju";
      hears.level(who, Math.min(1, rms / loud[who]));
    },
    endCallback: async () => over(),
  });
  const stop = () => void agent.stop().catch(() => {}).finally(over);
  try {
    await agent.start();
    if (!(await agent.waitForConnect(PATIENCE_S))) throw new NetError("late");
  } catch (e) {
    ended = true;
    audioRole("playback");
    void agent.stop().catch(() => {});
    const status = (e as { statusCode?: number }).statusCode;
    throw e instanceof NetError ? e : new NetError(status === 429 ? "budget" : navigator.onLine ? "server" : "offline");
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

/** A recorded call, with the lines at their real times. It costs nothing. It stops where Manju needs the way, and `way` goes on from there. */
export function replay(call: Call, hears: Hears, speaker: Speaker, way?: Way): HangUp {
  const { from, to } = part(call, way);
  const lines = call.lines.filter(([ms]) => ms >= from && ms < (to ?? Infinity));
  let started = 0;
  let next = 0;
  let open = true;
  let who: Said["who"] = way ? "you" : "manju";
  const over = () => {
    if (!open) return;
    open = false;
    hears.over();
  };
  const until = (ms: number) => {
    for (let line = lines[next]; line && line[0] <= ms; line = lines[++next]) hears.said({ who: line[1], text: line[2] });
  };
  hears.turn(who);
  void speaker
    .play(call.sound, {
      from: from / 1000,
      ...(to ? { to: to / 1000 } : {}),
      onLevel: (level) => {
        if (!open) return;
        started ||= performance.now();
        const ms = from + performance.now() - started;
        until(ms);
        const last = lines[next - 1]?.[0] ?? from;
        const now = call.starts.some((s) => s <= ms && s > last) ? "you" : "manju";
        if (now !== who) hears.turn((who = now));
        hears.level(who, level);
      },
    })
    .then((how) => {
      if (!open || how !== "played" || !to) return over();
      // A page in the background gets no frames, so a line can still wait here.
      until(to);
      hears.asks();
    });
  return () => {
    over();
    speaker.stop();
  };
}
