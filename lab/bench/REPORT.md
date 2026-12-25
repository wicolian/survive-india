# Does the strict ear hear what speech-to-text hides?

Speech-to-text writes what a speaker meant. The strict ear is a way to use the same speech-to-text so that it writes what
the speaker said. This report says how often that works, how often it is unfair, and what we tried on the way.

Two numbers always belong together:

- **Caught**: of the slips that were really spoken, how many does the ear report as a slip?
- **False alarms**: of the words that were said right, how many does the ear call a slip?

An ear that blames everybody catches all slips. So one number without the other says nothing.

**Read this first.** All voices on this page are computer voices (Bulbul). They are clear, and they plant a slip on purpose
in a known place. For real people, see [lab/human](../human/REPORT.md). No native speaker has checked the word pairs yet.

## The numbers

<!-- numbers: made by measure.py -->
Run on 2026-12-25. Speech to text `saaras:v4`, voices `bulbul:v4-flash`, ear at commit `7819df9`.

| Language | Pairs | Slips spoken | Dropped | Whole line shows it | Strict ear catches it | Not sure | Caught, pairs in the game | Words said right | False alarms, line | False alarms, ear | Not sure | Listens a line |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Kannada | 15 | 28 | 2 | 23 of 28 (82%) | 26 of 28 (93%) | 0.0% | 26 of 26 (100%) | 186 | 1.1% | 0.5% | 2.7% | 5.6 |
| Tamil | 15 | 25 | 5 | 11 of 25 (44%) | 20 of 25 (80%) | 8.0% | 20 of 23 (87%) | 172 | 8.1% | 2.9% | 6.4% | 5.9 |
| Hindi | 15 | 27 | 3 | 18 of 27 (67%) | 23 of 27 (85%) | 11.1% | 23 of 27 (85%) | 254 | 0.0% | 0.4% | 2.4% | 6.1 |
| **All** | 45 | 80 | 10 | 52 of 80 (65%) | 69 of 80 (86%) | 6.2% | 69 of 76 (91%) | 612 | 2.6% | 1.1% | 3.6% | 5.9 |

On the pairs that were not used to choose the recipe: 28 of 35 (80%) caught, 17 of 35 (49%) by the whole line, 1.7% false alarms on 300 words.

| Kind of slip | Whole line shows it | Strict ear catches it |
|---|---|---|
| retroflex | 21 of 38 | 35 of 38 |
| length | 21 of 29 | 26 of 29 |
| vowel | 8 of 11 | 6 of 11 |
| double | 2 of 2 | 2 of 2 |
<!-- end of numbers -->

**The ear knows these pairs.** Its list of known near words is made from the same `content/pairs` files as this test, and a word on
the list gets a closer listen. The game asks for the same pairs, so the table says what a player gets. For a slip that is not on the
list, expect less. We ran Kannada and Tamil again with the ear from before the list (`34b6deb`):

| Kannada and Tamil together | Caught | False alarms |
|---|---|---|
| With the list (`6fee564`) | 46 of 53 (87%) | 6 of 358 words (1.7%) |
| Before the list (`34b6deb`) | 41 of 53 (77%) | 5 of 358 words (1.4%) |

How to read the table:

- **Dropped**: the voice did not say the planted word, as far as five separate listens can tell. These clips do not count.
- **Whole line shows it**: a tutor that only reads the transcript of the line sees this many slips.
- **Pairs in the game**: the game asks a player only for pairs that the ear can tell apart, with near words that the sound
  rules allow. `content/tools/ask-ear.mjs` makes that choice from the rules, not from these results.
- **Not sure**: the ear says `unsure`. An app must not blame the speaker then.
- The check of "really spoken" uses the same speech-to-text as the ear. So "caught" means: of the slips that this
  speech-to-text can hear at all.

## How we found the recipe

### 1. Which way to listen to one word?

20 clips with the word said right and 20 with a slip in it (Kannada, two voices). Each clip was heard in 17 ways. "Clean"
is the share of right words that came back as the same sound.

