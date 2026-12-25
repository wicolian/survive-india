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
| 1 | Words 1 and 2, words 2 and 3, and so on, `mode=verbatim` | Almost every word is heard twice, with another neighbour each time |
| 2 | Only a word in doubt, alone, in `verbatim` and in `transcribe` | A second and a third opinion |

All listens of one round run at the same time. Each piece gets 0.25 seconds of silence at both ends, because speech-to-text loses sounds at a hard edge.

## 3. Compare sounds, not letters

Each word becomes a row of sounds, with rules for each language: the vowel that Hindi does not say, the k and g of Tamil, two words that run together. Two spellings of one sound are the same word. A difference gets a name (`retroflex`, `length`, `double` and so on) and a place in the word.

## 4. Blame only when listens agree

A `slip` needs two listens that wrote the same near word. If they do not agree, the word is `unsure`. If all close listens of a word failed, for example at the rate limit, the word is `unsure` too. `unsure` never lowers the score.

A teacher who corrects a right word is worse than one who misses a wrong word. So the ear is built to stay silent when it is not sure.

## What was measured

| Question | Report |
|---|---|
| Does speech-to-text hide slips? | [lab/strict-ear/RESULTS.md](../../lab/strict-ear/RESULTS.md), the first test, before this recipe existed |
| How many slips does the ear catch, and how often does it blame a right word? | [lab/bench](../../lab/bench/README.md), the method and the report |
| What does one check cost, and how long does it take? | [Cost and speed](cost-and-speed.md) |

There is no accuracy number on this page on purpose: the recipe still changes, and the report has the number for the recipe of today.

## What was not checked

- The tests use computer voices. A voice does not always say the planted slip, and a computer voice is cleaner than a person on a street.
- The same speech-to-text judges the test clips. The rate says how many slips the ear reports out of those that speech-to-text can hear at all.
- No native speaker has checked the sound rules, the near words or the tips.
- A word that is skipped can come back as `unsure` in place of `missing`, when the next word sounds a little like it.
