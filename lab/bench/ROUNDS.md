# Tuning rounds, one language at a time

What we tried for each language, what we kept, and what we left. Rules are chosen on the tuning people of
`lab/human/tune` only. The test people of `lab/human` are not opened here. Each kept rule is a setting with a name, in
[settings.rs](../../crates/ear/src/settings.rs).

Each round has the same guards. They must not move for any other language:

- `same.py`: all kept requests of the ten languages go through the old and the new ear.
- `replay.py`: Kannada OpenSLR 79 and Tamil OpenSLR 65, real people who said the line right.
- `measure.py`: 15 pairs of near words in computer voices.

## Hindi

Before: ear `7819df9`. After: this branch. Both ears read the same kept answers of `lab/human/tune/hi`. **This is a tuning set,
not a test**: the rules were chosen on it. The changes are one word and two slips, too few to say that the ear is better. Only
the next clean test can say that.

| Hindi tuning set, 40 right lines and 19 planted slips | Before | After |
|---|---|---|
| Right words blamed, of 222 | 4 | 3 |
| Right words asked once more | 0 | 0 |
| Right words not sure | 10 | 10 |
| Slips caught at once, of 19 | 9 | 11 |
| Slips asked once more | 1 | 1 |
| Slips not sure | 4 | 3 |
| Slips passed as right | 5 | 4 |
| Listens for a right line of 5.6 words | 5.5 | 5.5 |

| Guards | Before | After |
|---|---|---|
| All kept requests of the nine other languages (`same.py`) | | 0 answers differ |
| Hindi bench, computer voices: slips caught | 23 of 27 | 23 of 27 |
| Hindi bench: right words blamed | 1 of 254 | 1 of 254 |
| Kannada, real people, right words blamed (`replay.py`) | 9 of 753 | 9 of 753 |

**Kept**

| Setting | What it does | Why |
|---|---|---|
| `nasal_or_n` | इनसान and इंसान are one word | Two spellings. A right word was blamed |
| `vowels_melt` off | Where a cut runs on into the next word, Hindi may change the length of the last vowel, but not the vowel | Kannada needs it ("haaLu aagide" is said "haaLaagide"). In Hindi it hid में said as मैं |
| `judge_tiny_words` | The vowel of a word of one akshara can be a slip | In a longer word the last vowel is grammar. A word like में has no other vowel |

One change is for all languages. Speech-to-text writes दो (two) as "2" when it hears the word alone. When one listen wrote the
near word and another one wrote its number in digits, both heard the same word. Before, the digits did not count. This
changes verdicts in every language: 7 for सात in Marathi, 60 for ষাট in Bengali, 100 for నూరు in Telugu, 3 for ಮೂರು in Kannada. The kept
answers of the nine other languages hold no such case, so none of them changes.

A review found the price of `judge_tiny_words`: "पता है कि नहीं" said fast gives के in three close listens, and the person said it right. So a
word of one akshara that the whole line wrote right is only a question (`proof: alone`), never `together`.

**Left**

- मिलाने heard as मिलने, and मज़ाक heard as मजक. We cannot tell if the person or speech-to-text dropped the long vowel. A rule for
  them would fit two words of this set and nothing else.
- हैं heard where the line has है. The line has a mistake in grammar, and the person read it the correct way. The ear is right
  to hear another word.
- अपने and आपने, है and हैं, तो and दो: the ear needs one more listen to the word alone to blame them. These words are in
  most Hindi lines, so each line would pay for that listen. Not tried.

**Other languages.** We gave Marathi and Punjabi the two vowel settings on the bench. No answer changed, so there is no
reason to set them. They stay as they were until their own tuning people show a need.

## The word pairs of the game, all languages

Before: the branch with the Hindi round. After: `known.txt` holds 542 pairs of real words, not 377. The old list left out each
pair that the ear could not call a slip, and the ear could not call them a slip because they were not on the list. So the
player who said పల్లి (lizard) for పల్లె (village) was only told "not sure".

