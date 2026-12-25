# How it works

Speech-to-text is built to understand people. In a whole sentence it writes the word that makes sense, also when the speaker said another one. That is right for a transcript, and it hides the slip that a teacher wants to hear.

The strict ear uses the same speech-to-text and takes the sentence away. In a short piece of sound there is no sense to lean on, so the model has to write what it hears.

```mermaid
flowchart TD
    A["The line: namma haLLi tumbaa duura ide"] --> P["plan: the words, and the near words of each"]
    C["The recording"] --> R0
    P --> R0["Round 0: listen to the whole line, with word times"]
    R0 -->|"writes haLLi: the slip is hidden"| R1["Round 1: listen to two neighbours at a time"]
    R1 -->|"writes halli"| Q{"Is a word in doubt?"}
    Q -->|no| V
    Q -->|yes| R2["Round 2: listen to that word alone, in two modes"]
    R2 --> V["Compare sounds, and count the listens that agree"]
    V --> O["ok"]
    V --> S["slip: retroflex, syllable 2"]
    V --> U["unsure: never blame the speaker"]
    V --> M["missing"]
```

The rounds are a plan that the [Rust core](../../crates/ear) makes. The packages run the listens that it asks for until it asks for no more. So the recipe can get better without a change in your code.

## 1. Plan

The core reads the line before there is any sound. It splits each word into written syllables (aksharas) and lists its near words: `haLLi` can become `halli`, `haLi`, `haaLLi`. You can see them:

```bash
node bin/strict-ear.js rivals ಹಳ್ಳಿ --lang kn-IN
```

```text
retroflex   ಹಲ್ಲಿ (halli)
double      ಹಳಿ (haLi)
length      ಹಾಳ್ಳಿ (haaLLi)
```

## 2. Listen

| Round | What is sent to Saaras v4 | Why |
|---|---|---|
| 0 | The whole clip, `mode=transcribe`, with word times | To find where each word is, which words are missing and which are extra |
| 1 | Words 1 and 2, words 3 and 4, and so on, `mode=verbatim` | Each word is heard once with only one neighbour, so there is little sense to lean on |
| 1 | A word with a known near word, alone, `mode=verbatim` | One neighbour can be enough to hide a slip. See below |
| 2 | Only a word in doubt, alone, two times: in `transcribe`, and in `verbatim` | A second and a third opinion. A word that was already heard alone in `verbatim` is cut tighter this time, and the two listens count as one opinion when they wrote the same word: they are almost the same sound. Only for a known near word do both count |

**Words with a known near word.** "ನಮ್ಮ ಹಲ್ಲಿ" is "our lizard". Speech-to-text writes "ನಮ್ಮ ಹಳ್ಳಿ", our village, because people say that more often. So the ear has a list of 377 pairs of real words that sound alike ([known.txt](../../crates/ear/src/known.txt)), and it hears those words alone from the start. For them, a listen that holds a neighbour cannot clear the speaker. [narrow.py](../../lab/bench/narrow.py) is the test that showed this.

All listens of one round run at the same time. Each piece gets 0.25 seconds of silence at both ends, because speech-to-text loses sounds at a hard edge.

## 3. Compare sounds, not letters

Each word becomes a row of sounds, with rules for each language: the vowel that Hindi does not say, the k and g of Tamil, two words that run together. Two spellings of one sound are the same word. A difference gets a name (`retroflex`, `length`, `double` and so on) and a place in the word.

## 4. Blame only when listens agree

A `slip` needs all of these:

- **Three listens wrote the same near word.** The whole line can be one of them.
- **No close listen heard the right word.** The whole line often writes the right word, so it does not count against. A word of three syllables or less may have one listen against it, because a learner's slip in a short word is sometimes corrected by speech-to-text.
- **The change is one that a learner makes.** A learner mixes up `L` and `l`, or a long and a short vowel. A change that comes from speech-to-text and not from a mouth is not a slip. The ear does not judge the length of the last vowel in Kannada, Tamil, Telugu and Malayalam: people shorten it when they speak.

For a word with a known near word, the second rule is different: at least two listens of the word alone wrote the near word, and no listen of the word alone heard the right one. What a listen with a neighbour wrote does not clear the speaker.

There is one more case: another word altogether. If the whole line and two close listens wrote the same other word, and no close listen heard the right one, that is a slip too.

Everything else is `unsure`. If all close listens of a word failed, for example at the rate limit, the word is `unsure` too. `unsure` never lowers the score.

A teacher who corrects a right word is worse than one who misses a wrong word. So the ear is built to stay silent when it is not sure.

## Two kinds of proof

Each `slip` says what kind of proof it has, in the field `proof`:

