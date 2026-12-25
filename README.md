# Survive India

**Speech-to-text forgives you. The street does not.**

You are new to Bengaluru. You mean "village" and you say "lizard". Every voice app tells you "well done", because speech-to-text wrote the word you meant. The auto driver heard a lizard.

Survive India is a voice game with a strict ear. You talk to an auto driver, a shopkeeper or a landlord in the local language. The ear checks each word you really said. A slip appears on the 3D street (a real lizard), and the driver's price moves. Say it right, and the lizard runs away.

| | |
|---|---|
| **Play now** (no sign-in, no key, phone or laptop) | https://survive-india-next.kelashik.workers.dev |
| **Watch a ride** (about a minute, recorded, no microphone) | https://survive-india-next.kelashik.workers.dev/play/?watch=1 |
| **Use the ear in your own app** | [`docs/ear`](docs/ear/index.md), `POST /v1/ear`, packages for [JS](packages/strict-ear), [Python](packages/strict-ear-py) and [MCP](packages/strict-ear-mcp) |

Built from scratch for the Sarvam Year-End Hackathon, 25 to 29 Dec 2026. Track: Learn a New Skill. The address above is the staging site; the final address comes here when it is cut over.

## The problem

- **Who:** a student, a worker or a traveller who moves to an Indian city and does not speak its language. The first talks are hard ones: the auto fare, the shop, the landlord's deposit.
- **The pain:** nobody tells you which sound you said wrong. People are polite or in a hurry. You repeat the same slip for months.
- **Why voice apps do not help:** speech-to-text is built to understand you in spite of your slips. In a full sentence it writes the word you meant. An app that grades the written text grades a repaired text.

We tested that on day 1. We planted one slip in each of 24 Kannada clips. In a whole line, Sarvam speech-to-text wrote the **correct** word for 17 of the 24, so a tutor that reads the transcript can see 7 slips at most. ([`lab/strict-ear/RESULTS.md`](lab/strict-ear/RESULTS.md))

## How the proof works

`strict-ear` ([`crates/ear`](crates/ear), Rust) is the method. Sarvam Saaras is the engine.

1. **Plan.** For the line you were asked to say, plan many narrow listens: each word with a neighbour, so the model has little context to repair with.
2. **Listen.** Run the listens on Saaras, at the same time.
3. **Agree.** A word is a slip only when three listens agree, and only when the change is one a learner makes (a retroflex made flat, a long vowel made short, a lost breath). In all other cases the ear says "not sure", and the game asks for the word again. It never blames you on a doubt.
4. **Show.** For each word you see three things: what you meant, what a normal ear wrote (plain Saaras), and what the street heard.

```text
ok      ನಮ್ಮ (namma)
slip    ಹಳ್ಳಿ (haLLi)  heard ಹಲ್ಲಿ (halli)  retroflex. Curl the tip of your tongue back and touch the roof of your mouth.
ok      ತುಂಬಾ (tumbaa)
ok      ದೂರ (duura)
ok      ಇದೆ (ide)

transcript of the whole line: ನಮ್ಮ ಹಳ್ಳಿ ತುಂಬಾ ದೂರ ಇದೆ.
```

That is real output for a clip in this repo ([`packages/strict-ear`](packages/strict-ear)). The transcript says "village". The ear says "lizard".

In the game the model only talks. Rust decides the price, the score and the money limits.

## Measured

Every number names what it was measured on. The weak numbers are here too.

**On 1,200 words that 126 real people said right, the ear called 1.4% wrong. A letter-by-letter match of the plain transcript calls 14.4% of the same words wrong.** A tutor that blames one right word in seven is of no use. That gap is the reason for the method.

| Kannada, 25 December 2026 | Plain Saaras, whole line | Strict ear, commit `ba11efc` |
|---|---|---|
| 24 planted slips, computer voices | wrote the **correct** word for 17 (71%): the learner never hears about the slip | caught **14** (58%) |
| 28 planted slips, spliced into real voices | wrote the **correct** word for 12 (43%) | caught **12** (43%). In 16 of the 28 only the length of the last vowel is wrong, and the ear forgives that by rule. Of the other 12 it caught 12 |
| 1,200 words that real people said right | 173 (14.4%) differ from the line, letter by letter | called 17 wrong: **1.4%** (95% interval 0.8% to 2.1%). Not sure: 5.4%, and then it blames nobody |
| 150 lines that real people said right | | 16 lines with a false alarm: **10.7%** (6.0% to 15.8%) |

