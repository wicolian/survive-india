## Method

1. **Recordings.** Open sets that need no login: OpenSLR 126, 127, 79, 65, 66, 63, 64, 78 and 37, Common Voice, FLEURS, ReadNet. `ATTRIBUTION.md` has each licence and citation.
   No recording is in this repository.
2. **Choice of clips.** `sample.py` chooses by rule before any listen: 3 to 7 words (Kannada 3 to 12), 1.5 to 6.5 seconds, speakers and sexes take turns,
   lines with a word of a near-word pair first. The ids are in `clips/`. The clean Kannada and Tamil sets come from `mile.py`: it goes through the archive in its
   own order and takes the first line of each new speaker with 3 to 12 words and 1.5 to 6.5 seconds, until it has 150. `known.py` takes other lines from the same
   archives, only lines with a word from the ear's list of known pairs, to measure what the listen to such a word alone costs.
3. **The ear.** The same loop as the product, through the `ear_jsonl` example of `crates/ear`: the whole line once with word times, then each word with its
   neighbour, then the words in doubt alone. Since ear `ba11efc` a word with a known near word is also heard alone from the start. Each cut gets 0.25 seconds of silence at both ends, as in the server.
4. **False alarm.** The text of the set is taken as the truth. Every word that the ear calls a slip is a false alarm. Since ear `6fee564` a slip says its proof. "Together" is blame at once.
   "Alone" is a question: the game asks for the word once more. We always give both numbers.
5. **Planted slips.** `plan_splices.py` finds two lines of one speaker that hold the two words of a near pair (`content/pairs` or `mined-pairs/`).
   `splice.py` cuts at the word times, moves each cut to the quietest 10 ms close by and to a zero crossing, and joins with an 8 ms crossfade.
   Pairs that are two spellings of one word are left out (`variants.json`, chosen by a model before the results). The ear has no say in the plan: a pair that the
   ear treats as one word stays in the test and counts as a miss. The plan is in `splice-plan/`.
6. **Tuning sets.** `tune/` has 100 right lines for each language, and slips where one person has both words of a pair. `tune.py` makes them from people who are
   not in the test, with sentences that are not in the test, and stops if a test person is in the list. `measure.py` leaves those people out when a test grows.
   The builder of the ear may read all of `tune/`. The word-by-word answers of the tests stay in a private folder, and the builder gets the totals only.
   The line lists of the tests are public in `clips/`, so this part is a promise and not a lock. Tamil, Telugu and Malayalam are tuned on Common Voice and
   tested on OpenSLR: the ids cannot be compared. The Gujarati tuning set is FLEURS, which gives no names.
7. **Two lines with no text.** Two Hindi lines of the test are about sex and rape. The public list keeps their ids and leaves the text out; `sample.py` gets it from the set.
8. **Baseline.** The plain transcript of the whole line, first listen of the ear. It repairs a slip when it writes the word that should be there. We compare letters, not sounds.

## How often we looked at the tests

Each look at a test tells the builder of the ear a little about it. If we choose between builds by the test, it is not a clean test any more. So the rule is:
a trial build of the ear gets a free count on the kept listens of the tests (`trial.py`) only to see cost and harm, never to choose between builds, and at most two
counts for each language for each branch. The builder gets counts, and no word and no line.