| `proof` | What the listens wrote | What to do |
|---|---|---|
| `together` | The whole line, or a listen that holds a neighbour too, also wrote the near word | Show the tip |
| `alone` | Only listens to the word cut out alone wrote the near word. In the sentence it passes | Ask for the word once more, alone. Blame nobody until then |

An example of `alone`: a speaker says "ನಮ್ಮ ಹಲ್ಲಿ" (our lizard). The line and the listen with "ನಮ್ಮ" both write "ನಮ್ಮ ಹಳ್ಳಿ" (our village). Only the word cut out alone comes back as ಹಲ್ಲಿ (lizard).

**A right word said fast can look the same.** A real person said பேட்டி (interview) in a Tamil line, and the line was right. Each listen to the word alone wrote பெட்டி (box). No rule on these listens can tell the two cases apart, so the ear does not say that it can.

A word that the speaker says alone has no neighbour and no cut, so the second try is a fair judge. If the second try is a `slip` with `proof: alone` again, the ear still does not know. Then stop, and do not blame.

What we counted with the ear at commit `7819df9`, with one line for each slip of the auto ride (4 computer voices) and with real people who said the line right. We tuned on these people, so this is not a clean test:

| Clips | `together` | `alone` |
|---|---|---|
| Slips caught, 21 of 24 | 16 | 5 |
| Right words of the same lines blamed, 0 of 224 | 0 | 0 |
| Kannada, real people, right words blamed, 9 of 753 | 9 | 0 |
| Tamil, real people, right words blamed, 4 of 265 | 3 | 1 |

So `together` is stronger, but it is not certain: most false alarms on real people are of that kind.

## What was measured

| Question | Report |
|---|---|
| Does speech-to-text hide slips? | [lab/strict-ear/RESULTS.md](../../lab/strict-ear/RESULTS.md), the first test, before this recipe existed |
| How many slips does the ear catch, and how often does it blame a right word? | [lab/bench/REPORT.md](../../lab/bench/REPORT.md), and [the method](../../lab/bench/README.md) |
| How fair is it to real people? | [lab/human/REPORT.md](../../lab/human/REPORT.md) |
| What does one check cost, and how long does it take? | [Cost and speed](cost-and-speed.md) |

There is no accuracy number on this page on purpose: the recipe still changes, and the report has the number for the recipe of today.

## Twelve more languages: heard, not measured

The ear also takes Nepali, Konkani, Maithili, Dogri, Bodo, Sanskrit, Assamese, Sindhi, Santali, Manipuri, Urdu and Kashmiri. **Nobody has scored the ear on
them, and no speaker has checked them.** They work when you run the ear yourself. The hosted endpoint does not take them. The sound rules come from the reference pages on the sounds of each language (Wikipedia, read
on 25 and 26 Dec 2026). There is no list of near words for them, and prices are read only when they are in digits. In a product,
treat each slip in these languages as a question, not as a verdict, also when `proof` is `together`. The packages do not do
that for you, but each report in these languages says `measured: false`. The measured languages are the ones in `lab/human/languages.json`.

What each language does differently from Hindi:

| Language | Letters that count as one sound | Not judged |
|---|---|---|
| Nepali | ण and न. श, ष and स. व and ब | short and long i, u |
| Konkani | a letter with the puff and one without it | short and long i, u, and a nasal sign at the end of a word |
| Maithili | ण and न. श, ष and स. ड़ and र, ड़ and ड. व and ब | short and long i, u |
| Dogri | घ with ग and क, and the same for झ, ढ, ध, भ. ढ़ and ड़ | tones, ह, and a nasal sign at the end of a word |
| Bodo | ट and त, and the same for the whole row. त and थ. श, ष and स. ड़ and र, ड़ and ड. ं is "ng" | tones, short and long i, u |
| Sanskrit | ं at the end and म्. श and ष as in Hindi | nothing more. The last vowel and ः are sounds |
| Sindhi, in Devanagari | ॻ and ग, ॼ and ज, ॾ and ड, ॿ and ब. श and ष. A double letter and a single one | a short a, i or u at the end of a word |
| Assamese | ট and ত, and the same for the whole row. চ and ছ. জ, ঝ and য. শ, ষ and স, also with খ. ণ and ন. ড় and ৰ, ড় and ড. Two letters or one after ৰ | short and long i, u, and a nasal sign at the end of a word |
| Santali, in Ol Chiki | ᱚ and ᱳ. ᱬ and ᱱ. ᱣ and ᱩ, ᱭ and ᱤ after a vowel. At the end of a word ᱜ and ᱠ, and the same for the other stops | the dot of ᱟᱹ, long vowels |
| Manipuri, in Meetei Mayek | a closed letter and an open one with ꯭ (ꯛ and ꯀ꯭). ꯩ and ꯏ after a bare consonant, and the same for ꯧ and ꯎ | tones, and the bare vowel after ꯔ or ꯁ at the end of a word |
| Urdu | ت and ط. س, ص and ث. ز, ذ, ض and ظ. ہ and ح. ک and ق, گ and غ, کھ and خ, پھ and ف. ڑ and ڈ. لئے and لیے. ہ and ا at the end of a word | ع, a short vowel, and the choice of vowel for و and ی in the middle of a word |
| Kashmiri | the same letters as Urdu, and چ and ژ | every vowel, and the soft consonants (ؠ, ۍ) |

