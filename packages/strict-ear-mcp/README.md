# strict-ear-mcp

An MCP server that answers one question for an AI agent: **which words likely came out as another word?**

A voice agent reads a transcript, and a transcript hides mispronounced words. With this server the agent can check a recording against the line it expected, word by word, in 10 Indian languages.

Twelve more are heard, not measured: Nepali, Konkani, Maithili, Dogri, Bodo, Sanskrit, Assamese, Sindhi (in Devanagari), Santali (in Ol Chiki), Manipuri (in Meetei Mayek), Urdu and Kashmiri. **For a language that is heard, not measured, treat every slip as a question, also when `proof` is `together`. This package does not do that for you.** The measured languages are the ones in [lab/human/languages.json](https://github.com/wicolian/survive-india/blob/main/lab/human/languages.json).
Nobody has scored the ear on them, and no speaker has checked them. Ask again before you call a slip in these twelve.
They work when you run the ear yourself. The hosted endpoint does not take them.
The answer of `ear_check` has `measured: false` for them, and says so in its text. For the ten the field is not there. English has no score either, so it has the same mark.

| Tool | Question | Cost |
|---|---|---|
| `ear_check` | Which words of this line were said wrong, and how? | About one Sarvam speech-to-text call for each word |
| `ear_rivals` | What may a learner say in place of this word? | None |
| `ear_plan` | Which words of this line are easy to get wrong? | None |

Set `listens` to `true` in `ear_check` to also get every single listen behind the verdicts. Without it the answer stays short.

## Start

You need Node 22 and a key from [dashboard.sarvam.ai](https://dashboard.sarvam.ai). The package is not on npm yet, so it comes from this repo. Paste this in an empty folder:

```bash
export SARVAM_API_KEY=your-key
git clone --depth 1 https://github.com/wicolian/survive-india
(cd survive-india/packages/strict-ear && npm install)
cd survive-india/packages/strict-ear-mcp && npm install
npm run demo
```

The last line starts the server and asks it, as an agent would, what a recording says. [The output is below](#a-real-exchange).

The server is now one file, `dist/index.js`, with nothing else to install. Give it to Claude Code:

```bash
claude mcp add strict-ear -e SARVAM_API_KEY=$SARVAM_API_KEY -- node "$PWD/dist/index.js"
```

For any other client:

```json
{
  "mcpServers": {
    "strict-ear": {
      "command": "node",
      "args": ["/path/to/strict-ear-mcp/dist/index.js"],
      "env": { "SARVAM_API_KEY": "your-key" }
    }
  }
}
```

| Setting | Meaning |
|---|---|
| `SARVAM_API_KEY` | Your Sarvam key. The ear runs on this machine. |
| `EAR_ENDPOINT` | In place of the key: the URL of an ear endpoint (`/v1/ear`). |

## A real exchange

`npm run demo` starts the server, connects the official MCP client, and calls all three tools with the real Sarvam API. This is its output on 25 Dec 2026. `lizard.wav` is a computer voice that says `halli` (lizard) in place of `haLLi` (village).

```text
tools: ear_check, ear_rivals, ear_plan

> ear_plan {"meant":"ನಮ್ಮ ಹಳ್ಳಿ ದೂರ","lang":"kn-IN"}
ನಮ್ಮ (namma): Namma (retroflex), nama (double), naamma (length)
ಹಳ್ಳಿ (haLLi): halli (retroflex), haLi (double), haaLLi (length)
ದೂರ (duura): Duura (retroflex), dura (length), dhuura (aspiration)
A check takes about 4 listens.

> ear_rivals {"word":"ಹಳ್ಳಿ","lang":"kn-IN","most":4}
ಹಳ್ಳಿ (haLLi)
ಹಲ್ಲಿ (halli): retroflex, at ಳ್ಳಿ
ಹಳಿ (haLi): double, at ಳ್ಳಿ
ಹಾಳ್ಳಿ (haaLLi): length, at ಹ

> ear_check {"meant":"ನಮ್ಮ ಹಳ್ಳಿ ತುಂಬಾ ದೂರ ಇದೆ","lang":"kn-IN","audio_path":"lizard.wav"}
Score 90 of 100.
ಹಳ್ಳಿ (haLLi) was said as ಹಲ್ಲಿ (halli): retroflex. Curl the tip of your tongue back and touch the roof of your mouth.

structuredContent:
{
  "meant": "ನಮ್ಮ ಹಳ್ಳಿ ತುಂಬಾ ದೂರ ಇದೆ",
  "heard": "ನಮ್ಮ ಹಳ್ಳಿ ತುಂಬಾ ದೂರ ಇದೆ.",
  "score": 90,
  "sayAgain": [
    "ಹಳ್ಳಿ"
  ],
  "words": [
    {
      "meant": "ಹಳ್ಳಿ",
      "meantRoman": "haLLi",
      "heard": "ಹಲ್ಲಿ",
      "heardRoman": "halli",
      "verdict": "slip",
      "start": 0.399,
      "end": 0.817,
      "slip": {
        "kind": "retroflex",
        "syllables": [
          "ಳ್ಳಿ"
        ],
        "tip": "Curl the tip of your tongue back and touch the roof of your mouth."
      }
    }
  ]
}
```

`heard` is the transcript of the whole line. It says "village". The ear says "lizard".

## Audio

`ear_check` takes a WAV file as `audio_path` (a path on the machine of the server) or as `audio_base64`. For raw 16-bit mono PCM, as from a phone line, add `pcm_rate`. A clip is 0.2 to 30 seconds.

## Work on it

`npm test` starts the built server as a program and talks to it with the official client. Only Sarvam is a stand-in.
