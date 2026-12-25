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
Run on 2026-12-26. Speech to text `saaras:v4`, voices `bulbul:v4-flash`, ear at commit `7819df9`.

| Language | Pairs | Slips spoken | Dropped | Whole line shows it | Strict ear catches it | Not sure | Caught, pairs in the game | Words said right | False alarms, line | False alarms, ear | Not sure | Listens a line |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Kannada | 15 | 28 | 2 | 23 of 28 (82%) | 26 of 28 (93%) | 0.0% | 26 of 26 (100%) | 186 | 1.1% | 0.5% | 2.7% | 5.6 |
| Tamil | 15 | 25 | 5 | 11 of 25 (44%) | 20 of 25 (80%) | 8.0% | 20 of 23 (87%) | 172 | 8.1% | 2.9% | 6.4% | 5.9 |
| Hindi | 15 | 27 | 3 | 18 of 27 (67%) | 23 of 27 (85%) | 11.1% | 23 of 27 (85%) | 254 | 0.0% | 0.4% | 2.4% | 6.1 |
| Telugu | 15 | 27 | 3 | 25 of 27 (93%) | 18 of 27 (67%) | 29.6% | 18 of 19 (95%) | 188 | 0.0% | 0.0% | 1.1% | 5.2 |
| Malayalam | 15 | 30 | 0 | 27 of 30 (90%) | 17 of 30 (57%) | 33.3% | 17 of 20 (85%) | 186 | 2.7% | 1.6% | 1.6% | 5.2 |
| Marathi | 15 | 28 | 2 | 21 of 28 (75%) | 23 of 28 (82%) | 10.7% | 23 of 28 (82%) | 188 | 1.1% | 1.1% | 4.8% | 5.5 |
| Bengali | 15 | 24 | 5 | 14 of 24 (58%) | 17 of 24 (71%) | 4.2% | 17 of 24 (71%) | 201 | 2.0% | 2.5% | 3.5% | 5.7 |
| Gujarati | 15 | 28 | 2 | 23 of 28 (82%) | 21 of 28 (75%) | 25.0% | 21 of 22 (95%) | 212 | 0.5% | 0.5% | 1.9% | 5.2 |
| Punjabi | 15 | 29 | 1 | 23 of 29 (79%) | 24 of 29 (83%) | 10.3% | 24 of 29 (83%) | 220 | 2.7% | 1.8% | 5.0% | 6.4 |
| Odia | 15 | 26 | 4 | 19 of 26 (73%) | 22 of 26 (85%) | 11.5% | 22 of 24 (92%) | 168 | 2.4% | 0.0% | 5.9% | 5.6 |
| **All** | 150 | 272 | 27 | 204 of 272 (75%) | 211 of 272 (78%) | 14.7% | 211 of 242 (87%) | 1975 | 1.9% | 1.1% | 3.4% | 5.6 |

On the pairs that were not used to choose the recipe: 170 of 227 (75%) caught, 169 of 227 (74%) by the whole line, 1.2% false alarms on 1663 words.

| Kind of slip | Whole line shows it | Strict ear catches it |
|---|---|---|
| retroflex | 74 of 105 | 93 of 105 |
| aspiration | 54 of 64 | 58 of 64 |
| vowel | 31 of 35 | 10 of 35 |
| length | 23 of 33 | 29 of 33 |
| double | 10 of 15 | 12 of 15 |
| nasal | 3 of 8 | 4 of 8 |
| voicing | 6 of 6 | 5 of 6 |
| other | 3 of 6 | 0 of 6 |
<!-- end of numbers -->

**In Telugu, Malayalam and Gujarati the whole line shows more than the ear reports.** Most of those slips change a whole vowel
("kaaka" and "kaaki", "father's brother" and "his wife"). The ear hears them, but it answers "not sure": a big vowel change is
often grammar or the listener, so the ear does not blame it by design. Of the 35 vowel slips in
the table, 10 were caught, 19 were "not sure" (8 Telugu, 8 Malayalam, 2 Gujarati, 1 Tamil) and 6 passed as right.
The game does not ask for such pairs, see the column "pairs in the game".

**Weak spots.** Bengali has the most false alarms for the ear after Tamil: 3 nasal vowels, 2 with ড় and র, 1 with চ and ছ. One Bengali clip is left
out, because one of its answers was not kept. In Punjabi most false alarms are one word in two spellings: ਠੰਢ and ਠੰਡ, ਦਰਖ਼ਤ and
ਦਰੱਖਤ. In Tamil most are the l sounds, see Limits.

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

## With made-up street noise

One test only: Kannada, computer voices, 8 word pairs, ear `7819df9`, noise 10 dB below the voice. The money for the other
languages, for a phone line and for a cut end is not spent yet, so there is no number for them.

| The same 8 pairs | Slips caught | Right words blamed | Not sure, right words |
|---|---|---|---|
| Quiet | 14 of 14 | 0 of 102 | 5 of 102 |
| Noise, 10 dB | 13 of 14 | 0 of 102 | 3 of 102 |

An earlier run of the noise row caught 12 of 14: some of its clips had another recording of the same background voices. So
one slip more or less is chance. The slip that passed in the row above is a long
vowel for a short one (ಬೀಡಿ for ಬಿಡಿ).

**This is not a real street.** We made the noise in `stress.py`. It has three parts, mixed at these levels:

- a low rumble, 1.0: random numbers, smoothed;
- a hiss, 0.25: random numbers;
- four computer voices that talk at the same time, 0.8: Bulbul voices with street lines, two in Hindi, one in Kannada, one in
  Tamil.

No recording from outside is in it, so there is no licence to name. Each clip gets the same kind of noise. A real street has
horns, echo and wind, and a real player does not stand close to the microphone. 14 slips are few: read this as "it still works
in this noise", not as a rate.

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
