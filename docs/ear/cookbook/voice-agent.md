# Cookbook: a strict mode for a voice bot

Your bot needs one line from the caller, said right: a practice sentence, or the name of a village. A voice bot reads a transcript, and the transcript repairs what the caller said. With the strict ear, the bot asks again, and only for the word that was wrong.

```text
bot     Please say: namma haLLi tumbaa duura ide
caller  namma halli tumbaa duura ide
bot     Say only this word again: haLLi
caller  haLLi
bot     Thank you.
```

## When to use it

Use it for a turn where the bot knows the line in advance. For a free answer ("where do you want to go?") use speech-to-text as you do now.

## The strict turn

This is [`strict-turn.mjs`](../../../packages/strict-ear/examples/voice-agent/strict-turn.mjs). It does not know how your bot records or speaks: you give it `hear` and `say`.

```js sarvam
import { check } from "strict-ear";

export async function strictTurn({ meant, lang, ear, hear, say, tries = 2 }) {
  const report = await check({ meant, lang, audio: await hear(), ...ear });
  const open = [];
  // A word in doubt is not in this list: the ear is not sure, so the caller is right.
  for (const word of report.words.filter((w) => w.verdict === "slip" || w.verdict === "missing")) {
    let good = false;
    for (let i = 0; i < tries && !good; i++) {
      await say(word);
      const again = await check({ meant: word.meant, lang, audio: await hear(), ...ear });
      // "alone" again: the ear cannot tell a slip from a word said fast. The caller gets the benefit.
      good = again.words.every((w) => w.verdict === "ok" || w.verdict === "unsure" || w.proof === "alone");
    }
    if (!good) open.push(word);
  }
  // Not wrong, and not proved right. Say so to a person when the word matters.
  const unsure = report.words.filter((w) => w.verdict === "unsure");
  return { report, open, unsure };
}
```

`say` gets the word with everything that the ear knows about it: `word.meant` to speak, `word.slip.tip` to explain, `word.heardRoman` for a log. Speak it with Bulbul:

```js sarvam fragment
async function say(word) {
  const text = `ಈ ಪದ ಮಾತ್ರ ಮತ್ತೆ ಹೇಳಿ: ${word.meant}`; // "Say only this word again: ..."
  const answer = await fetch("https://api.sarvam.ai/text-to-speech", {
    method: "POST",
    headers: { "api-subscription-key": key, "content-type": "application/json" },
    body: JSON.stringify({ text, language_code: lang, model: "bulbul:v4-flash", speaker: "chaitra_kn_conversation", pace: 0.9 }),
  });
  play(Buffer.from((await answer.json()).audios[0], "base64"));
}
```

## Run it

Set `SARVAM_API_KEY` to your Sarvam key. From the repository root, run a call with two clips in place of a caller. The first clip has a slip. The second one is the word alone, said right.

```bash sarvam
cd packages/strict-ear && npm install
cd examples/voice-agent && npm install
node call.mjs
```

```text
caller  ../clips/lizard.wav
bot     ಈ ಪದ ಮಾತ್ರ ಮತ್ತೆ ಹೇಳಿ: ಹಳ್ಳಿ   (heard halli, not haLLi)
caller  ../clips/village-word.wav
the transcript alone said: ನಮ್ಮ ಹಳ್ಳಿ ತುಂಬಾ ದೂರ ಇದೆ.
the line is right now
```

The transcript alone says that the caller was right the first time.

## With Sarvam Voice Agents

A tool of a Sarvam voice agent gets text, and the strict ear needs sound. So run the strict turn in your app, next to the agent. The hosted ear needs no key. The agent itself needs your Sarvam key. The [Web SDK](https://docs.sarvam.ai/voice-agents/deploy/sdks/web) can mute the microphone of the agent without ending the call:

```js guest fragment
agent.mute();                                   // the agent hears silence
const { open } = await strictTurn({ meant, lang, ear: { endpoint: "https://survive.kelashik.in/v1/ear" }, hear, say });
agent.unmute();
```

`hear` can record with a `MediaRecorder`: `check` takes its recording as it is. We have not run the two together. The strict turn itself is the code that ran above, and our own agent on the Web SDK is [Manju](https://survive.kelashik.in/play/#manju).

## Good to know

- **Not for legal consent or any line that must be exact.** An empty `open` list does not mean that every word was heard as written: the ear passes a word that it is not sure about. Those words are in `unsure`. Keep a person in the loop where it matters.
- **Do not keep a caller in a loop.** Two tries for a word, then thank them and go on. `open` tells you what is still wrong.
- **More than two wrong words?** Ask for the whole line again. It is faster and kinder.
- **Prices and numbers.** Write them in words, in the line for the ear and in the text for Bulbul. In our tests Bulbul v4 Flash read `150 ರೂಪಾಯಿ` as "one hundred" in Kannada.
- **Telephone sound** has 8 kHz. `check` takes it, but a phone line cuts the high sounds, and `s` against `sh` is hard to hear there.
- **Time.** See [cost and speed](../cost-and-speed.md) for the time that a check adds to a turn.
- The Kannada sentence of the bot was not checked by a native speaker.
