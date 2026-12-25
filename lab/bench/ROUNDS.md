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
