# The strict ear on real human voices

Measured on 25 December 2026 with the ear of commit `ba11efc` and Sarvam speech-to-text `saaras:v4`.
The recordings are of real people. No native speaker has checked a recording, a word pair or a verdict for us yet.

## Short answer

- **Fair to people, Kannada, clean test:** 126 people whom nobody tuned the ear on read 150 lines, 1200 words. The ear called 17 words a slip that were
  said right: **1.4% of words** (95% interval 0.8 to 2.1). **10.7% of lines** had a false alarm (6.0 to 15.8). "Not sure": 5.4% of words (4.0 to 6.9).
  What this is: adults reading aloud in a quiet room. What it is not: learners, a street, or a phone.
- **Fair to people, Tamil, clean test:** 150 people whom nobody tuned the ear on read 150 lines, 972 words. The ear called 27 words a slip that were
  said right: **2.8% of words** (95% interval 1.7 to 4.0). **15.3% of lines** had a false alarm (10.0 to 21.3). "Not sure": 6.1% of words (4.7 to 7.5).
  What this is: adults reading aloud in a quiet room. What it is not: learners, a street, or a phone.
- **Planted slips in a real voice:** 28 splices in 1 language. The ear caught 12: **43%**. The plain transcript wrote the right word for 12, so it hid **43%** of the slips. These are spliced clips, not learners.
  16 of these splices are pairs that the ear treats as one word by rule, most of them with only the length of the last vowel changed. It cannot catch those. Of the other 12 it caught 12: **100%**.

## Caught and false alarms together (ear `ba11efc`)

| Language | Spliced slips caught | Without the pairs that the ear treats as one word | Slips that plain Saaras hid | False alarms, words said right | 95% interval | Lines with a false alarm | Not sure | Clean test for false alarms? |
|---|---|---|---|---|---|---|---|---|
| Kannada | **43%** (12 of 28) | 12 of 12 | 43% (12) | **1.4%** (17 of 1200) | 0.8 to 2.1 | 10.7% (16 of 150) | 5.4% | yes |

**The limit:** 1 language, 1200 words that people read aloud from a page. The slips are spliced clips, not learners, about 20 to 30 for each language, so a difference between two languages
can be chance. No learner, phone or street was tested, and no native speaker has checked the words.


## Before and after the last change of the ear (`34b6deb` and `ba11efc`)

The change: a word with a known near word (village and lizard) is also heard alone from the start, and a neighbour cannot clear it any more. Same recordings, same day.

| Test | Ear `34b6deb` | Ear `ba11efc` |
|---|---|---|
| Planted slips caught, computer voices | 11 of 24 (**46%**) | 14 of 24 (**58%**) |
| Planted slips caught, Kannada, spliced into real voices | 11 of 28 (**39%**) | 12 of 28 (**43%**) |
| The same without the pairs that the ear treats as one word | 11 of 12 (**92%**) | 12 of 12 (**100%**) |
| False alarms, Kannada, clean test, words | 17 of 1200 (**1.4%**) | 17 of 1200 (**1.4%**) |
| The same, lines | 16 of 150 (**10.7%**) | 16 of 150 (**10.7%**) |
| The same, not sure, words | 65 of 1200 (**5.4%**) | 65 of 1200 (**5.4%**) |
| The same, listens for the set | 1021 | 1036 |
| False alarms, Tamil, clean test, words | 27 of 972 (**2.8%**) | 27 of 972 (**2.8%**) |
| The same, lines | 23 of 150 (**15.3%**) | 23 of 150 (**15.3%**) |
| The same, not sure, words | 59 of 972 (**6.1%**) | 59 of 972 (**6.1%**) |
| The same, listens for the set | 916 | 920 |
| False alarms, Kannada, voices the ear was tuned on, words | 9 of 753 (**1.2%**) | 9 of 753 (**1.2%**) |
| The same, lines | 9 of 150 (**6.0%**) | 9 of 150 (**6.0%**) |
| The same, not sure, words | 36 of 753 (**4.8%**) | 35 of 753 (**4.6%**) |
| False alarms, Tamil, voices the ear was tuned on, words | 3 of 265 (**1.1%**) | 5 of 265 (**1.9%**) |
| The same, lines | 3 of 50 (**6.0%**) | 4 of 50 (**8.0%**) |
| The same, not sure, words | 15 of 265 (**5.7%**) | 13 of 265 (**4.9%**) |

