# The phone rings: a landlord in Jayanagar

You saw a "To let" board, and Uma picks up the phone. No face, no gestures: only Kannada. Ask for the rent, talk the deposit down, arrange a visit.

- `agent.json`: the agent as code. Voice, greeting, facts, the money, and a line for each move.
- `calls/first-call.json`: what a test caller says. `calls/first-call.transcript.json`: that call, made on 25 Dec 2026 with real Sarvam answers and voices. For the sound, set `REACH_SOUND=call.wav` on the command below.
- `prompt.md`: the same character for Sarvam Voice Agents.

## What works now

The call runs on our own Sarvam key: Saaras listens, Prism says what the caller wants, **Rust decides the deposit**, Sarvam 105B finds the words, Bulbul speaks. The code is `Reach::answer_call` in `crates/reach`.

```
cargo run -p reach --example phone --features native -- agents/landlord-kn first-call
```

In the kept call the deposit goes from one lakh to 80,000 to 60,000. The caller speaks Hindi once. Uma hears it, asks for Kannada, and does not come down for it. The caller is a Bulbul voice, not a person. No native speaker has checked the lines.

## Not used yet: Sarvam Voice Agents

Our key gets `401 Invalid API key format` there. The public API has no way to make an agent, so somebody must sign in once. No phone number and no KYC are needed for a call from a web page.

### Steps for the owner

1. Open https://indus.sarvam.ai/samvaad/build/my-agents and sign in.
2. Click **Create from Scratch**.
3. Tab **Instructions**: paste the greeting and the system prompt from `prompt.md`.
4. **Settings**, Language personalisation: start in Kannada, turn on **Switch language during call**, allow Kannada, Hindi and English.
5. **Speakers & voice**: pick a Kannada woman's voice.
6. Click **test agent** and talk for a minute. This is the proof that we need: keep the transcript.
7. **Settings, API Key**: create a key. Put it on the server as `SARVAM_VOICE_KEY`, with the org id, the workspace id and the agent's id. Never in the repo or the page.

A call costs 3.50 rupees a minute, and each call is rounded up to a whole minute.

### Then, in the page (not tested, written from the SDK 0.0.42)

```ts
import { BrowserAudioInterface, ConversationAgent, InteractionType } from "@sarvam/voice-agents-sdk/browser";

const call = new ConversationAgent({
  apiKey: "", // The key stays on our server.
  baseUrl: "/api/sarvam/",
  config: {
    org_id, workspace_id, app_id,
    user_identifier: crypto.randomUUID(), user_identifier_type: "custom",
    interaction_type: InteractionType.CALL, input_sample_rate: 16000, output_sample_rate: 16000,
  },
  audioInterface: new BrowserAudioInterface(16000),
});
await call.start();
await call.waitForConnect(10);
// Later: await call.stop();
```

The SDK asks `GET /api/sarvam/orgs/{org}/workspaces/{workspace}/apps/{app}/url` for a signed socket address. Our server passes only that one path on to `https://apps.sarvam.ai/api/app-runtime/`, adds the header `X-API-Key`, and refuses every other agent id.