**All word pairs of this bench are now on the list.** The ear knows the exact near word that each planted slip uses. So the numbers
on slips below say what happens with the words of the game. They do not say how good the ear is on a word that nobody
listed, and they are no test. Do not quote them without this.

| Computer voices, 15 pairs for each language | Planted slips caught, before | After | Not sure, before | After |
|---|---|---|---|---|
| Telugu | 18 of 27 | 26 of 27 | 8 | 0 |
| Malayalam | 17 of 30 | 25 of 30 | 10 | 2 |
| Gujarati | 21 of 28 | 26 of 28 | 7 | 2 |
| Odia | 22 of 26 | 24 of 26 | 3 | 1 |
| Tamil | 20 of 25 | 21 of 25 | 2 | 2 |
| Kannada, Hindi, Marathi, Bengali, Punjabi | 113 of 136 | 113 of 136 | 10 | 10 |
| All | 211 of 272 | 235 of 272 | 40 | 17 |

This table is from the first form of the branch, with 552 pairs. After the review (below) the same count gives the same number for each language, on
the 271 slips whose listens are still in the store: 234 caught, 17 not sure, and 22 of 1,963 right words blamed.

What it can cost: a right word that is newly on the list can now be blamed where it was "not sure" before.

| Right words | Before | After |
|---|---|---|
| Computer voices, ten languages, blamed | 22 of 1,975 | 22 of 1,975 |
| Kannada, real people (`replay.py`), blamed | 9 of 753 | 9 of 753 |
| Tamil, real people, blamed | 4 of 265 | 4 of 265 |
| Hindi tuning people, blamed | 3 of 222 | 3 of 222 |
| Listens for a line, computer voices | 5.6 | 5.6 |

This says little about the cost, because few of these right words are newly on the list. In 100 tuning lines of each language,
between 0 (Tamil) and 15 (Odia) words are. The count on right words of real people in the other languages is made by
`lab/human`, not here.

One pair stays off the list by hand: मैं (I) and में (in). They are in almost every Hindi line, and each would cost one more listen.

**After a review.** Right words were blamed, so two things changed:

- Ten more pairs are off the list, each with its reason in `known.py`: the h that fast Kannada drops (four pairs), two forms of one word (five), and
  અહીં and દહીં.
- When the near word is far away in sound, one close listen with a neighbour that heard the right word stops the blame: "ನಮ್ಮ ಸಾಲ ಇದೆ". A listen
  that wrote the near word itself does not count as such a listen. It could: where a cut runs on into the next word the last vowel is
  forgiven, so "ಸಾಲು ಇದೆ" passes for ಸಾಲ. Without this care, 21 pairs that differ in the last vowel could never be blamed.

In 118,477 made-up loops 899 words change against the reviewed form. All go from slip to "not sure" (807) or ok (92), none the other way. No kept report of
the bench changes.

## Letters stored in two ways, all languages

Not a tuning round but a fault. Unicode can store some letters whole or in parts: য় is U+09DF, or U+09AF with a dot, U+09BC. They
look the same. The content of the game has the second form. Speech-to-text wrote the first form in 59 of 759 places in the kept
Bengali answers, and the ear took it for another sound (y and j). So a Bengali word said right could be blamed.

After the fix, on the kept Bengali answers: one right word that was blamed (দরজায়, "at the door") is `ok`, one that was "not sure"
is `ok`, and no slip is lost. No kept answer of another language
changes. The full Bengali bench needs a few new listens, so it was not counted again.

We tried every such letter of the nine scripts, 51 cases: only য় and the Devanagari ऴ, which is rare, were read as two
sounds. The rule also reaches three rare cases that nobody writes: Kannada ಳ, Gujarati ળ and Odia ଳ with an added dot were the same letter
for the ear, and are a near letter now.

## Notes for the next rounds

- **Punjabi:** most false alarms on the bench are one word in two spellings: ਠੰਢ and ਠੰਡ, ਦਰਖ਼ਤ and ਦਰੱਖਤ.
