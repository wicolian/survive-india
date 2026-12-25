# strict-ear

**What was really said, word by word.** For 10 Indian languages, on top of Sarvam speech-to-text.

Speech-to-text writes the word that a speaker meant. That is good for a transcript and bad for a teacher. A learner says `halli` (lizard) in place of `haLLi` (village), the transcript shows "village", and nobody finds out. `strict-ear` listens again to short pieces of the line, compares the sounds, and tells you which word was wrong and how.

Sarvam has Mulyankan, which grades handwritten answers. The strict ear grades what was really said.

## Start

You need Node 22 and a [Sarvam key](https://docs.sarvam.ai). The package is not on npm yet, so make it from this repo:

```bash
git clone https://github.com/wicolian/survive-india && cd survive-india/packages/strict-ear
npm install && npm run build
export SARVAM_API_KEY=your-key
node bin/strict-ear.js check examples/clips/lizard.wav "ನಮ್ಮ ಹಳ್ಳಿ ತುಂಬಾ ದೂರ ಇದೆ" --lang kn-IN
```

```text
ok      ನಮ್ಮ (namma)
slip    ಹಳ್ಳಿ (haLLi)  heard ಹಲ್ಲಿ (halli)  retroflex. Curl the tip of your tongue back and touch the roof of your mouth.
ok      ತುಂಬಾ (tumbaa)
ok      ದೂರ (duura)
ok      ಇದೆ (ide)

score 90 of 100   0.7 s, 7 listens, about 0.11 rupees
```

That is the real output for a clip in this repo. For the same clip, the transcript of the whole line says "village".

To use it in your own project: `npm pack` here, then `npm install /path/to/strict-ear-0.1.0.tgz` there.

## Use

```js
import { check } from "strict-ear";
import { readFile } from "node:fs/promises";

const report = await check({
  meant: "ನಮ್ಮ ಹಳ್ಳಿ ತುಂಬಾ ದೂರ ಇದೆ",
  lang: "kn-IN",
  audio: await readFile("clip.wav"),
  apiKey: process.env.SARVAM_API_KEY,
});

for (const word of report.words) {
  if (word.verdict === "slip") console.log(word.meant, "was said as", word.heard, word.slip.tip);
}
```

One function, two ways to run it:

| | Give | Where the ear runs |
|---|---|---|
| Own key | `apiKey` | In your process. Each listen goes to Sarvam with your key. |
| Hosted | `endpoint` | On a server that speaks [`/v1/ear`](../../docs/ear/api.md). One request. Use this from a web page. |

`audio` can be a WAV file of any rate as a `Blob`, `ArrayBuffer` or `Uint8Array`, or raw sound as `{ samples, sampleRate }`. In a browser it can also be anything that the browser can play, such as the recording of a `MediaRecorder`.

It runs in browsers, in Node 22 and in Cloudflare Workers. The core uses no Node API. The WebAssembly module travels inside the package (about 100 KB with gzip), so there is no asset to set up.

`report.reading` counts the same answers the way a teacher marks a passage read aloud: words correct per minute, and which words were skipped, changed, added or are in doubt. See the [reading cookbook](../../docs/ear/cookbook/reading.md).

## The four verdicts

| Verdict | Meaning | What to do |
|---|---|---|
| `ok` | Heard as meant | Nothing |
| `slip` | Heard as a near word, and the listens agree | Show `slip.tip`, ask for the word again |
| `unsure` | The listens do not agree, or one failed (`usage.lost` counts those) | Do not blame the speaker |
| `missing` | Not heard at all | Ask for the word again |

## Examples

| Folder | What it is |
|---|---|
| [`examples/node-cli`](examples/node-cli) | Check a WAV file in 12 lines |
| [`examples/browser`](examples/browser) | One HTML page with a microphone button. Run `npx serve .` in this folder and open `/examples/browser/` |
| [`examples/voice-agent`](examples/voice-agent) | A bot that asks the caller again only for the word that was wrong |
| [`examples/cloudflare-worker`](examples/cloudflare-worker) | Your own `/v1/ear`, so that the key stays on the server |

## Everything else

`rivals(word, lang)` gives the near words that a learner may say. `roman(text, lang)` writes any of the languages in Roman letters. `aksharas(text, lang)` splits a word into syllables. `plan`, `next` and `report` are the steps inside `check`, for use with your own speech-to-text calls. All of them give a promise.

Errors are an `EarError` with a `code`: `audio`, `input`, `key`, `credit`, `budget`, `busy`, `timeout`, `network` or `server`.

Read more: [docs/ear](../../docs/ear/index.md).

## Limits

- A clip is 0.2 to 30 seconds. A line is up to 60 words and 600 characters.
- Tested with computer voices. No native speaker has checked the results yet.
- It does not catch every slip. What was measured is in [How it works](../../docs/ear/how-it-works.md).

## Work on it

```bash
npm test                          # types, a mock Sarvam that can hear, WAV files of every kind
../../crates/ear-wasm/build.sh    # after a change in crates/ear: builds the WebAssembly again (needs Rust)
```