| Date | Build | What for | Languages | What it showed |
|---|---|---|---|---|
| 25 Dec 2026 | `34b6deb`, `ba11efc`, `84f7cf2`, `6fee564`, `7819df9` | The five versions of the ear while the clean Kannada and Tamil tests already existed. Before the rule. The builder saw the totals after each one | Kannada, Tamil | The section on the changes of the ear in `REPORT.md` |
| 25 and 26 Dec 2026 | `7819df9` | The first result of each language | All others | One look at each. The table at the top of `REPORT.md` |
| 26 Dec 2026 | branch `ear-hindi`, trial file sha256 `cd80b630aa47b5bf`, count 1. This file was a trial of the branch and is not commit `f4c4aae`: the two answer differently for a few small words such as तो and दो, so these are not counts of that commit | Cost and harm of new Hindi rules | All that had listens: Kannada, Tamil, Telugu, Malayalam, Marathi, Gujarati, Bengali, Hindi, Punjabi | Hindi only: 1 of 220 right words goes from "not sure" to "asked", 3 are open and need 6 new listens, no change on 22 planted slips |
| 26 Dec 2026 | `7819df9`, no new build | Cost and harm of a new rule in the game, not in the ear: ask once more for a word that ends "not sure" when the heard word is its known near word (`notsure.py`) | All 10 | 235 right words have a near word on the ear's list, 13 end "not sure", 2 of them (both Tamil) with the near word as the heard word. Of 157 planted slips, 29 end "not sure", 16 with the planted word as the heard word, but only 1 of these pairs is on the ear's list |
| 26 Dec 2026 | branch `ear-game-pairs`, trial file sha256 `fb0d8685d7009956`, count 1. The base of the branch, `cd80b630aa47b5bf`, was run again beside it, only to tell the old Hindi changes apart | Cost and harm of 552 known word pairs in place of 377 (`trial.py`) | All 10, and the hard-word sets of Kannada and Tamil | No right word changes in any language. 3 of 20 planted Telugu slips go from "not sure" to caught. The new pairs touch 64 of these right words. No new listen is needed: the ear asks for the extra listen only when the two words are one small sound apart |
| 26 Dec 2026 | `7819df9`, no new build | How much harm comes from letters that Unicode can store in two ways (`forms.py`) | All 10 | Bengali only: 5 of the 21 "not sure" words. With one form everywhere, 4 become right and 1 needs a new listen. Blamed words do not change |
| 26 Dec 2026 | branch `ear-bengali`, trial file sha256 `ecefa988ee04eebf`, count 1 | Cost and harm of reading a Bengali letter the same in its two stored forms (`trial.py`) | All 10, and the hard-word sets of Kannada and Tamil | Bengali only: 4 of 228 right words go from "not sure" to right, and 6 are open (4 were right, 2 were "not sure"). Then we bought the missing listens (3 were enough, `open_words.py`): the 4 stay right, the 2 stay "not sure". Final: 208 right, 17 "not sure". Blamed stays 2, asked stays 1, no change on 20 planted slips |
| 26 Dec 2026 | The trial files of `ear-bengali` and `ear-game-pairs` again, still count 1 | The same counts, when the Bengali test grew from 228 to 503 right words | Bengali | `ear-bengali`: "not sure" goes from 47 to 40, blamed stays 2. `ear-game-pairs`: no change |
| 26 Dec 2026 | `1e2964f`, the ear after the merges of `ear-bengali`, `ear-hindi`, `ear-game-pairs` and the eight more languages | The new state of the product. Not a look for choosing: the merges were decided before (`rescore.py`, the same recordings, 6 new listens) | All 10, and the hard-word and one-word sets | No right word is blamed that `7819df9` did not blame. Bengali: 7 words go from "not sure" to right. Hindi: 2 blamed words are now asked, 1 "not sure" word is asked, 2 right words are now "not sure". 3 of 20 planted Telugu slips go from "not sure" to caught. All else is the same |
| 26 Dec 2026 | branch `ear-split`, trial file sha256 `6d20d7643412a465`, count 1 | Cost and harm of one new rule (`trial.py`): when only two listens wrote the right word, and as many wrote one and the same likely slip, the word is "not sure" and does not pass as right. The rule comes from one real try on the live site: "halli" (lizard) for "haLLi" (village) had passed | All 10, and the hard-word sets of Kannada and Tamil | No change in blamed or asked words, in any set. Right words that go from right to "not sure": 5 of 1200 in the clean Kannada set, 1 of 972 in the clean Tamil set, 1 of 753 Kannada words of the tuning people, 1 of 57 Kannada hard words, none in the other sets. Planted slips that passed as right and are now "not sure": 1 of 17 Marathi, 1 of 20 Bengali. No new listen |
| 26 Dec 2026 | `abdb92c`, the ear with that rule | The new state of the product. Not a look for choosing (`rescore.py`, the same recordings, 0 new listens) | All 10, and the hard-word and one-word sets | The same counts as the trial. The one-word sets do not change |
| 27 Dec 2026 | The ear of free speech in the ride, not this ear | Questions on right words, for the last few rules of `lab/bench/free.py` | Kannada hard words (49 clips), Bengali (6 clips) | The same count for every rule: 0 in Kannada, 1 in Bengali. The rule had to stay at 2% or less, and the choice between the rules came from other clips |

## Limits

- These people read aloud in quiet places, and most are native speakers. Players are learners on a phone in a street. We have no number for them.
- The text of a set can be wrong, and a reader can slip. We did not check by hand, so the false alarm rate can be a little too high.
- Many false alarms are two spellings of one word, or the more common form that speech-to-text likes.
- The Kannada and Tamil splices use the voices of people the ear was tuned on. The slips themselves were never shown to the ear's builder.
- In the Tamil MILE set, two number pairs stand under two different prefixes. So 150 speaker codes can be 148 people.
- A splice has the wrong word in a real voice, but the melody of the sentence does not fit, and the seams can help or hurt the ear.
- Common Voice sentences and voices may be in the training data of a speech-to-text model. We cannot check that.
- Nobody of us checked the text of the Common Voice lines of the Punjabi test. Two volunteers voted for each line, and that is all. So some of the wrong
  blames there can be mistakes in the text or by the reader, and we cannot say how many.
- Punjabi and Odia come mostly from Common Voice with few women, and from FLEURS with no speaker names. OpenSLR 64 (Marathi) has women only, so the
  Marathi men come from Common Voice.

## Run it again

From the sound, all of it. It streams about 4 GB, keeps about 0.4 GB, needs a Sarvam key and costs about what the table above says:

```
cd lab/human && ./build_ear.sh $(cat EAR_VERSION) && export SARVAM_API_KEY=...
./run.sh mile.py kn ta && ./run_all.sh && ./run.sh readnet.py && python3 report.py
```

The answers of the clean sets go into the private folder (`HUMAN_CLEAN_DIR`), and `report.py` writes the totals here. The test on words with a known near word:

```
for v in 34b6deb ba11efc 84f7cf2 6fee564; do ./build_ear.sh $v; done && ./run.sh known.py pick kn ta
for v in 34b6deb ba11efc 84f7cf2 6fee564; do EAR_BIN=$PWD/cache/bin/ear-$v ./run.sh known.py run kn ta; done
```

The tables alone, with no key and no money:

```
lab/human/build_ear.sh $(cat lab/human/EAR_VERSION) && python3 lab/human/report.py
```

The repository has the answers of the tuned sets only. For the clean sets this second command takes the recorded totals of `report.json`, and it says so.

Your own voice: read the lines of `record.md`, then `./run.sh score_recordings.py path/to/folder`.
