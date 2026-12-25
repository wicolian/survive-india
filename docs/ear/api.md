# API reference

`POST /v1/ear` checks one recording against one line.

|  |  |
|---|---|
| **Body** | `multipart/form-data` |
| **Answer** | JSON, an `EarReport` |
| **Key** | None. The endpoint uses its own Sarvam key |
| **From a web page** | Yes, CORS is open |
| **Machine-readable** | [openapi.yaml](openapi.yaml) |

The source of this page is [`web/src/contract.ts`](../../web/src/contract.ts), version 3.

## Request

```bash
curl -s $EAR_ENDPOINT \
  -F audio=@clip.wav \
  -F lang=kn-IN \
  -F text="ನಮ್ಮ ಹಳ್ಳಿ ತುಂಬಾ ದೂರ ಇದೆ"
```

| Field | Needed | What it is |
|---|---|---|
| `audio` | Yes | A WAV file: 16-bit PCM, one channel, 16 kHz. 0.2 to 30 seconds, up to 1 MB |
| `text` | Yes | The line that the speaker wanted to say, in the script of the language. Up to 60 words and 600 characters |
| `lang` | Yes | `kn-IN`, `hi-IN`, `ta-IN`, `te-IN`, `ml-IN`, `mr-IN`, `bn-IN`, `gu-IN`, `pa-IN` or `od-IN` |
| `ui` | No | The language of the tips, the meanings and the error messages, for example `en-IN` |

Another kind of audio? Convert it first: `ffmpeg -i in.m4a -ac 1 -ar 16000 clip.wav`. The JavaScript and Python packages do this for WAV files of any rate. In a browser, the JavaScript package also takes a `MediaRecorder` recording.

Write a number in `text` the way it is said, in words.

## Response

```json
{
  "lang": "kn-IN",
  "meant": "ನಮ್ಮ ಹಳ್ಳಿ ತುಂಬಾ ದೂರ ಇದೆ",
  "heard": "ನಮ್ಮ ಹಳ್ಳಿ ತುಂಬಾ ದೂರ ಇದೆ.",
  "plain": "ನಮ್ಮ ಹಳ್ಳಿ ತುಂಬಾ ದೂರ ಇದೆ.",
  "plainRoman": "namma haLLi tumbaa duura ide.",
  "score": 90,
  "words": [
    {
      "meant": "ಹಳ್ಳಿ",
      "meantRoman": "haLLi",
      "heard": "ಹಲ್ಲಿ",
      "heardRoman": "halli",
      "plain": "ಹಳ್ಳಿ",
      "plainRoman": "haLLi",
      "verdict": "slip",
      "start": 0.38,
      "end": 0.78,
      "slip": {
        "kind": "retroflex",
        "at": [1],
        "tip": "Curl the tip of your tongue back and touch the roof of your mouth."
      },
      "aksharas": [
        { "text": "ಹ", "roman": "ha", "ok": true },
        { "text": "ಳ್ಳಿ", "roman": "LLi", "ok": false }
      ]
    }
  ],
  "reading": {
    "correct": 4,
    "inDoubt": [],
    "skipped": [],
    "changed": [1],
    "added": [],
    "seconds": 1.64,
    "correctPerMinute": 146
  },
  "ms": 500
}
```

This example shows one word of five. The numbers in it are examples.

### EarReport

| Field | What it is |
|---|---|
| `lang`, `meant` | What you sent |
| `heard` | The whole line as speech-to-text wrote it. It hides slips, as in the example. Read `words` for the truth |
| `plain`, `plainRoman` | What a normal ear wrote for the whole clip: plain Saaras, in one listen. An older endpoint may not send it |
| `score` | 0 to 100: the share of written syllables that were heard as meant. Words in doubt do not count |
| `words` | One entry for each word of `text`, in order |
| `reading` | The same answers, counted the way a teacher marks a passage read aloud. An older endpoint may not send it |
| `ms` | Milliseconds that the check took on the server |

### EarWord

| Field | What it is |
|---|---|
| `meant`, `meantRoman` | The word of your line, in its script and in Roman letters. A capital letter means: curl the tongue back |
| `heard`, `heardRoman` | What was said in its place |
| `plain`, `plainRoman` | What a normal ear wrote for this word, before the ear listened again. For a slip, show `meant`, `plain` and `heard` next to each other: they are the proof. It can be the same as `heard`, when the transcript shows the slip too. Missing when nothing in the transcript is close to the word |
| `verdict` | `ok`, `slip`, `unsure` or `missing`. See [the four verdicts](index.md#the-four-verdicts) |
| `start`, `end` | Seconds in the clip. Both 0 when the word was not found |
| `slip` | Only when the verdict is `slip` |
| `slip.kind` | `retroflex`, `length`, `double`, `aspiration`, `voicing`, `vowel`, `nasal`, `sibilant` or `other` |
| `slip.at` | Which entries of `aksharas` differ, from 0 |
| `slip.tip` | One short sentence: how to fix the sound |
| `slip.meantMeaning`, `slip.heardMeaning` | The meanings, when the heard word is a known near word |
| `aksharas` | The written syllables of the word. `ok` is false where the sound differs |

### ReadingMarks

The numbers in the lists are indexes of `words`.

| Field | What it is |
|---|---|
| `correct` | Words read right. A word in doubt counts as right |
| `inDoubt` | Words the listens did not agree on. Play these to a person |
| `skipped` | Words of the text that were not said |
| `changed` | Words that were said as something else |
| `added` | Words that were said and are not in the text. `at` is how many words of the text come before it |
| `seconds` | From the start of the first word to the end of the last |
| `correctPerMinute` | Words correct per minute. 0 when there are no word times |

### Headers

`x-sarvam-rupees` is what this answer cost at Sarvam, in rupees.

## Errors

An answer that is not 2xx has this body:

```json
{ "error": "audio", "message": "We could not hear you. Try again.", "detail": "the clip is silent" }
```

`message` is in the language of `ui`, and you can show it to the user. `detail` is for you, in English, and is not always there. `retryAfter` is a number of seconds.

| `error` | Status | Meaning | What to do |
|---|---|---|---|
| `audio` | 400 | The clip is silent, too short, too long, too big or not a WAV file | Record again |
| `input` | 400 | A field is missing or wrong | Fix the request. A second try does not help |
| `budget` | 429 | The money of this endpoint for today is used up | Try tomorrow, or use your own key |
| `busy` | 503 | Too many people at the same time | Wait for `retryAfter` seconds, then try again |
| `server` | 500 | Our fault | Try again once |

The JavaScript and Python packages turn all of these into an `EarError` with the same word in `code`. They try `busy`, `server` and network faults again before they give up. With your own key there are three more codes: `key` (missing or wrong), `credit` (the Sarvam wallet is empty) and `timeout`.

## Limits

| Limit | Value |
|---|---|
| Length of a clip | 0.2 to 30 seconds, the most that one Sarvam call takes |
| Size of a clip | 1 MB |
| Length of a line | 60 words and 600 characters |
| Requests | The endpoint has a daily budget in rupees, for each address and for all callers together |
| Speech-to-text calls, with your own key | 150 a minute on a new Sarvam account. See [cost and speed](cost-and-speed.md#the-rate-limit) |

The endpoint does not keep the recording or the report.