| Way to listen | Slip caught | Clean |
|---|---|---|
| The whole line | 70% | 100% |
| The whole line, `verbatim` | 70% | 100% |
| The word cut out, 0.25 s of silence around it | 90% | 90% to 100% |
| The word cut out, no silence around it | 90% | 80% |
| The word cut out, `transcribe` | 95% | 85% |
| The word cut out, slowed to 80% | 90% | 100% |
| The word cut out, the meant word as a key term | 45% | 100% |
| The word cut out, the near words as key terms | 80% | 85% |
| The word cut out, meant and near words as key terms | 65% | 95% |
| The word cut out, no language given | 75% | 95% |
| **The word with its neighbour** | **95%** | **100%** |

What we learned:

- **Sense hides the slip.** Take the sentence away, and the same model writes what it hears.
- **Key terms make it worse.** Speech-to-text then hears the word that you hope for. We do not use them.
- **Silence at the edges matters.** Without it, right words come back wrong.
- **Two words are better than one.** One word alone is short, and its edges are rough. A whole line has too much sense.

### 2. How many listens must agree?

One close listen catches much, and blames too much. So listens vote. The first rule needed two that agree. On recordings of
real people that was not fair, so now three must agree, and the change must be one that learners make. This cost about 6
in 100 catches, and we think that is a good trade: a teacher who corrects a right word is worse than one who misses a wrong
word.

### 3. How few listens are enough?

Each listen costs money, and an account may only send so many in a minute. `fewer.py` tries smaller plans on stored answers:

| Plan | Slips caught | False alarms, real people (words) | Calls for a 5-word line |
|---|---|---|---|
| Each word with both neighbours, then two more for a word in doubt | 52 of 59 | 9 of 753 | 6.1 |
| **Each word with one neighbour, then two more for a word in doubt** | **51 of 59** | **9 of 753** | **4.9** |
| Each word with both neighbours, then one more | 47 of 59 | 7 of 753 | 5.5 |
| Each word with one neighbour, then one more | 43 of 59 | 7 of 753 | 4.4 |

We shipped the second. Then a clip on our own test server showed a hole in it. In the auto ride of the game, 6 words are planted slips. With
two words in one listen, "our lizard" still came back as "our village". `narrow.py` measured it, with 4 voices for each slip:

| Plan | Slips of the auto ride caught | Right words blamed | Not sure | Calls for a 5-word line, right / with a slip |
|---|---|---|---|---|
| Pairs only (`34b6deb`) | 16 of 24 | 0 of 224 | 28 | 4 / 6 |
| **Pairs, and each word with a known near word alone (`84f7cf2`)** | **21 of 24** | **0 of 224** | **16** | **6.2 / 8.5 in this ride** |

Now the ear ships the second row of this table. In a line without known near words nothing changes. On the real people that we
tuned on it is still 9 of 753 words. The first row is worked out from stored listens.

The 753 words of real people here (Kannada, 57 speakers) are the ones that we tuned on, so they are not a
test. They only compare plans.

## What we tried and left out

| Idea | Why not |
|---|---|
| Key terms with the near words | It guesses. See the table above |
| A phone recogniser on our own computer, as an outside judge | On 8 clips, it liked the planted word better in 2 of the 4 that were said right |
| Call "another word" a slip when it is a bit far from the meant word | About 10 more false alarms on real people. Now the word must be very different, and three listens must agree |
| No listen may take the side of the speaker, also in short words | In Tamil it removes 2 false alarms of 198 words and loses 4 catches of 28. In Kannada it only loses |
| Judge the last short vowel in the southern languages | Native speakers vary there, and so does speech-to-text |

## Limits

- **Tamil l sounds.** Most errors in Tamil are between ல, ள and ழ, both misses and false alarms. In a line like "there is a
  பல்லி on the wall", all close listens write பள்ளி. We do not know if the voice or the speech-to-text mixes them.
- Computer voices are clear and say each word with care. Do not take these numbers as numbers for a noisy street.
- The word pairs come from a language model. A native speaker must check them.
- A slip that the speech-to-text never writes cannot be caught by any vote.