**Read this before you quote it.** The slips with computer voices are the first set of the project. Most of their word pairs stand in the list of known pairs of the new ear, so the higher number there is no
clean proof. And in the clean Kannada set only 11 of 1200 words have a known near word (Tamil: 4 of 972). So these two sets show that nothing else broke. They cannot show what the change costs.
On the Tamil voices the ear was tuned on, 2 more right words were called a slip. In one of them a common word was cut out of fast speech, and its long vowel sounded short.


## Clean sets are kept apart

A test is clean only when nobody chose a rule of the ear with it. Twice on this day we read the answers and made the ear better with them
(Kannada OpenSLR 79, then Tamil OpenSLR 65). That is good for the ear, but those people are then no test any more. So we took new people for both languages, and we keep the
answers, the mistakes and the new line lists of all clean sets **outside this repository**, in a private folder. Here you find totals, tables and kinds of mistake.
`tuned.json` lists what was tuned on, `speakers.json` has the counts of each person with that mark, and `report.json` has a fingerprint of each line list.

## Who was tested

| Language | Set | Licence | Lines used | People used | Who they are | Was the ear tuned on them? |
|---|---|---|---|---|---|---|
| Kannada | [IISc-MILE Kannada, OpenSLR 126, test part](https://www.openslr.org/126/) | CC BY 2.0 | 150 | 126 | People in Karnataka who read sentences in a quiet room with a good USB microphone. Age and sex are not given | no |
| Tamil | [IISc-MILE Tamil, OpenSLR 127, training part](https://www.openslr.org/127/) | CC BY 2.0 | 150 | 150 | People in Tamil Nadu and Karnataka who read sentences aloud. Age and sex are not given | no |
| Kannada | [Google crowdsourced Kannada, OpenSLR 79](https://www.openslr.org/79/) | CC BY-SA 4.0 | 150 | 57 | Volunteers, native speakers, who read sentences aloud | yes |
| Tamil | [Google crowdsourced Tamil, OpenSLR 65](https://www.openslr.org/65/) | CC BY-SA 4.0 | 50 | 50 | Volunteers, native speakers, who read sentences aloud | yes |

## False alarms on correct speech, clean test (ear `ba11efc`)

![False alarms for each language](charts/false-alarms.svg)

| Language | Lines | People | Women / men / not given | Words | Words called a slip | 95% interval | Not sure | 95% interval | Lines with a false alarm | 95% interval | Listens for a line | Rupees for a line |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Kannada | 150 | 126 | 0 / 0 / 150 | 1200 | **1.4%** (17) | 0.8 to 2.1 | 5.4% | 4.0 to 6.9 | 10.7% (16) | 6.0 to 15.8 | 6.9 | 0.15 |
| Tamil | 150 | 150 | 0 / 0 / 150 | 972 | **2.8%** (27) | 1.7 to 4.0 | 6.1% | 4.7 to 7.5 | 15.3% (23) | 10.0 to 21.3 | 6.1 | 0.13 |

A word counts as said right, because the text of the set is taken as the truth. "Not sure" is no accusation: the product asks for the word again. The interval draws
whole speakers again, because the words of one speaker belong together. FLEURS gives no speaker names, so there each clip counts as one speaker.

## False alarms on the people the ear was tuned on (ear `ba11efc`)

**Not a clean test. Do not quote it.** The rules of the ear were chosen with these recordings.

| Language | Lines | People | Women / men / not given | Words | Words called a slip | 95% interval | Not sure | 95% interval | Lines with a false alarm | 95% interval | Listens for a line | Rupees for a line |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Kannada | 150 | 57 | 75 / 75 / 0 | 753 | **1.2%** (9) | 0.5 to 2.1 | 4.6% | 3.2 to 6.3 | 6.0% (9) | 2.4 to 10.5 | 4.9 | 0.10 |
| Tamil | 50 | 50 | 25 / 25 / 0 | 265 | **1.9%** (5) | 0.4 to 3.9 | 4.9% | 2.3 to 7.7 | 8.0% (4) | 2.0 to 16.0 | 5.2 | 0.10 |

## Which slips the false alarms claim (ear `ba11efc`)

"Whole line only" is the ear before it listens closer. "Plain text" is the share of words that a simple text match calls wrong.

| Language | length | double | retroflex | nasal | aspiration | vowel | voicing | other | sibilant | Whole line only | Plain text |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Kannada (clean) | 5 | 7 | 0 | 1 | 2 | 0 | 1 | 0 | 1 | 4.8% | 14.4% |
| Tamil (clean) | 3 | 5 | 9 | 5 | 0 | 2 | 1 | 2 | 0 | 5.9% | 21.2% |
| Kannada (tuned on) | 7 | 1 | 0 | 0 | 1 | 0 | 0 | 0 | 0 | 3.6% | 15.1% |
| Tamil (tuned on) | 1 | 1 | 1 | 1 | 0 | 1 | 0 | 0 | 0 | 3.4% | 16.6% |

## Planted slips in a real voice (ear `ba11efc`)

**These are spliced clips, not learners.** One person reads two lines. Word B is cut out of one line and put in the place of word A in the other line.

![Caught and repaired for each language](charts/planted-slips.svg)

| Language (spliced clips, not learners) | Splices | Speakers | Caught | 95% interval | Not sure | Called right | The plain transcript wrote the right word | 95% interval | It wrote the planted or a third word |
|---|---|---|---|---|---|---|---|---|---|
| Kannada (voices the ear was tuned on) | 28 | 11 | **43%** (12) | 23 to 64 | 0 | 16 | 43% (12) | 23 to 62 | 15 |

**Two kinds of pair.** The ear treats some pairs as one word by rule, for example ಇದು and ಇದೂ, where only the length of the last vowel differs. Speech-to-text writes the
short vowel for both, so blame there would be unfair. These slips stay in the table above and count as misses. Here are the two kinds apart:

| Language (spliced clips, not learners) | Pairs that the ear can tell apart | Caught | 95% interval | The plain transcript wrote the right word | Pairs that the ear treats as one word | Caught | The plain transcript wrote the right word |
|---|---|---|---|---|---|---|---|
| Kannada | 12 | **100%** (12) | 76 to 100 | 8% (1) | 16 | 0 | 11 |

**Listen check.** After the cut, speech-to-text wrote down the joined word alone. A splice is dropped when that text is empty or far from both words
("broken"). The last column uses only the splices where it wrote the planted word, letter for letter. That part is easier for the ear, because the ear uses the same
speech-to-text. Read it as an upper limit.

| Language (spliced clips, not learners) | Made | Dropped, word not found | Dropped, broken | Wrote the planted word | Wrote the replaced word | Wrote another word | Caught, planted word heard alone |
|---|---|---|---|---|---|---|---|
| Kannada | 30 | 2 | 0 | 21 | 7 | 0 | 57% (12 of 21) |

By kind of slip, all languages together (spliced clips, not learners):

| Kind | Splices | Caught | The plain transcript wrote the right word |
|---|---|---|---|
| length | 18 | 11% | 67% |
| nasal | 6 | 100% | 0% |
| voicing | 4 | 100% | 0% |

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
6. **Baseline.** The plain transcript of the whole line, first listen of the ear. It repairs a slip when it writes the word that should be there. We compare letters, not sounds.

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

4270 calls, 8858 seconds of sound, about **90 rupees** at 0.49 rupees a minute. Each call is counted as whole seconds, rounded up.
This holds every call of this folder, also the first Kannada clips that ran on an older recipe and are not in the tables.

| Language | Calls | Seconds | Rupees |
|---|---|---|---|
| Kannada | 2653 | 5552.8 | 55.97 |
| Tamil | 1347 | 2759.3 | 28.25 |
| Telugu | 9 | 38.7 | 0.35 |
| Hindi | 261 | 507.0 | 5.48 |
