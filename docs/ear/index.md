# Strict ear

## Saved answer

**ನಮ್ಮ ಹಳ್ಳಿ ತುಂಬಾ ದೂರ ಇದೆ** means “Our village is very far” in Kannada.

A computer voice said **ಹಲ್ಲಿ** (halli, lizard) for **ಹಳ್ಳಿ** (haLLi, village). The transcript says village. `words[1]` says lizard.

**So ask again** for just *haLLi*. Kannada is `strict`, but `proof` is `alone`: only the word on its own sounded like lizard. A slip is wrong on the first listen only when `state` is `strict` and `proof` is `together`. In a `gentle` language, always ask first.

We ran the request below on 26 December 2026 with [this clip](https://survive.kelashik.in/samples/kn-IN/1.mp3) and [saved the response](saved-answer.json). It took 7 calls to Saaras and 0.12 rupees.

<!--saved-report-->

### Repeat the request

This makes a new hosted check. We pay Sarvam. The answer can change.

```bash guest
# Run once in an empty folder with curl and FFmpeg.
curl -fsS https://survive.kelashik.in/samples/kn-IN/1.mp3 -o halli.mp3 &&
ffmpeg -n -loglevel error -i halli.mp3 \
  -ac 1 -ar 16000 -c:a pcm_s16le line.wav &&
curl -sS https://survive.kelashik.in/v1/ear \
  -F "audio=@line.wav;type=audio/wav" \
  -F lang=kn-IN -F ui=en-IN \
  -F text="ನಮ್ಮ ಹಳ್ಳಿ ತುಂಬಾ ದೂರ ಇದೆ"
```

## Local SDK

Set `SARVAM_API_KEY` to [your Sarvam key](https://dashboard.sarvam.ai). Start in an empty folder. Each example installs from GitHub and sends a computer voice to Sarvam.

### JavaScript

Node 22 or newer.

```bash sarvam
# Set SARVAM_API_KEY to your Sarvam key first.
unset EAR_ENDPOINT
git clone --depth 1 https://github.com/wicolian/survive-india
cd survive-india/packages/strict-ear && npm install
node bin/strict-ear.js check examples/clips/lizard.wav "ನಮ್ಮ ಹಳ್ಳಿ ತುಂಬಾ ದೂರ ಇದೆ" --lang kn-IN
```

Or save this as `check.mjs` in `packages/strict-ear` and run `node check.mjs` there.

```js sarvam
import { check } from "strict-ear";
import { readFile } from "node:fs/promises";

const report = await check({
  meant: "ನಮ್ಮ ಹಳ್ಳಿ ತುಂಬಾ ದೂರ ಇದೆ",
  lang: "kn-IN",
  audio: await readFile("examples/clips/lizard.wav"),
  apiKey: process.env.SARVAM_API_KEY,
});
console.log(report.words[1].verdict, report.words[1].slip);
```

### Python

Python 3.10 or newer.

```bash sarvam
# Set SARVAM_API_KEY to your Sarvam key first.
unset EAR_ENDPOINT
python3 -m venv ear && . ear/bin/activate
pip install "strict-ear[local] @ git+https://github.com/wicolian/survive-india#subdirectory=packages/strict-ear-py"
curl -fsSLO https://raw.githubusercontent.com/wicolian/survive-india/main/packages/strict-ear/examples/clips/lizard.wav
python -m strict_ear check lizard.wav "ನಮ್ಮ ಹಳ್ಳಿ ತುಂಬಾ ದೂರ ಇದೆ" --lang kn-IN
```

In the same Python environment and folder:

```python sarvam
from strict_ear import check

report = check("lizard.wav", "ನಮ್ಮ ಹಳ್ಳಿ ತುಂಬಾ ದೂರ ಇದೆ", "kn-IN")
print(report.words[1].verdict, report.words[1].slip)
```

### An AI agent (MCP)

Node 22 or newer. The last line starts the server and asks it, as an agent would, what the clip says.

```bash sarvam
# Set SARVAM_API_KEY to your Sarvam key first.
unset EAR_ENDPOINT
git clone --depth 1 https://github.com/wicolian/survive-india
(cd survive-india/packages/strict-ear && npm install)
cd survive-india/packages/strict-ear-mcp && npm install
npm run demo
```

To connect your agent, start `node dist/index.js` in that folder with your Sarvam key in `SARVAM_API_KEY`.

### If it stops with an error

| It says | Do this |
|---|---|
| `no key` | Set `SARVAM_API_KEY` to your Sarvam key from [dashboard.sarvam.ai](https://dashboard.sarvam.ai) |
| `Sarvam refused this key` | Copy the key again |
| `ensurepip is not available` (Python on Ubuntu) | `sudo apt install python3-venv`, then paste the block again |
| `this is not a WAV file` | Paste the `ffmpeg` command that the message shows |
| `over its rate limit` | It already tried 9 times. Wait some seconds, then run it again. [Why](cost-and-speed.md#the-rate-limit) |

## The four verdicts

| Verdict | Meaning | What your app does |
|---|---|---|
| `ok` | The word was heard as meant | Nothing |
| `slip` | Several listens found a near word | Ask for the word again. Only show a mistake for a strict language with [proof together](how-it-works.md#two-kinds-of-proof) |
| `missing` | The word was not heard | Ask for this word again |
| `unsure` | The listens do not agree, or they failed | Treat it as right. Never show it as a mistake |

## Languages

Kannada `kn-IN`, Hindi `hi-IN`, Tamil `ta-IN`, Telugu `te-IN`, Malayalam `ml-IN`, Marathi `mr-IN`, Bengali `bn-IN`, Gujarati `gu-IN`, Punjabi `pa-IN`, Odia `od-IN`.

The packages also read twelve more, [heard, not measured](how-it-works.md#twelve-more-languages-heard-not-measured): Nepali `ne-IN`, Konkani `kok-IN`, Maithili `mai-IN`, Dogri `doi-IN`, Bodo `brx-IN`, Sanskrit `sa-IN`, Assamese `as-IN`, Sindhi `sd-IN` (in Devanagari), Santali `sat-IN` (in Ol Chiki), Manipuri `mni-IN` (in Meetei Mayek), Urdu `ur-IN`, Kashmiri `ks-IN`. We have no test of slips with real people for these, so each report says `measured: false`. Treat every slip there as a question. The hosted address refuses them.

## What it does not do

- It needs the line in advance. It does not grade free speech. (Our game asks about a few known near words there, and never blames: [the test](../../lab/bench/FREE.md).)
- It hears the sounds that the script can write. It does not grade melody, rhythm or accent.
- It does not catch every slip. It can only find a slip that speech-to-text can hear in a short piece of sound.
- No native speaker has checked the sound rules, the tips or the results yet.

## Read next

- [API reference](api.md)
- [How it works](how-it-works.md)
- [Cost and speed](cost-and-speed.md)
- Cookbook: [a strict mode for a voice bot](cookbook/voice-agent.md)
- Cookbook: [grade a child who reads aloud](cookbook/reading.md)
