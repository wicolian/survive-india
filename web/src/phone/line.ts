import { askMic } from "../audio/recorder";
import { audioRole } from "../audio/session";
import type { Speaker } from "../audio/speaker";
import { NetError } from "../net/transport";
import type { Call } from "./recorded";
import type { Tongue } from "./tongues";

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
  /** Once, however it ended. */
  over(): void;
}
/** Ends the call. More than once is fine. */
export type HangUp = () => void;

/** Our server signs the address and pays, so the page never has a key. Of the path it reads only which Manju. */
const ASK = { org_id: "survive-india", workspace_id: "phone" };
const PATIENCE_S = 12;

/** A live call. The voice goes from the browser straight to Sarvam Voice Agents. */
export async function dial(tongue: Tongue, hears: Hears): Promise<HangUp> {
  // The SDK opens the line first and asks for the microphone second. A "no" would then cost a call.
  audioRole("play-and-record");
  try {
    await askMic();
  } catch (e) {
    audioRole("playback");
    throw e;
  }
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
    audioInterface: new BrowserAudioInterface(16_000),
    transcriptCallback: async ({ role, content }) => hears.said({ who: String(role) === "user" ? "you" : "manju", text: content }),
    stateCallback: async (state) => {
      if (state === AgentState.SPEAKING) {
        // Sarvam sends the greeting as sound only.
        if (!greeted) hears.said({ who: "manju", text: tongue.greeting });
        greeted = true;
        hears.turn("manju");
      } else if (state === AgentState.LISTENING && greeted) hears.turn("you");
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

/** A recorded call, with the lines at their real times. It costs nothing. */
export function replay({ sound, lines, starts }: Call, hears: Hears, speaker: Speaker): HangUp {
  let started = 0;
  let next = 0;
  let who: Said["who"] = "manju";
  hears.turn(who);
  void speaker
    .play(sound, {
      onLevel: (level) => {
        started ||= performance.now();
        const ms = performance.now() - started;
        for (let line = lines[next]; line && line[0] <= ms; line = lines[++next]) hears.said({ who: line[1], text: line[2] });
        const last = lines[next - 1];
        const now = starts.some((s) => s <= ms && s > (last?.[0] ?? 0)) ? "you" : "manju";
        if (now !== who) hears.turn((who = now));
        hears.level(who, level);
      },
    })
    .then(hears.over);
  return () => speaker.stop();
}
