# The bench

Does the strict ear hear slips that speech-to-text hides, and does it stay fair to people who say the line right? These
scripts measure it on real speech-to-text. The results are in [REPORT.md](REPORT.md) and [report.json](report.json).

## Run it

```
export SARVAM_API_KEY=...
cargo build --release -p strict-ear --example ear_jsonl      # EAR_BIN names another place for the program
python3 measure.py --write                                   # all languages, writes report.json
```

Python needs `numpy` and `requests`. `sox` is needed for the noise and phone tests. Every answer is kept in `cache/`
(not in git), so a second run is free. `BENCH_CAP_RUPEES` stops the spend, 260 by default.

## What one test is

`content/pairs` holds pairs of near words, each in its own line: "our **village** is far", "a **lizard** is on the wall".

1. A Bulbul voice reads the line as it is written. Every word is right. A `slip` here is a **false alarm**.
2. The same voice reads the line with the near word in the place of the right one. The ear is told only the right line.
   A `slip` on that word is a **catch**.
3. A voice can fail to say the planted word. So the word is cut out and heard alone in five ways. If no listen writes the
   planted word, the clip is **dropped**. Dropped clips are counted in the report.

This check uses the same speech-to-text as the ear. So the catch rate means: of the slips that speech-to-text can hear at
all, how many does the ear report?

## Files

| File | What it does |
|---|---|
| `measure.py` | The bench. Runs `plan`, `next` and `report` as the product does |
| `stress.py` | Lines said right, made worse: street noise, a phone line, a cut end, one word, English words, names, prices |
| `replay.py` | Runs the ear again over stored answers of the real people that we tune on (Kannada, OpenSLR 79). No network |
| `same.py` | Do two builds of the ear give the same answer to every request that a run kept? No network |
| `text_rules.py` | The twelve later languages, on text only: do their sound rules know how speech-to-text spells? No network |
| `questions.py` | How many questions a line gets when each slip is a question first. No network |
| `ROUNDS.md` | The tuning rounds, one language at a time: what was tried, kept and left |
| `fewer.py` | Smaller plans, on stored answers: what is lost when the ear listens less? |
| `narrow.py` | Slips that the word next to them hides: which listens find them, and at what price? |
| `free.py` | Free speech, where nobody knows the line: which cuts of a known word, and which rule? The answer is in [FREE.md](FREE.md) |
| `known.py` | Makes the list of known near words in `crates/ear/src/known.txt` from `content/`. `--check` says if the list is old |
| `guard.py` | A trial, not in the ear: can one more listen, with an edge of each neighbour, save a right word from a false alarm? |
| `accents.py` | Foreign voices read the lines. How often does the ear blame them? |
| `tune.py`, `explore.py`, `study.py`, `show.py` | How the recipe was chosen: many ways to listen to one word |
| `digits.py` | Does the voice say a price right when the text holds digits? Writes [DIGITS.md](DIGITS.md) |
| `say_numbers.py` | How speech-to-text writes spoken numbers |
| `judge.py` | An outside judge, a phone recogniser that runs on the laptop |
| `ear.py`, `sarvam.py`, `voices.py` | The pipe to the crate, the cached client, the voices |

## The shape of report.json

Fields can be added. None is renamed or removed while `shape` is 1. A rate is a share from 0 to 1, or `null` when
there was nothing to count.

| Field | What it says |
|---|---|
| `shape` | 1 |
| `made` | The day of the run |
| `speechToText`, `voicesFrom` | The models |
| `ear` | The commit of the ear that was measured |
| `checkedByNativeSpeaker` | `false` until a native speaker has checked the pairs |
| `languages[]` | One entry for each language, with `lang` and `name` |
| `all` | The same numbers for all languages together |

In each entry:

| Field | What it says |
|---|---|
| `pairs`, `voices` | Pairs and voices used |
| `planted` | Clips made with a near word in the line |
| `dropped` | Planted clips where no listen could hear the near word. They do not count |
| `spoken` | `planted` minus `dropped` |
| `caughtByLine` | Share of `spoken` that the whole-line transcript shows |
| `caughtByEar` | Share of `spoken` that the strict ear calls a slip |
| `unsureOnSlips` | Share of `spoken` where the ear says "not sure" |
| `spokenInGame`, `caughtInGame` | The same count and share, only for the pairs that the game uses (`"ear": true` in `content/pairs`) |
| `wordsSaidRight` | Words that were said right, in all clips |
| `falseAlarmsByLine`, `falseAlarmsByEar` | Share of those words that were called a slip |
| `unsureOnRight`, `missingOnRight` | Share of those words called "not sure" or "missing" |
| `listensPerLine` | Speech-to-text calls for one line, on average |
