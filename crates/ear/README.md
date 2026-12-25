# strict-ear

It tells a speaker what they really said, word by word, in 10 Indian languages.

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
2. **Listen to two words at a time**, cut out of the clip: words 1 and 2, words 2 and 3, and so on. Almost every
   word is heard twice, each time with another neighbour, for about one listen a word. All of these run at the same time.
3. **Listen again only to words in doubt:** the word alone, once in `verbatim` mode and once in `transcribe` mode.
4. **Compare sounds, not letters.** Each word is turned into sounds, with rules for each language (the vowel that Hindi
   does not say, the k and g of Tamil, two words that run together). Two spellings of one sound are the same word.
5. **Blame only when listens agree.** A slip needs two listens that wrote the same near word. If the listens do
   not agree, the answer is `unsure`, and an app must not blame the speaker.

What we tried and left out is in [`lab/bench/REPORT.md`](../../lab/bench/REPORT.md), with the numbers.

## Use it with any speech-to-text

The crate does no network calls. It tells you what to listen to, and you give back the text. You need word times for the
whole line.

```rust
use strict_ear::*;

let plan = plan("ನಮ್ಮ ಹಳ್ಳಿ ತುಂಬಾ ದೂರ ಇದೆ", Lang::Kn);
let mut heard = vec![];
loop {
    let probes = next(&plan, &heard);       // one round. Run all of these at the same time
    if probes.is_empty() { break }
    for p in probes {
        // p.span: the part of the clip to send, in seconds. None is the whole clip.
        // p.mode, p.keyterms, p.times: how to ask.
        heard.push(ProbeResult { id: p.id, text, words });
    }
}
let report = report(&plan, &heard);
```

Three rules for the caller:

- Put **0.25 seconds of silence before and after each cut**. Speech-to-text loses sounds at a hard edge.
- A listen that failed must be given back with an empty text, or the ear asks for it again.
- Never show `unsure` as a mistake.

## What is in a report

| Field | What it says |
|---|---|
| `words[].verdict` | `ok`, `slip`, `unsure`, `missing` |
| `words[].slip` | The kind (`retroflex`, `length`, `double`, `aspiration`, `voicing`, `vowel`, `nasal`, `sibilant`, `other`) and the syllables |
| `words[].aksharas` | Each syllable with its time, for a highlight that follows the voice |
| `score` | 0 to 100: the share of syllables heard as meant. Words in doubt do not count |
| `reading` | For a passage read aloud: words correct per minute, and which words were skipped, changed or added |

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
- It can only find a slip that the speech-to-text can hear in a short cut. Some pairs are close even for people.
- `rupees` reads numbers, not wishes: "I will not pay 220" gives 220.
- No native speaker has checked the sound rules or the word pairs yet.
