# Survive India

**Speech-to-text forgives you. The street does not.**

You are new to Bengaluru. You mean "village" and you say "lizard". Every voice app tells you "well done", because speech-to-text wrote the word you meant. The auto driver heard a lizard.

Survive India is a voice game with a strict ear. You talk to an auto driver, a shopkeeper or a landlord in the local language. The ear checks each word you really said. A slip appears on the 3D street (a real lizard), and the driver's price moves. Say it right, and the lizard runs away.

| | |
|---|---|
| **Play now** (no sign-in, no key, phone or laptop) | https://survive-india-next.kelashik.workers.dev |
| **Watch a ride** (52 seconds, recorded, no microphone) | `/play/?watch=1` on the same address, from the next deploy |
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

Every number names what it was measured on. The failures are here too.

| What | Result | Measured on | Limit |
|---|---|---|---|
| Slips that plain speech-to-text hides | 17 of 24 written as the correct word | 24 planted Kannada slips, computer voices, day 1 | One language, one voice set |
| Planted slips the ear catches, Kannada | 36 of 40, with 0 false alarms in 273 correct words | Computer voices, ear `82d0fa3` | Not real learners |
| Planted slips the ear catches, Tamil | 16 of 25, with 5 false alarms in 172 correct words | Computer voices, ear `82d0fa3` | **Weak.** Nearly all between ல, ள and ழ |
| Slips spliced into real Kannada voices | The ear catches 11 of 28 (39%). Plain speech-to-text hides 12 of the 28 | 28 splices, real voices, ear `82d0fa3` | **Not flattering.** 16 of the 28 change only the length of the last vowel, which the ear forgives by rule. Of the other 12 it catches 11 |
| False alarms on correct speech of real people, first recipe | 7.4% of words, a false alarm in 33% of lines | 57 volunteers, 150 Kannada lines, 753 words ([OpenSLR 79](https://www.openslr.org/79/)), ear `af1e811` | **Too many.** We changed the recipe after this |
| The same people, new recipe | 1.2% of words, 6.0% of lines | Same set, ear `82d0fa3` | **Not a test:** the rules were chosen with these recordings |
| A clean test on new people | Running | Kannada speakers the ear has never seen | Table lands in [`lab/human/REPORT.md`](lab/human/REPORT.md) |
| One check of a 5-word line | 4.9 listens, about 0.11 rupees | Average of 36 real Kannada lines | A 30-word passage is an estimate: about 0.47 rupees |
| The deployed site, end to end | 26 of 26 checks pass; a turn about 1.0 s; a line check 2.2 to 3.0 s | Staging Worker with real Sarvam, commit `b5afa08`, 25 Dec | Run from one machine in India |

How the real-voice test is made, which people are "used" and which stay clean: [`lab/human/REPORT.md`](lab/human/REPORT.md) and [`lab/human/method.md`](lab/human/method.md).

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
| The recorded ride, plain Saaras next to the strict ear | On `main`, next deploy |
| Passkey sign-in, saved progress, developer keys | On `main`, next deploy. Not tried on real phones |
| Landlord call, "Read the street" in parts, "How do I say this" | Works in the Worker on a laptop with real Sarvam. Not in the app yet |

## Limits

- No native speaker has checked the lines, the near words or the tips yet. Review sheets are in [`content/review`](content/review).
- The tests with planted slips use computer voices or spliced clips. We have no recordings of real adult learners yet.
- The ear treats some pairs as one word by rule (for example only the length of the last vowel differs). It cannot catch those.
- Tamil is weak today. Other languages have less proof than Kannada.
- Sarvam allows about 150 listens a minute for one account, so the whole site serves about 30 line checks a minute. When the site is full, or the daily money limit is reached, it says so. It never shows a sample as a real answer.
- The street needs WebGL. A full spoken ride on real phones is not proven yet.

## How this maps to the judging criteria

| Criterion | Where to look |
|---|---|
| Does it work | Play a ride from the link at the top. [`crates/edge/eval/check.py`](crates/edge/eval/check.py) runs 26 checks against a deployed site |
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
