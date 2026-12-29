# API reference

`POST /v1/ear` checks one recording against one line.

|  |  |
|---|---|
| **Body** | `multipart/form-data` |
| **Answer** | JSON, an `EarReport` |
| **Key** | Guests need no key. To track usage and set a cap, send your [Survive India key](https://survive.kelashik.in/developers/#keys) as `Authorization: Bearer $SURVIVE_INDIA_KEY` |
| **Your own Sarvam key** | Optional, from a server and not from a web page: send it as `x-sarvam-key`. Then Sarvam bills your key, and our daily budgets do not hold you. We do not store it and we do not log it |
| **Address** | `https://survive.kelashik.in/v1/ear`. We pay Sarvam. Guests and keys share the site and address budgets. Daily limits reset at midnight in India. Keys also have daily limits per key, per account and across all keys |
| **From a web page** | Yes, CORS is open |
| **Machine-readable** | [openapi.yaml](openapi.yaml) |

The source of this page is [`web/src/contract.ts`](../../web/src/contract.ts).

## Request

[Run the guest request](index.md#repeat-the-request) with a Kannada clip. It uses no key.

| Field | Needed | What it is |
|---|---|---|
| `audio` | Yes | A WAV file: 16-bit PCM, one channel, 16 kHz. 0.2 to 30 seconds, up to 1 MB |
| `text` | Yes | The line that the speaker wanted to say, in the script of the language. Up to 60 words and 600 characters |
| `lang` | Yes | `kn-IN`, `hi-IN`, `ta-IN`, `te-IN`, `ml-IN`, `mr-IN`, `bn-IN`, `gu-IN`, `pa-IN` or `od-IN` |
| `ui` | No | The language of the tips, the meanings and the error messages, for example `en-IN` |
| `fixed` | No | `yes` says: this clip is a sample file, and not a person who speaks now. The endpoint then keeps the answer for a week, or until its next version, with a hash of the clip and never the clip itself. The same clip and line again cost nothing. Without this field nothing is kept |
| `lesson` | No | `1` says: the speaker talks to a character in a lesson. The answer can then have `tone`, `insult` and `prices`, and hides an insult. It is never kept, also not with `fixed`. Without this field the answer holds all that was heard |

Another kind of audio? Convert it first: `ffmpeg -i in.m4a -ac 1 -ar 16000 clip.wav`. The JavaScript and Python packages do this for WAV files of any rate. In a browser, the JavaScript package also takes a `MediaRecorder` recording.

Write a number in `text` the way it is said, in words.

## Response

[Saved answer](index.md#saved-answer) shows the full JSON from that clip and when to ask again.

### EarReport

| Field | What it is |
|---|---|
| `lang`, `meant` | What you sent |
| `state` | `strict` or `gentle`. For a slip in a gentle language, ask for that word again before marking it wrong |
| `heard` | The whole line as speech-to-text wrote it. It hides slips, as in the example. Read `words` for the truth |
| `plain`, `plainRoman` | What a normal ear wrote for the whole clip: plain Saaras, in one listen. An older endpoint may not send it |
| `score` | 0 to 100: the share of written syllables that were heard as meant. Words in doubt do not count |
| `words` | One entry for each word of `text`, in order |
| `reading` | The same answers, counted the way a teacher marks a passage read aloud. An older endpoint may not send it |
| `lost` | How many close listens got no answer, also after a second try. Their words are `unsure`, never `ok`. More than 0 means: a busy moment, so ask again |
| `listens` | Every listen behind the answer, one [`Listen`](#listen) for each. Show it when somebody asks how the ear came to a verdict. An older endpoint does not send it |
| `sarvam` | What this answer used at Sarvam: `used` (each product with its calls, and seconds, characters or tokens), `rupees` (our estimate by the price list) and `ms`. `cached: true` with `first`, the time of the first answer: a kept answer for a `fixed` clip, with no call and no cost |
| `tone`, `insult` | Only for a clip that you sent with `lesson=1`, and only when it holds such a word, or when Sarvam 105B reads the line as an insult: `rude` (no respect), `angry` (an insult) or `sorry`. With `angry`, `insult` is the English meaning of a mild word, for example `donkey`, or `beep` for a strong one. The word itself is `****` in the answer, and `listens` is left out |
| `prices` | Only for a clip that you sent with `lesson=1`: every number of 10 or more that was said, each as a whole. For "two hundred twenty rupees" it is `[220]`, also when `text` was "two hundred rupees" |
| `ms` | Milliseconds that the check took on the server. For a kept answer: what the first check took |

### EarWord

| Field | What it is |
|---|---|
| `meant`, `meantRoman` | The word of your line, in its script and in Roman letters. A capital letter means: curl the tongue back |
| `heard`, `heardRoman` | What was said in its place |
| `plain`, `plainRoman` | What a normal ear wrote for this word, before the ear listened again. For a slip, show `meant`, `plain` and `heard` next to each other: they are the proof. It can be the same as `heard`, when the transcript shows the slip too. Missing when nothing in the transcript is close to the word |
| `verdict` | `ok`, `slip`, `unsure` or `missing`. See [the four verdicts](index.md#the-four-verdicts) |
| `start`, `end` | Seconds in the clip. Both 0 when the word was not found |
| `slip` | Only when the verdict is `slip` |
| `proof` | Only for a slip. `together`: the whole line, or a listen that holds a neighbour too, also wrote the near word. `alone`: only the word cut out alone sounded like it, and a right word said fast can do that too. Ask for the word once more, alone, and blame nobody until then. In a `gentle` language every slip of a line is `alone`: see `state`. **When you send one word and not a line**, no listen has a neighbour, so `together` only says that the listens agree. Native speakers who said one word right got a slip for 3 of 60 words in Kannada and 16 of 60 in Tamil (2 people). Show it as a question |
| `slip.kind` | `retroflex`, `length`, `double`, `aspiration`, `voicing`, `vowel`, `nasal`, `sibilant` or `other` |
| `slip.at` | Which entries of `aksharas` differ, from 0 |
| `slip.tip` | One short sentence: how to fix the sound |
| `slip.meantMeaning`, `slip.heardMeaning` | The meanings, when the heard word is a known near word |
| `aksharas` | The written syllables of the word. `ok` is false where the sound differs |

### Listen

The ear hears the whole clip once, and then short pieces of it. This is one of these listens, with nothing corrected and nothing left out: one that disagrees with the verdict is there too.

| Field | What it is |
|---|---|
| `words` | The words that the piece was cut for, as indexes of `EarReport.words`. The first listen is the whole clip and holds all of them |
| `from`, `to` | The place of the piece in the clip, in seconds |
| `mode` | How Saaras was asked: `transcribe` or `verbatim` |
| `text`, `roman` | What Saaras wrote for the piece, in the script of the language and in Roman letters. An empty `text` without `failed`: it wrote nothing |
| `wrote` | What stands in `text` for each entry of `words`. The same as `EarWord.meant`: the word was written, in any spelling. The same as `EarWord.heard`: the slip was written. `null`: nothing in the text fits the word |
| `failed` | Only there when it is `true`: no answer came, also after a second try. Then there is no `roman` and no `wrote` |

A listen that was never sent, because the clip or the budget had no room for it, is not in the list. The endpoint does not store the texts. They are only in your answer, except for a clip that you send with `fixed=yes`: its whole answer is kept as the table above says.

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
| `budget` | 429 | With the `reason` `closed`: the money for today is used up. `full` says whose: `street` (everybody together) or `you` (your address or your key) | Try again after `retryAfter` seconds |
| `budget` | 429 | With the `reason` `used_up`: the money for all days together is spent. `full` is `ever`, and there is no `retryAfter` | Do not try again. Use [your own Sarvam key](cost-and-speed.md) |
| `key` | 401 | The developer's key is wrong or revoked | Fix the key, or send none |
| `sarvam_key` | 403 | Only with `x-sarvam-key`: Sarvam does not know this key. We never use ours in its place | Fix the key, or send none |
| `sarvam_wallet` | 402 | Only with `x-sarvam-key`: the wallet of this key is empty | Fill it at Sarvam |
| `busy` | 503 | Too many people at the same time | Wait for `retryAfter` seconds, then try again |
| `server` | 500 | Our fault | Try again once |

The JavaScript and Python packages turn all of these into an `EarError` with the same word in `code`. They try `busy`, `server` and network faults again before they give up. With your own key there are three more codes: `key` (missing or wrong), `credit` (the Sarvam wallet is empty) and `timeout`.

## Twelve more languages, without a verdict

Saaras also hears Assamese, Bodo, Dogri, Kashmiri, Konkani, Maithili, Manipuri, Nepali, Sanskrit, Santali, Sindhi and Urdu. `POST /v1/ear` is not for them: with 10 clips of real people for each set, Saaras got between 3 of 100 words wrong (one of the two sets in Urdu) and 53 of 100 (Dogri), so nobody could say whose mistake it was. For these languages `GET /v1/phrases` gives ten phrases each, with `roman` (how to say it in the letters a to z), and `POST /v1/phrases` with `audio`, `lang` and `phrase` (an id) shows what Saaras wrote next to the phrase. Each word is `same`, `else` or `notCompared` (a number in digits, or another script). In all twelve, two spellings of one sound are `same`, so show `heard` too. These sound rules join a few real pairs, for example पूल (bridge) and फूल (flower) in Konkani, or ᱫᱟᱞ (to hit) and ᱫᱟᱹᱞ (lentils) in Santali. Kashmiri vowels are not compared at all. There is no score, and `else` does not mean that the speaker was wrong. Each answer has `measured`, the word error of that language: please show it. No native speaker has checked the phrases or their `roman`. The numbers are from [lab/languages](../../lab/languages/REPORT.md).

## Limits

| Limit | Value |
|---|---|
| Length of a clip | 0.2 to 30 seconds, the most that one Sarvam call takes |
| Size of a clip | 1 MB |
| Length of a line | 60 words and 600 characters |
| Requests | The endpoint has a daily budget in rupees, for each address and for all callers together, and a budget for all days |
| Speech-to-text calls, with your own key | 150 a minute on a new Sarvam account. See [cost and speed](cost-and-speed.md#the-rate-limit) |

The endpoint does not keep the recording or the report. With `fixed=yes` it keeps the report, for a week.
