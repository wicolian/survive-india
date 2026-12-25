# The strict ear on real human voices

Measured on 25 December 2026 with the ear of commit `b6e6950` and Sarvam speech-to-text `saaras:v4`.
The recordings are of real people. No native speaker has checked a recording, a word pair or a verdict for us yet.

## Short answer


## Clean sets are kept apart

A test is clean only when nobody chose a rule of the ear with it. Twice on this day we read the answers and made the ear better with them
(Kannada OpenSLR 79, then Tamil OpenSLR 65). That is good for the ear, but those people are then no test any more. So we took new people for both languages, and we keep the
answers, the mistakes and the new line lists of all clean sets **outside this repository**, in a private folder. Here you find totals, tables and kinds of mistake.
`tuned.json` lists what was tuned on, `speakers.json` has the counts of each person with that mark, and `report.json` has a fingerprint of each line list.

## Who was tested

| Language | Set | Licence | Lines used | People used | Who they are | Was the ear tuned on them? |
|---|---|---|---|---|---|---|
| Kannada | [Google crowdsourced Kannada, OpenSLR 79](https://www.openslr.org/79/) | CC BY-SA 4.0 | 150 | 57 | Volunteers, native speakers, who read sentences aloud | yes |
| Tamil | [Google crowdsourced Tamil, OpenSLR 65](https://www.openslr.org/65/) | CC BY-SA 4.0 | 50 | 50 | Volunteers, native speakers, who read sentences aloud | yes |

## False alarms on correct speech, clean test (ear `b6e6950`)

![False alarms for each language](charts/false-alarms.svg)

| Language | Lines | People | Women / men / not given | Words | Words called a slip | 95% interval | Not sure | 95% interval | Lines with a false alarm | 95% interval | Listens for a line | Rupees for a line |
|---|---|---|---|---|---|---|---|---|---|---|---|---|

A word counts as said right, because the text of the set is taken as the truth. "Not sure" is no accusation: the product asks for the word again. The interval draws
whole speakers again, because the words of one speaker belong together. FLEURS gives no speaker names, so there each clip counts as one speaker.

## False alarms on the people the ear was tuned on (ear `b6e6950`)

**Not a clean test. Do not quote it.** The rules of the ear were chosen with these recordings.

| Language | Lines | People | Women / men / not given | Words | Words called a slip | 95% interval | Not sure | 95% interval | Lines with a false alarm | 95% interval | Listens for a line | Rupees for a line |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Kannada | 150 | 57 | 75 / 75 / 0 | 753 | **1.2%** (9) | 0.5 to 2.1 | 4.8% | 3.1 to 6.6 | 6.0% (9) | 2.4 to 10.5 | 6.0 | 0.13 |
| Tamil | 50 | 50 | 25 / 25 / 0 | 265 | **1.1%** (3) | 0.0 to 2.4 | 7.9% | 5.0 to 11.1 | 6.0% (3) | 0.0 to 14.0 | 6.9 | 0.14 |

## Which slips the false alarms claim (ear `b6e6950`)

"Whole line only" is the ear before it listens closer. "Plain text" is the share of words that a simple text match calls wrong.

| Language | length | double | vowel | aspiration | retroflex | Whole line only | Plain text |
|---|---|---|---|---|---|---|---|
| Kannada (tuned on) | 7 | 1 | 0 | 1 | 0 | 3.6% | 15.1% |
| Tamil (tuned on) | 0 | 1 | 1 | 0 | 1 | 3.4% | 16.6% |

## Method

1. **Recordings.** Open sets that need no login: OpenSLR 126, 127, 79, 65, 66, 63, 64, 78 and 37, Common Voice, FLEURS, ReadNet. `ATTRIBUTION.md` has each licence and citation.
   No recording is in this repository.
2. **Choice of clips.** `sample.py` chooses by rule before any listen: 3 to 7 words (Kannada 3 to 12), 1.5 to 6.5 seconds, speakers and sexes take turns,
   lines with a word of a near-word pair first. The ids are in `clips/`. The clean Kannada and Tamil sets come from `mile.py`: it goes through the archive in its
   own order and takes the first line of each new speaker with 3 to 12 words and 1.5 to 6.5 seconds, until it has 150.
3. **The ear.** The same loop as the product, through the `ear_jsonl` example of `crates/ear`: the whole line once with word times, then each word with its
   neighbour, then the words in doubt alone. Each cut gets 0.25 seconds of silence at both ends, as in the server.
4. **False alarm.** The text of the set is taken as the truth. Every word that the ear calls a slip is a false alarm.
5. **Planted slips.** `plan_splices.py` finds two lines of one speaker that hold the two words of a near pair (`content/pairs` or `mined-pairs/`).
   `splice.py` cuts at the word times, moves each cut to the quietest 10 ms close by and to a zero crossing, and joins with an 8 ms crossfade.
   Pairs that are two spellings of one word are left out (`variants.json`, chosen by a model before the results). The ear has no say in the plan: a pair that the
   ear treats as one word stays in the test and counts as a miss. The plan is in `splice-plan/`.
6. **Baseline.** The plain transcript of the whole line. It forgives a slip when it writes the word that should be there.

## Limits

- These people read aloud in quiet places, and most are native speakers. Players are learners on a phone in a street. We have no number for them.
- The text of a set can be wrong, and a reader can slip. We did not check by hand, so the false alarm rate can be a little too high.
- Many false alarms are two spellings of one word, or the more common form that speech-to-text likes.
- The Kannada and Tamil splices use the voices of people the ear was tuned on. The slips themselves were never shown to the ear's builder.
- In the Tamil MILE set, two number pairs stand under two different prefixes. So 150 speaker codes can be 148 people.
- A splice has the wrong word in a real voice, but the melody of the sentence does not fit, and the seams can help or hurt the ear.
- Common Voice sentences and voices may be in the training data of a speech-to-text model. We cannot check that.
- Punjabi and Odia come mostly from Common Voice with few women, and from FLEURS with no speaker names. OpenSLR 64 (Marathi) has women only, so the
  Marathi men come from Common Voice.

## Run it again

From the sound, all of it. It streams about 4 GB, keeps about 0.4 GB, needs a Sarvam key and costs about what the table above says:

```
cd lab/human && ./build_ear.sh $(cat EAR_VERSION) && export SARVAM_API_KEY=...
./run.sh mile.py kn ta && ./run_all.sh && ./run.sh readnet.py && python3 report.py
```

The answers of the clean sets go into the private folder (`HUMAN_CLEAN_DIR`), and `report.py` writes the totals here. The tables alone, with no key and no money:

```
lab/human/build_ear.sh $(cat lab/human/EAR_VERSION) && python3 lab/human/report.py
```

The repository has the answers of the tuned sets only. For the clean sets this second command takes the recorded totals of `report.json`, and it says so.

Your own voice: read the lines of `record.md`, then `./run.sh score_recordings.py path/to/folder`.

## Cost

2286 calls, 4742 seconds of sound, about **48 rupees** at 0.49 rupees a minute. Each call is counted as whole seconds, rounded up.
This holds every call of this folder, also the first Kannada clips that ran on an older recipe and are not in the tables.

| Language | Calls | Seconds | Rupees |
|---|---|---|---|
| Kannada | 1589 | 3379.2 | 34.0 |
| Tamil | 436 | 856.2 | 8.84 |
| Hindi | 261 | 507.0 | 5.48 |
