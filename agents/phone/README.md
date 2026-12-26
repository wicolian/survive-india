# Manju phones you: an agent on Sarvam Voice Agents

Manju has your booking and cannot find you. He is at the metro gate, you are at the bakery, and there is a temple with a turn between you. You tell him, in Kannada, until he sees you. Both sides can talk at any time, and you can cut in.

Try it: https://survive.kelashik.in/play/#manju

## What is where

| Part | Where |
|---|---|
| What he is told | [`prompt.md`](prompt.md), word for word as in the agent |
| The signed address, the key and the budget | [`crates/edge/src/worker_glue/phone.rs`](../../crates/edge/src/worker_glue/phone.rs) |
| The call in the browser | [`web/src/phone/line.ts`](../../web/src/phone/line.ts) |
| The map that follows his words | [`web/src/phone/read.ts`](../../web/src/phone/read.ts) |

## The settings of the agent

The public API cannot make an agent, so these are set by hand on https://indus.sarvam.ai/samvaad.

- **Voice:** Chetan Conversational, the voice that Manju has in the ride. Speed 1.0.
- **Language:** Kannada only. Switching is off: a street where everybody answers in English teaches nothing.
- **Greeting:** ಹಲೋ, ಆಟೋ ಮಂಜು ಮಾತಾಡ್ತಿರೋದು! ಮೆಟ್ರೋ ಹತ್ರ ಇದ್ದೀನಿ. ನೀವು ಎಲ್ಲಿದ್ದೀರಾ?
- **When nobody talks for 18 seconds:** ಹಲೋ, ಕೇಳಿಸ್ತಿದ್ಯಾ? ನೀವು ಎಲ್ಲಿದ್ದೀರಾ? Then he hangs up.
- **Longest call:** 2 minutes. **Cutting in:** on. **Background sound:** none.
- **Tool:** End Interaction.
- **Data policy of the workspace:** recordings and transcripts are deleted after 1 day.

Greeting and silence line have a second copy under "Translations". Change both, or he reads the old one.

## Your own agent

Make one with the settings above and commit a version. Create an API key there: the usual Sarvam key does not open Voice Agents. Then give both to the Worker:

```
wrangler secret put SARVAM_VOICE_KEY
wrangler secret put PHONE_AGENT   # orgs/{org}/workspaces/{workspace}/apps/{app}/url?interaction_type=call&version=1
```

Without them the page says that something broke, and the recorded call still works.

## What a call costs

3.50 rupees for each started minute. The Worker books two minutes for each call, because a browser can lie about the length. All live calls together can use twice what one address may use in a day, so the rides keep their money.

## What it does not do

He understands you, and that is all. Like a person on the phone he guesses, so a wrong sound can pass. The page never says that you said a word right. The strict ear does that, and it is one tap away.
