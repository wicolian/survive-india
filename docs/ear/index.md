# Strict ear

Speech-to-text tells you what a person meant. The strict ear tells you what they said.

A learner of Kannada says "namma **halli** tumbaa duura ide". They wanted to say that their village (`haLLi`) is far. They said that their lizard (`halli`) is far. Speech-to-text writes "village", because that is the word that makes sense. The strict ear answers: word 2 was said wrong, the tongue did not curl back, and here is how to fix it.

You give it a recording and the line that the person wanted to say. It gives you a verdict for each word. It works on top of Sarvam speech-to-text (Saaras v4) in 10 Indian languages, and it needs no new model.

Sarvam has Mulyankan, which grades handwritten answers. The strict ear grades what was really said.

## Start in 60 seconds

You need a key from [dashboard.sarvam.ai](https://dashboard.sarvam.ai). Paste one block in an empty folder. Nothing is on npm or PyPI yet, so each block takes the package from this repository.

We timed the three blocks on 25 December 2026, each in an empty folder with empty package caches: JavaScript 3 seconds, Python 9 seconds, MCP 6 seconds, from the paste to the report. That was on a server with a fast network, with a key at hand. On a slow network the downloads take longer.

### JavaScript

Node 22 or newer.

```bash
export SARVAM_API_KEY=your-key
git clone --depth 1 https://github.com/wicolian/survive-india
cd survive-india/packages/strict-ear && npm install
node bin/strict-ear.js check examples/clips/lizard.wav "ನಮ್ಮ ಹಳ್ಳಿ ತುಂಬಾ ದೂರ ಇದೆ" --lang kn-IN
```

In your own project, run `npm install /path/to/survive-india/packages/strict-ear`. Then:

```js
import { check } from "strict-ear";
import { readFile } from "node:fs/promises";

const report = await check({
  meant: "ನಮ್ಮ ಹಳ್ಳಿ ತುಂಬಾ ದೂರ ಇದೆ",
  lang: "kn-IN",
  audio: await readFile("lizard.wav"),
  apiKey: process.env.SARVAM_API_KEY,
});
console.log(report.words[1].verdict, report.words[1].slip);
```

### Python

Python 3.10 or newer.

```bash
export SARVAM_API_KEY=your-key
python3 -m venv ear && . ear/bin/activate
pip install "strict-ear[local] @ git+https://github.com/wicolian/survive-india#subdirectory=packages/strict-ear-py"
curl -sLO https://raw.githubusercontent.com/wicolian/survive-india/main/packages/strict-ear/examples/clips/lizard.wav
python -m strict_ear check lizard.wav "ನಮ್ಮ ಹಳ್ಳಿ ತುಂಬಾ ದೂರ ಇದೆ" --lang kn-IN
```

In your own code:

```python
from strict_ear import check

report = check("lizard.wav", "ನಮ್ಮ ಹಳ್ಳಿ ತುಂಬಾ ದೂರ ಇದೆ", "kn-IN")
print(report.words[1].verdict, report.words[1].slip)
```

### An AI agent (MCP)

Node 22 or newer. The last line starts the server and asks it, as an agent would, what the clip says.

```bash
export SARVAM_API_KEY=your-key
git clone --depth 1 https://github.com/wicolian/survive-india
(cd survive-india/packages/strict-ear && npm install)
cd survive-india/packages/strict-ear-mcp && npm install
npm run demo
```

Then give it to your agent, for example `claude mcp add strict-ear -e SARVAM_API_KEY=$SARVAM_API_KEY -- node "$PWD/dist/index.js"`.

### curl

One request to an ear endpoint. No key, no package. `EAR_ENDPOINT` is the URL of an ear, for example your own from the [Cloudflare Worker example](../../packages/strict-ear/examples/cloudflare-worker).

```bash
curl -s $EAR_ENDPOINT -F audio=@lizard.wav -F lang=kn-IN -F text="ನಮ್ಮ ಹಳ್ಳಿ ತುಂಬಾ ದೂರ ಇದೆ"
```

### What you get

The clip is a computer voice that says the wrong word on purpose. JavaScript and Python print this:

```text
ok      ನಮ್ಮ (namma)
slip    ಹಳ್ಳಿ (haLLi)  heard ಹಲ್ಲಿ (halli)  retroflex. Curl the tip of your tongue back and touch the roof of your mouth.
ok      ತುಂಬಾ (tumbaa)
ok      ದೂರ (duura)
ok      ಇದೆ (ide)

transcript of the whole line: ನಮ್ಮ ಹಳ್ಳಿ ತುಂಬಾ ದೂರ ಇದೆ.
score 90 of 100   0.8 s, 7 listens, about 0.11 rupees
```

The [browser example](../../packages/strict-ear/examples/browser) shows the same report on a page, with a microphone button:

![The browser example. Speech-to-text wrote the right line. Under it, the second word is red: you said halli, not haLLi.](browser.png)

### If it stops with an error

| It says | Do this |
|---|---|
| `no key` | `export SARVAM_API_KEY=your-key`, with a key from [dashboard.sarvam.ai](https://dashboard.sarvam.ai) |
| `Sarvam refused this key` | Copy the key again |
| `ensurepip is not available` (Python on Ubuntu) | `sudo apt install python3-venv`, then paste the block again |
| `this is not a WAV file` | Paste the `ffmpeg` command that the message shows |
| `over its rate limit` | It already tried 9 times. Wait some seconds, then run it again. [Why](cost-and-speed.md#the-rate-limit) |

## Pick your way in

| You build | Use | Where the key is |
|---|---|---|
| A server or a script | [`strict-ear`](../../packages/strict-ear) for Node, [`strict_ear`](../../packages/strict-ear-py) for Python | On your server |
| A web page | [`strict-ear`](../../packages/strict-ear) with `endpoint` | On the server of the endpoint |
| A Cloudflare Worker | [The Worker example](../../packages/strict-ear/examples/cloudflare-worker) | In a Worker secret |
| A tool for an AI agent | [`strict-ear-mcp`](../../packages/strict-ear-mcp) | On your machine |
| Anything else | [`POST /v1/ear`](api.md), described in [openapi.yaml](openapi.yaml) | On the server of the endpoint |
| Your own speech-to-text calls, in Rust | [`crates/ear`](../../crates/ear) | You decide |

## The four verdicts

| Verdict | Meaning | What your app does |
|---|---|---|
| `ok` | The word was heard as meant | Nothing |
| `slip` | A near word was heard, and the listens agree. The word also says its `proof`: `together` or `alone` | `together`: show the tip, and ask for this word again. `alone`: the word passed in the sentence and only sounded like the near word when it was cut out. A right word said fast can do that too. Ask for the word once more, alone, and blame nobody until then. See [two kinds of proof](how-it-works.md#two-kinds-of-proof) |
| `missing` | The word was not heard | Ask for this word again |
| `unsure` | The listens do not agree, or they failed | Treat it as right. Never show it as a mistake |

## Languages

Kannada `kn-IN`, Hindi `hi-IN`, Tamil `ta-IN`, Telugu `te-IN`, Malayalam `ml-IN`, Marathi `mr-IN`, Bengali `bn-IN`, Gujarati `gu-IN`, Punjabi `pa-IN`, Odia `od-IN`.

The packages also read twelve more, [heard, not measured](how-it-works.md#twelve-more-languages-heard-not-measured): Nepali `ne-IN`, Konkani `kok-IN`, Maithili `mai-IN`, Dogri `doi-IN`, Bodo `brx-IN`, Sanskrit `sa-IN`, Assamese `as-IN`, Sindhi `sd-IN` (in Devanagari), Santali `sat-IN` (in Ol Chiki), Manipuri `mni-IN` (in Meetei Mayek), Urdu `ur-IN`, Kashmiri `ks-IN`. We have no test with real people for these, so each report says `measured: false`. Treat every slip there as a question. The hosted address refuses them.

## What it does not do

- It needs the line in advance. It does not grade free speech.
- It hears the sounds that the script can write. It does not grade melody, rhythm or accent.
- It does not catch every slip. It can only find a slip that speech-to-text can hear in a short piece of sound.
- No native speaker has checked the sound rules, the tips or the results yet.

## Read next

- [API reference](api.md)
- [How it works](how-it-works.md)
- [Cost and speed](cost-and-speed.md)
- Cookbook: [a strict mode for a voice bot](cookbook/voice-agent.md)
- Cookbook: [grade a child who reads aloud](cookbook/reading.md)
