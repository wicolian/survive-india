# Manju phones you: three agents on Sarvam Voice Agents

Manju has your booking and cannot find you. He is at the metro gate, you are at the bakery, and there is a temple with a turn between you. You tell him, in Kannada, Hindi or Tamil, until he sees you. An auto driver in Bengaluru has all three, so it is one Manju with one map, and one agent for each language. Both sides can talk at any time, and you can cut in.

Try it: https://survive.kelashik.in/play/#manju

## What is where

| Part | Where |
|---|---|
| What he is told | [`prompt.md`](prompt.md), [`prompt.hi.md`](prompt.hi.md) and [`prompt.ta.md`](prompt.ta.md), word for word as in the agents |
| The signed address, the key and the budget | [`crates/edge/src/worker_glue/phone.rs`](../../crates/edge/src/worker_glue/phone.rs) |
| The call in the browser | [`web/src/phone/line.ts`](../../web/src/phone/line.ts) |
| The map that follows his words | [`web/src/phone/read.ts`](../../web/src/phone/read.ts), with the words of each language in [`tongues.ts`](../../web/src/phone/tongues.ts) |

## The settings of the agent

The public API cannot make an agent, so these are set by hand on https://indus.sarvam.ai/samvaad.

- **Voice:** Chetan Conversational, the voice that Manju has in the ride. Speed 1.0.
- **Language:** one for each agent. Switching is off: a street where everybody answers in English teaches nothing.
- **Greeting:** the `greeting` in [`tongues.ts`](../../web/src/phone/tongues.ts), because the page shows the same sentence.
- **When nobody talks for 18 seconds:** he asks again where you are, and then he hangs up. ಹಲೋ, ಕೇಳಿಸ್ತಿದ್ಯಾ? ನೀವು ಎಲ್ಲಿದ್ದೀರಾ? / हैलो, आवाज़ आ रही है? आप कहाँ हैं? / ஹலோ, கேக்குதா? நீங்க எங்க இருக்கீங்க?
- **Longest call:** 2 minutes. **Cutting in:** on. **Background sound:** none.
- **Tool:** End Interaction.
- **Data policy of the workspace:** recordings and transcripts are deleted after 1 day.

Greeting and silence line have a second copy under "Translations". Change both, or he reads the old one.

## Your own agent

Make one with the settings above and commit a version. Create an API key there: the usual Sarvam key does not open Voice Agents. Then give both to the Worker:

```
wrangler secret put SARVAM_VOICE_KEY
wrangler secret put PHONE_AGENT      # orgs/{org}/workspaces/{workspace}/apps/{app}/url?interaction_type=call
wrangler secret put PHONE_AGENT_HI   # the same for Hindi
wrangler secret put PHONE_AGENT_TA   # and for Tamil
```

Without them the page says that something broke, and the recorded call still works.

## What a call costs

3.50 rupees for each started minute. The Worker books two minutes for each call, because a browser can lie about the length. All live calls together can use twice what one address may use in a day, so the rides keep their money.

## What it does not do

An AI wrote the Hindi and the Tamil, and no native speaker has checked them yet.

He understands you, and that is all. Like a person on the phone he guesses, so a wrong sound can pass. The page never says that you said a word right. The strict ear does that, and it is one tap away.
