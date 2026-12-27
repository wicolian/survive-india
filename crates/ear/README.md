# strict-ear

It checks a line word by word and flags likely slips, in 10 Indian languages. It misses many: see the numbers in [docs/results.md](../../docs/results.md).

Twelve more are heard, not measured: Nepali, Konkani, Maithili, Dogri, Bodo, Sanskrit, Assamese, Sindhi (in Devanagari), Santali (in Ol Chiki), Manipuri (in Meetei Mayek), Urdu and Kashmiri. **For a language that is heard, not measured, treat every slip as a question, also when `proof` is `together`. This package does not do that for you.** The measured languages are the ones in [lab/human/languages.json](https://github.com/wicolian/survive-india/blob/main/lab/human/languages.json).
Nobody has scored the ear on them, and no speaker has checked them. Ask again before you call a slip in these twelve.
They work when you run the ear yourself. The hosted endpoint does not take them.
`Report::measured` is `false` for them. The JSON has the field only when it is `false`. English has no score either, so it has the same mark.

Speech-to-text is built to understand people. When a learner says "ಹಲ್ಲಿ" (halli, lizard) in a sentence about a
village, it writes "ಹಳ್ಳಿ" (haLLi, village), because that is what the speaker meant. That is good for a chat, and bad
for a teacher. The strict ear finds these slips with the same speech-to-text, and with no new model.

```
meant:  ನಮ್ಮ ಹಳ್ಳಿ ತುಂಬಾ ದೂರ ಇದೆ      our village is very far
said:   ನಮ್ಮ ಹಲ್ಲಿ ತುಂಬಾ ದೂರ ಇದೆ      our lizard is very far
speech-to-text, whole line:  ನಮ್ಮ ಹಳ್ಳಿ ತುಂಬಾ ದೂರ ಇದೆ
strict ear:  slip, ಹಳ್ಳಿ (haLLi) heard as ಹಲ್ಲಿ (halli), retroflex, syllable 2
```

## The method

A whole sentence tells the model what the word should be. So take the sentence away.

1. **Listen to the whole line** and ask for word times.
2. **Listen to two words at a time**, cut out of the clip: words 1 and 2, words 3 and 4, and so on. All of these run at
   the same time.
3. **Listen again only to words in doubt:** the word alone, once in `verbatim` mode and once in `transcribe` mode.
4. **Compare sounds, not letters.** Each word is turned into sounds, with rules for each language (the vowel that Hindi
   does not say, the k and g of Tamil, two words that run together). Two spellings of one sound are the same word.
5. **Blame only when listens agree, and only for a slip that learners make.** A slip needs three listens that wrote the
   same near word, and the change must be one that a learner makes: one feature of a sound is off (see the list of
   kinds below). In a long word, not one listen may take the side of the speaker. Everything else is `unsure`, and an app
   must not blame the speaker. We made this rule on recordings of real people, who say many right words in a way that
   speech-to-text spells another way. The rule gives up some catches to be fair.

What we tried and left out is in [`lab/bench/REPORT.md`](../../lab/bench/REPORT.md), with the numbers.

## Use it with any speech-to-text

The crate does no network calls. It tells you what to listen to, and you give back the text. You need word times for the
whole line.

```rust
use strict_ear::*;

let plan = plan("ನಮ್ಮ ಹಳ್ಳಿ ತುಂಬಾ ದೂರ ಇದೆ", Lang::Kn);
let mut heard = vec![];
loop {
    let probes = next_careful(&plan, &heard);   // one round. Run all of these at the same time
    if probes.is_empty() { break }
    for p in probes {
        // p.span: the part of the clip to send, in seconds. None is the whole clip.
        // p.mode, p.keyterms, p.times: how to ask.
        heard.push(ProbeResult { id: p.id, text, words });
    }
}
let report = report(&plan, &heard);
```

How many listens a line needs: the whole line, one for every two words, and two for each word in doubt. A 5-word line said
right needs 4. On recordings of real people a 5-word line needed 4.9 on average, because some right words are in doubt at
first. There are at most 3 rounds, and the listens of one round run at the same time.

`next` and `next_careful` differ in one thing. A neighbour can hide a slip: "namma halli" (our lizard) comes back as "namma
haLLi" (our village), because people say the second one. So `next_careful` also hears each word that has a **known near
word** one small change away alone, from the start. That is one more listen for each such word. The known pairs are in
[src/known.txt](src/known.txt). `next` is the smallest plan. The packages and the product use `next_careful`.

Three rules for the caller:

- Put **0.25 seconds of silence before and after each cut**. Speech-to-text loses sounds at a hard edge.
- A listen that failed must be given back with an empty text, or the ear asks for it again. Then call
  `report_with_lost(&plan, &heard, &ids_that_failed)`: a word that lost all of its close listens is `unsure`.
- Never show `unsure` as a mistake.

To show how a verdict came about, `listens(&plan, &heard, &ids_that_failed, seconds)` gives every listen that was made: which
words it held, its place in the clip, the text, and what the text says for each word. It does not change the report.

## What is in a report

| Field | What it says |
|---|---|
| `words[].verdict` | `ok`, `slip`, `unsure`, `missing` |
| `words[].slip` | The kind (`retroflex`, `length`, `double`, `aspiration`, `voicing`, `vowel`, `nasal`, `sibilant`, `other`) and the syllables |
| `words[].proof` | For a slip: `together` or `alone`. `alone`: only the word cut out alone sounded like the near word, and a right word said fast can do that too. Ask for the word once more, alone, before you blame |
| `words[].aksharas` | Each syllable with its time, for a highlight that follows the voice |
| `score` | 0 to 100: the share of syllables heard as meant. Words in doubt do not count |
| `reading` | For a passage read aloud: words correct per minute, and which words were skipped, changed or added |

### The kinds of slip

These names are part of the interface and do not change. The ear is the source of truth: match your tips to the
`kind` in the report, not to a list of word pairs.

| `kind` | What was different | Example |
|---|---|---|
| `retroflex` | The tongue did not curl back, or did | ಹಳ್ಳಿ `haLLi` as ಹಲ್ಲಿ `halli`; వంట `vanTa` as వంద `vanda` |
| `length` | A long vowel was said short, or a short one long | कम `kam` as काम `kaam` |
| `double` | A double consonant was said single, or a single one double | ಇಲ್ಲಿ `illi` as ಇಲಿ `ili` |
| `aspiration` | The puff of air is missing, or was added | খাল as কাল |
| `voicing` | k as g, t as d, p as b, or the other way | గాలి as కాలి |
| `sibilant` | s, sh and Sh were mixed up | |
| `nasal` | n as m, or a nasal sound is missing | |
| `vowel` | Another vowel | ಬೇಗ `beega` as ಬೀಗ `biiga` |
| `other` | Another change. When the whole word is another word, the kind is `other` or the largest change in it | |

When a word has two changes, `kind` names the larger one. A retroflex change that also changes the voice, such as
వంట and వంద, is `retroflex`.

`plain_words(&plan, &heard)` gives what the whole line alone wrote for each word. Show it next to `heard`: it is what a
normal ear heard.

Other functions: `compare` (how do two words differ in sound), `rivals` (the near words that an outsider can say),
`rupees` (the price in a spoken line, in number words, digits or English), `roman` (one Roman spelling for all scripts).

## Command-line tools

Build both with `cargo build --release -p strict-ear --examples`.

| Tool | What it does |
|---|---|
| `ear clip.wav "the line" kn-IN` | Runs everything against Sarvam and prints the report. `--json` prints the `Report`. Needs `SARVAM_API_KEY` and `curl` |
| `ear_jsonl` | A pipe for other languages: one JSON request on each line, one answer on each line. No network |

```
$ echo '{"op":"plan","meant":"ನಮ್ಮ ಹಳ್ಳಿ","lang":"kn-IN"}' | ear_jsonl
$ echo '{"op":"next","plan":{...},"heard":[...]}' | ear_jsonl
$ echo '{"op":"report","plan":{...},"heard":[...]}' | ear_jsonl
```

From Python, `lab/bench/ear.py` wraps the pipe, and `the_ear(samples, line, lang)` in `lab/bench/measure.py` runs the whole
loop the way the product does.

## What it does not do

- It judges the sounds that the script can write. It does not judge melody, rhythm or accent.
- It does not judge the last vowel of a word in the southern languages (ದೂರ against ದೂರು), or the long and double sounds of
  borrowed words. Native speakers and speech-to-text both vary there.
- It can only find a slip that the speech-to-text can hear in a short cut. Some pairs are close even for people.
- `rupees` reads numbers, not wishes: "I will not pay 220" gives 220.
- A price in English ("one fifty", `ಒನ್ ಫಿಫ್ಟಿ`) is never a slip. When a listen has the same price, in digits or in any spelling, its words are right.
  Another price is "not sure", and `rupees` reads the one that was said. The spellings were written by a model. No clip of real speech tested them.
- No native speaker has checked the sound rules or the word pairs yet.