**Urdu and Kashmiri have a limit that no code can remove.** The Arabic script leaves out short vowels, so "is" and "us" are the same
letters. In Kashmiri, Saaras writes the vowel marks in another way each time, so the ear judges the consonants only. Roman text in Urdu is
a rough guide for the same reason: کتاب comes out as "kataab", and شیر is "shiir" for the lion and for the milk.

In Nepali, Maithili, Bodo and Assamese the nasal before a consonant can be written in many ways (घण्टा, घंटा). They count as one.

**Do the rules know how speech-to-text spells? On text only, 10 to 20 clips a language.** [lab/languages](../../lab/languages) kept what Saaras v4 wrote
for clips of real people, next to the text of the clip. Where one word differs, we asked the ear about the two spellings, with no sound:

| Language | Words | Written in another way | One sound for the ear, by a rule of this language | One sound, by a rule that Hindi or Bengali has too | Still two words |
|---|---|---|---|---|---|
| Nepali | 220 | 23 | 2 | 4 | 17 |
| Konkani | 257 | 82 | 17 | 6 | 59 |
| Maithili | 223 | 41 | 4 | 10 | 27 |
| Dogri | 152 | 47 | 12 | 8 | 27 |
| Bodo | 159 | 14 | 0 | 0 | 14 |
| Sanskrit | 134 | 7 | 4 | 1 | 2 |
| Assamese | 257 | 39 | 22 | 5 | 12 |
| Sindhi | 205 | 23 | 2 | 8 | 13 |
| Santali | 195 | 24 | 8 | 0 | 16 |
| Manipuri | 91 | 18 | 0 | 7 | 11 |
| Urdu | 291 | 7 | 2 | 0 | 5 |
| Kashmiri | 260 | 53 | 41 | 0 | 12 |

The 7 words of Manipuri are one English sentence that the text has in Meetei Mayek and Saaras wrote in English letters.

"Still two words" holds real mistakes of speech-to-text, readers who said another word, and spellings that no rule knows. We did not sort
them. Some rules above were chosen on these same words, so this is no test. It says nothing about how often the ear blames a right word.

Open questions. We do not know these, and only a person who speaks the language can answer:

- **Dogri:** is ढ़ a tone, as we treat it? Is शहर said like शैर?
- **Assamese:** is ক্ষ said kh? Is স still "s" in a cluster such as স্কুল? Do ৱ and ব mix? Is "xotz" a good Roman text for সত্য?
- **Sanskrit:** is रामः said "raamaha"? How is ः said inside दुःख, and the dot before s or h?
- **Maithili:** is ष said kh, and य said j?
- **Bodo:** how is the last vowel of बर' said, and the letter च?
- **Konkani and Sindhi:** can a nasal vowel alone change a word? In Sindhi, do short and long i and u change a word?
- **Santali:** the books have two sounds for ᱚ and ᱳ, and a vowel of its own for ᱟᱹ. Saaras mixes the letters of each pair, so we do not judge them. Is that right, or does it hide a real slip? Are ᱲ and ᱨ always two sounds?
- **Manipuri:** is "ei" said like ꯦ? When is the bare vowel after a last ꯔ or ꯁ said? Roman text writes it each time ("manipura" for ꯃꯅꯤꯄꯨꯔ).
- **Urdu and Kashmiri:** is it right to let ق pass as ک, and غ as گ? Careful speakers keep them apart. In Kashmiri, is a soft consonant heard well enough to judge it?

The ten measured languages did not change. The old and the new program gave the same answers to 41,599 requests: all that the
bench had kept, and every word pair of the game, also with the four Sindhi letters put into Hindi, Marathi and English text
(`lab/bench/same.py`, counts in `lab/bench/SAME.md`). Outside Sindhi the ear skips those letters, as before.

## What was not checked

- The tests use computer voices. A voice does not always say the planted slip, and a computer voice is cleaner than a person on a street.
- The same speech-to-text judges the test clips. The rate says how many slips the ear reports out of those that speech-to-text can hear at all.
- No native speaker has checked the sound rules, the near words or the tips.
- A word that is skipped can come back as `unsure` in place of `missing`, when the next word sounds a little like it.
