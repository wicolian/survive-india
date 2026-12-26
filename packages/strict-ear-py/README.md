# strict-ear for Python

Flags the words that likely came out as another word, for 10 Indian languages, on top of Sarvam speech-to-text.

Twelve more are heard, not measured: Nepali, Konkani, Maithili, Dogri, Bodo, Sanskrit, Assamese, Sindhi (in Devanagari), Santali (in Ol Chiki), Manipuri (in Meetei Mayek), Urdu and Kashmiri. **For a language that is heard, not measured, treat every slip as a question, also when `proof` is `together`. This package does not do that for you.** The measured languages are the ones in [lab/human/languages.json](https://github.com/wicolian/survive-india/blob/main/lab/human/languages.json).
Nobody has scored the ear on them, and no speaker has checked them. Ask again before you call a slip in these twelve.
They work when you run the ear yourself. The hosted endpoint does not take them.
`report.measured` is `False` for them, and `True` for the ten. English has no score either, so it has the same mark.

Speech-to-text writes the word that you meant. That is good for a caption, and bad for a learner. The strict ear listens
again to short pieces of the line and compares the sounds, so it can tell `haLLi` (village) from `halli` (lizard).

You need Python 3.10 and a key from [dashboard.sarvam.ai](https://dashboard.sarvam.ai). The package is not on PyPI yet, so it comes from the repository. Paste this in an empty folder:

```bash
export SARVAM_API_KEY=your-key
python3 -m venv ear && . ear/bin/activate
pip install "strict-ear[local] @ git+https://github.com/wicolian/survive-india#subdirectory=packages/strict-ear-py"
curl -sLO https://raw.githubusercontent.com/wicolian/survive-india/main/packages/strict-ear/examples/clips/lizard.wav
python -m strict_ear check lizard.wav "ನಮ್ಮ ಹಳ್ಳಿ ತುಂಬಾ ದೂರ ಇದೆ" --lang kn-IN
```

In [this clip](../strict-ear/examples/clips/lizard.wav) a computer voice says the wrong word on purpose:

```
ok      ನಮ್ಮ (namma)
slip    ಹಳ್ಳಿ (haLLi)  heard ಹಲ್ಲಿ (halli)  retroflex. Curl the tip of your tongue back and touch the roof of your mouth.
ok      ತುಂಬಾ (tumbaa)
ok      ದೂರ (duura)
ok      ಇದೆ (ide)

transcript of the whole line: ನಮ್ಮ ಹಳ್ಳಿ ತುಂಬಾ ದೂರ ಇದೆ.
score 90 of 100   0.8 s, 7 listens, about 0.11 rupees
```

If it stops with an error:

| It says | Do this |
|---|---|
| `no key` | `export SARVAM_API_KEY=your-key`, with a key from [dashboard.sarvam.ai](https://dashboard.sarvam.ai) |
| `Sarvam refused this key` | Copy the key again |
| `ensurepip is not available` (Python on Ubuntu) | `sudo apt install python3-venv`, then paste the block again |
| `this is not a WAV file` | Paste the `ffmpeg` command that the message shows |
| `over its rate limit` | It already tried 9 times. Wait some seconds, then run it again. [Why](../../docs/ear/cost-and-speed.md#the-rate-limit) |

## In code

```python
from strict_ear import check

report = check("clip.wav", "ನಮ್ಮ ಹಳ್ಳಿ ತುಂಬಾ ದೂರ ಇದೆ", "kn-IN")
for word in report.words:
    if word.verdict == "slip":
        print(f"{word.meant} was said as {word.heard}. {word.slip.tip}")
```

`check(audio, meant, lang, *, api_key, endpoint, ui, sarvam_url, parallel)`

| Argument | What it is |
|---|---|
| `audio` | A WAV file, as a path or as bytes. 0.2 to 30 seconds, any sample rate, one channel or more. |
| `meant` | The line that the speaker wanted to say, in the script of the language. Up to 60 words. |
| `lang` | `kn-IN`, `hi-IN`, `ta-IN`, `te-IN`, `ml-IN`, `mr-IN`, `bn-IN`, `gu-IN`, `pa-IN` or `od-IN`. |
| `api_key` | Your Sarvam key. Default: `SARVAM_API_KEY`. The ear runs in your process and each listen goes to Sarvam. |
| `endpoint` | The URL of an ear endpoint. Default: `EAR_ENDPOINT`. Then no key is needed. |
| `ui` | With an endpoint: the language of the tips. |

A word has one of four verdicts. `ok`: heard as meant. `slip`: a near word was heard. `missing`: not heard. `unsure`: the
listens do not agree, or one of them failed. Do not blame the speaker for an `unsure` word. `report.usage.lost` counts the listens that failed.

A `slip` has a `proof`. `together`: the strong kind. `alone`: only the word cut out alone sounded like the near word, and a right
word said fast can do that too. Then ask for the word once more, alone, and blame nobody until then.
[Why](../../docs/ear/how-it-works.md#two-kinds-of-proof)

Show the proof: for a slip, `word.meant`, `word.plain` and `word.heard` are what the speaker meant, what a normal ear
wrote, and what was said.

`report.listens` is the rest of the proof: every listen that was made, with its `words`, its `start` and `end` in the clip
and the `text` that Saaras wrote, also one that disagrees or `failed`. It is `None` when an older endpoint does not send it.

`report.reading` counts the same answers the way a teacher marks a passage read aloud: `correct_per_minute`, `skipped`,
`changed`, `added` and `in_doubt`. An endpoint may not send it.

A failure raises `EarError`. Its `code` is `audio`, `input`, `key`, `credit`, `budget`, `busy`, `timeout`, `network` or
`server`. Busy answers and network faults are tried again before you see one.

## Two ways to install

| | Your key (`strict-ear[local]`) | An endpoint (`strict-ear`) |
|---|---|---|
| Needs | [wasmtime](https://pypi.org/project/wasmtime/), for the Rust core | Only the standard library |
| Also gives | `rivals`, `plan`, `next_probes`, `report`, `roman`, `aksharas` | |

A clip that is not 16 kHz is converted in plain Python. That is slow for a long clip, so record at 16 kHz when you can.

## Work on it

```sh
uv venv && uv pip install wasmtime
PYTHONPATH=. .venv/bin/python -m unittest discover -s tests
```

`strict_ear/ear.wasm` is made from [crates/ear](../../crates/ear) by [crates/ear-wasm/build.sh](../../crates/ear-wasm/build.sh).

What the numbers mean and what was not checked: [docs/ear](../../docs/ear/index.md).
