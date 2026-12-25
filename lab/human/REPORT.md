# The strict ear on real human voices

Measured on 25 December 2026 with the ear of commit `af1e811` and Sarvam speech-to-text `saaras:v4`.
All other numbers in this repository come from computer voices. These come from people.
No native speaker has checked a recording, a word pair or a verdict yet.

## Short answer

- **Words said right:** 753 words in 150 recordings, 1 language. The ear called 56 of them a slip: **7.4%**.
  Each one is a false alarm, unless the speaker or the text of the set was wrong. We did not remove any.
- **Planted slips:** 19 splices in 1 languages. The ear caught 16: **84.2%**. The plain transcript of the whole line wrote the right word
  for 5 of them, so it forgave **26.3%**. These are spliced clips, not learners.

## False alarms on real, correct speech (ear `af1e811`)

![False alarms for each language](charts/false-alarms.svg)

| Language | Clips | Speakers | Female / male / not given | Words | False alarms | Rate | 95% interval | Not sure | Not heard | Clips with a false alarm |
|---|---|---|---|---|---|---|---|---|---|---|
| Kannada | 150 | 57 | 75 / 75 / 0 | 753 | 56 | **7.4%** | 5.7 to 9.3 | 2.5% | 0.1% | 33% |

"Not sure" is no accusation: the product asks the player to say the word again. The interval draws whole speakers again, because the words
of one speaker belong together. FLEURS gives no speaker names, so there each clip counts as one speaker.

What kind of slip the false alarms claim, and what each step does. "Whole line only" is the ear before it listens closer. "Plain text" is the
share of words that a simple text match calls wrong.

| Language | length | vowel | other | double | aspiration | nasal | sibilant | retroflex | Whole line only | Plain text |
|---|---|---|---|---|---|---|---|---|---|---|
| Kannada | 23 | 12 | 8 | 8 | 2 | 1 | 1 | 1 | 5.0% | 15.1% |

Rate for each sex. The groups are small, so a difference here proves nothing.

| Language | Female | Male |
|---|---|---|
| Kannada | 7.4% | 7.4% |

## Planted slips in a real voice (ear `af1e811`)

**These are spliced clips, not learners.** One person reads two lines. Word B is cut out of one line and put in the place of word A in the other line.

![Caught and forgiven for each language](charts/planted-slips.svg)

| Language (spliced clips, not learners) | Splices | Speakers | Caught | 95% interval | Not sure | Passed as right | Forgiven by the plain transcript | 95% interval |
|---|---|---|---|---|---|---|---|---|
| Kannada | 19 | 10 | **84%** (16) | 70 to 100 | 0 | 3 | 26% (5) | 6 to 47 |

**Listen check.** After the cut, speech-to-text wrote down the joined word alone. A splice is dropped when that text is empty or far from both words
("broken"). The last two columns use only the splices where it wrote the planted word. That part is easier for the ear, because the ear uses the same
speech-to-text. Read it as an upper limit.

| Language (spliced clips, not learners) | Made | Dropped, word not found | Dropped, broken | Wrote the planted word | Wrote the replaced word | Wrote another word | Caught, planted word heard alone | Forgiven, the same part |
|---|---|---|---|---|---|---|---|---|
| Kannada | 24 | 4 | 1 | 17 | 2 | 0 | 94% (16 of 17) | 18% |

By kind of slip, all languages together (spliced clips, not learners):

| Kind | Splices | Caught | Forgiven by the plain transcript |
|---|---|---|---|
| length | 8 | 62% | 62% |
| nasal | 6 | 100% | 0% |
| voicing | 5 | 100% | 0% |

## Method

1. **Recordings.** Open sets that need no login: OpenSLR 79, 65, 66, 63, 64, 78 and 37, Common Voice, FLEURS. `ATTRIBUTION.md` has each licence and citation.
   No recording is in this repository.
2. **Choice of clips.** `sample.py` chooses by rule before any listen: 3 to 7 words (Kannada 3 to 12), 1.5 to 6.5 seconds, speakers and sexes take turns,
   lines with a word of a near-word pair first. The ids are in `clips/`.
3. **The ear.** The same loop as the product, through the `ear_jsonl` example of `crates/ear`: the whole line once with word times, then each word with its
   neighbour, then the words in doubt alone. Each cut gets 0.25 seconds of silence at both ends, as in the server.
4. **False alarm.** The text of the set is taken as the truth. Every word that the ear calls a slip is a false alarm.
5. **Planted slips.** `plan_splices.py` finds two lines of one speaker that hold the two words of a near pair (`content/pairs` or `mined-pairs/`).
   `splice.py` cuts at the word times, moves each cut to the quietest 10 ms close by and to a zero crossing, and joins with an 8 ms crossfade.
   Pairs that are two spellings of one word are left out (`variants.json`, chosen by a model before the results).
6. **Baseline.** The plain transcript of the whole line. It forgives a slip when it writes the word that should be there.

## Limits

- These people read aloud in quiet places, and most are native speakers. Players are learners on a phone in a street. We have no number for them.
- The text of a set can be wrong, and a reader can slip. We did not check by hand, so the false alarm rate can be a little too high.
- Many false alarms are two spellings of one word, or the more common form that speech-to-text likes. `FINDINGS.md` lists each one.
- A splice has the wrong word in a real voice, but the melody of the sentence does not fit, and the seams can help or hurt the ear.
- Common Voice sentences and voices may be in the training data of a speech-to-text model. We cannot check that.
- Punjabi and Odia come mostly from Common Voice with few women, and from FLEURS with no speaker names. OpenSLR 64 (Marathi) has women only, so the
  Marathi men come from Common Voice.

## Run it again

The tables, from the stored answers. No key, no money, about a minute:

```
lab/human/build_ear.sh $(cat lab/human/EAR_VERSION) && python3 lab/human/report.py
```

From the sound. It downloads about 1 GB and needs a Sarvam key:

```
cd lab/human && SARVAM_API_KEY=... ./run_all.sh
```

Your own voice: read the lines of `record.md`, then `./run.sh score_recordings.py path/to/folder`.

## Cost

1509 calls, 3244 seconds of sound, about **33 rupees** at 0.49 rupees a minute. Each call is counted as whole seconds, rounded up.
This holds every call of this folder, also the first Kannada clips that ran on an older recipe and are not in the tables.

| Language | Calls | Seconds | Rupees |
|---|---|---|---|
| Kannada | 1179 | 2554.6 | 25.64 |
| Tamil | 214 | 454.3 | 4.63 |
| Hindi | 116 | 235.2 | 2.52 |
