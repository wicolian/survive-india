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

Each word becomes a row of sounds, with rules for each language: the vowel that Hindi does not say, the k and g of Tamil, two words that run together. Two spellings of one sound are the same word. So are two ways to store one letter: Unicode has য় whole and in parts, and speech-to-text writes both. The same rule holds for ऴ in Hindi and Marathi. It also changes one rare case: ಳ (Kannada), ળ (Gujarati) or ଳ (Odia) with an added dot was the same letter for the ear, and is a near letter now. Those three languages do not write that dot. A difference gets a name (`retroflex`, `length`, `double` and so on) and a place in the word.

Some rules help one language and hurt another. Each of these is a setting with a name, in `crates/ear/src/settings.rs`, so you can see which language has which rule. Today only Hindi differs from the rest:

| Setting | Hindi | The others |
|---|---|---|
| Where a cut runs on into the next word, the last vowel may be another vowel | No, only its length may change. Else में said as मैं is hidden | Yes. In Kannada "haaLu aagide" is said "haaLaagide" |
| The vowel of a word of one syllable can be a slip | Yes. When the whole line wrote the right word, it is only a question (`proof: alone`), also when three listens agree | No |
| Before s, a nasal vowel and a vowel with n are one spelling (इंसान, इनसान) | Yes | No |

One more rule is the same for all languages. Speech-to-text can write a number word in digits. When one listen wrote a near word and another listen its number, both heard the same word: 7 for सात in Marathi, 60 for ষাট in Bengali, 100 for నూరు in Telugu, 3 for ಮೂರು in Kannada.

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
| `alone` | Only listens to the word cut out alone wrote the near word. In the sentence it passes. A Hindi word of one syllable (कि, की, से) is also here each time that the whole line wrote it right | Ask for the word once more, alone. Blame nobody until then |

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

## What was not checked

- The tests use computer voices. A voice does not always say the planted slip, and a computer voice is cleaner than a person on a street.
- The same speech-to-text judges the test clips. The rate says how many slips the ear reports out of those that speech-to-text can hear at all.
- No native speaker has checked the sound rules, the near words or the tips.
- A word that is skipped can come back as `unsure` in place of `missing`, when the next word sounds a little like it.