The limit of this table: one language, Kannada, and 126 people who read aloud in a quiet room ([IISc-MILE, OpenSLR 126](https://www.openslr.org/126/), CC BY 2.0). Nobody tuned the ear on them. The planted slips are computer voices and spliced clips, not learners. The 24 computer-voice slips are the first set of the project: the builder of the ear knew them, and 5 of their 8 word pairs stand in the ear's own list of near words. So 14 of 24 is not clean proof. No learner, phone or street was tested, and no native speaker has checked the words. The table is made by [`lab/proof/make.py`](lab/proof/make.py); the full report is [`lab/human/REPORT.md`](lab/human/REPORT.md), and the method is [`lab/human/method.md`](lab/human/method.md).

What the table says plainly: the ear is careful first. It still misses many planted slips (10 of the 24, and 16 of the 28, all 16 of them the kind it forgives by rule), and it almost never blames a right word. Catching more slips at the same care is the work of the next days.

| Also measured | Result | On what |
|---|---|---|
| How we got to 1.4% | The first recipe called 7.4% of right words wrong (57 volunteers, [OpenSLR 79](https://www.openslr.org/79/)). We changed it: three listens must agree. Those 57 people are "used" now, so the clean test took 126 new people | Ear `af1e811`, then `34b6deb`, then `ba11efc` |
| What the last change gave and cost | `ba11efc` hears a word with a known near word alone first. Caught slips went from 11 to 14 of 24 and from 11 to 12 of 28. Clean Kannada stayed at 17 false alarms. On the Tamil voices we tune on, false alarms went **up** from 3 to 5 of 265 words. The clean sets cannot show the cost: only 11 of their 1,200 Kannada words are on the list of near words. A test for exactly that runs now | Both ears side by side in [`lab/human/REPORT.md`](lab/human/REPORT.md) |
| Tamil, a clean test | **Worse than Kannada.** 27 of 972 right words called wrong: 2.8% (1.7% to 4.0%). A false alarm in 15.3% of 150 lines. Some of the 27 look like typing mistakes in the text of the set, but no native speaker has checked, so the number stays | 150 new people ([IISc-MILE Tamil, OpenSLR 127](https://www.openslr.org/127/), CC BY 2.0), ear `ba11efc`. No planted Tamil slips in real voices yet |
| One check of a 5-word line | 4.9 listens on average on real voices. With one slip: 6 listens, about 0.10 rupees, 0.4 s | [`docs/ear/cost-and-speed.md`](docs/ear/cost-and-speed.md). A 30-word passage is an estimate: about 0.47 rupees |
| The deployed site, end to end | 39 of 39 checks pass at `2073e99`. Two deploys earlier (`63c8191`) a fresh computer-voice clip of the lizard slip itself was missed: the ear asked for one listen with a neighbour word, and that listen repaired the slip. The fix is `ba11efc` (a word with a known near word is heard alone first), and that clip is now a fixed check: caught, 7 listens | Staging Worker with real Sarvam, 25 Dec |

## Sarvam at the heart

The ear cannot exist without Saaras, and the street cannot talk without Bulbul. A product is listed as used only when a real call from our code does a real job. Details, costs and what did not work: [`docs/sarvam-products.md`](docs/sarvam-products.md).

| Sarvam product | Its job here | Why it is needed |
|---|---|---|
| Saaras (speech-to-text) | The ear: many narrow listens for each line. Also: which language did you speak? | The whole method stands on it |
| Bulbul (text-to-speech) | The voice of each character, and of each line you must say | You learn a sound by hearing it |
| Sarvam 105B, through Token Factory | What the driver, the seller and the landlord say next | A talk, not a script. It never sets a price |
| Sarvam Prism | Decisions with no free text: what a photo shows, what a caller wants, how a talk went | A choice with a probability, not a paragraph |
| Document AI | "Read the street": a photo of a sign or a menu becomes lines to say | The street is full of text you cannot read yet |
| Mayura (translate) | The meaning of a sign and of a line | In the player's own language |
| Dictate | "How do I say this?" | In the Rust code, not in the app yet |

Not used, and why: hosted Voice Agents (our key is refused; the landlord call runs on the products above), Content Studio (waits for the demo clip), live speech-to-text (not built).

Things we found while building. They go to Sarvam in the feedback form:

- Bulbul in Kannada drops the tens of a price given in digits ("150 ರೂಪಾಯಿ" is spoken as 100) in 10 of 24 cases, and in 0 of 24 when the price is in words. The other 9 languages were right 24 of 24. ([`lab/bench/DIGITS.md`](lab/bench/DIGITS.md))
- Saaras refuses a request when a key term is in the list twice.
- Sarvam 105B with an exact `minItems` in the schema writes spaces until the token limit.

## Try it

**On the site.** Open the link at the top. No sign-in and no key. No microphone? Use "Hear a learner". A sample voice is always labelled as a sample, and the ear checks it live. If the ear cannot be reached, the page says that it shows an answer saved before.

**The ear in your own code.** You need a [Sarvam key](https://docs.sarvam.ai).

```bash
export SARVAM_API_KEY=your-key
git clone --depth 1 https://github.com/wicolian/survive-india
cd survive-india/packages/strict-ear && npm install
node bin/strict-ear.js check examples/clips/lizard.wav "ನಮ್ಮ ಹಳ್ಳಿ ತುಂಬಾ ದೂರ ಇದೆ" --lang kn-IN
```

Python and MCP start the same way: [`packages/strict-ear-py`](packages/strict-ear-py), [`packages/strict-ear-mcp`](packages/strict-ear-mcp). The HTTP contract is [`docs/ear/openapi.yaml`](docs/ear/openapi.yaml).

**The whole game on your machine.** Steps, with a mock Sarvam that costs nothing: [`crates/edge/README.md`](crates/edge/README.md).

## What is live today

| Part | State on 25 Dec |
|---|---|
| The game, 12 scenes in 10 languages, the 3D street | On the staging site |
| "Try the ear" and `POST /v1/ear` | On the staging site |
| The recorded ride, plain Saaras next to the strict ear | On the staging site |
| Passkey sign-in, saved progress, developer keys | The server part is on the staging site. The pages are in work. Not tried on real phones |
| Landlord call, "Read the street" in parts, "How do I say this" | The routes answer on the staging site with real Sarvam. Not in the app yet |

## Limits

- No native speaker has checked the lines, the near words or the tips yet. Review sheets are in [`content/review`](content/review).
- The tests with planted slips use computer voices or spliced clips. We have no recordings of real adult learners yet.
- The ear treats some pairs as one word by rule (for example only the length of the last vowel differs). It cannot catch those.
- The ear still misses many planted slips (see Measured). We chose few false alarms first.
- Tamil is weak today. Other languages have less proof than Kannada.
- Sarvam allows about 150 listens a minute for one account, so the whole site serves about 30 line checks a minute. When the site is full, or the daily money limit is reached, it says so. It never shows a sample as a real answer.
- The street needs WebGL. A full spoken ride on real phones is not proven yet.

## How this maps to the judging criteria

| Criterion | Where to look |
|---|---|
| Does it work | Play a ride from the link at the top. [`crates/edge/eval/check.py`](crates/edge/eval/check.py) runs 36 checks against a deployed site |
| Sarvam depth | The table above, and [`docs/sarvam-products.md`](docs/sarvam-products.md) |
| Usefulness | The problem above: the slips that speech-to-text hides, and the hard first talks in a new city |
| Originality | A game with a bargain is not new. An ear that reports "meant against heard" for each word, and a slip you can see on the street, is |
| Polish | The first screen, the recorded ride, [`docs/ear`](docs/ear/index.md), and the limits written down |

## For reviewers, people and AI

- Start with [`crates/ear/README.md`](crates/ear/README.md) (the method and its slip kinds), then [`crates/edge/README.md`](crates/edge/README.md) (the server), then [`lab/human/REPORT.md`](lab/human/REPORT.md) (the proof on real voices).
- The layout of the repo and who owns which path: [`AGENTS.md`](AGENTS.md).
- Each Rust crate has its own tests: `cargo test -p strict-ear`, `-p engine`, `-p account`, `-p reach`. They run on a mock Sarvam and on kept answers, so no key is needed.
- This repo was built in the open by one person with AI coding agents. Every number in this file comes from a file in `lab/` or `docs/`, with the commit it was measured at.

## An honest note

Before the hackathon I built a private practice prototype of a street voice game. The rule here is that projects start from scratch, so nothing from it is in this repo: no code, no content, no assets. This repo started empty on 25 Dec 2026.

MIT licence.
