# Survive India

**Speech-to-text forgives you. The street does not.**

You are new to Bengaluru. You mean "village" and you say "lizard". Every voice app tells you "well done", because speech-to-text wrote the word you meant. The auto driver heard a lizard.

Survive India is a voice game with a strict ear. You talk to an auto driver, a shopkeeper or a landlord in the local language. The ear checks each word you really said. A slip appears on the 3D street (a real lizard), and the driver's price moves. Say it right, and the lizard runs away.

| | |
|---|---|
| **Play now** (no sign-in, no key, phone or laptop) | https://survive.kelashik.in |
| **Watch a ride** (60 seconds, recorded, no microphone) | https://survive.kelashik.in/play/?watch=1 |
| **Use the ear in your own app** | [`docs/ear`](docs/ear/index.md), `POST /v1/ear`, packages for [JS](packages/strict-ear), [Python](packages/strict-ear-py) and [MCP](packages/strict-ear-mcp) |

Built from scratch for the Sarvam Year-End Hackathon, 25 to 29 Dec 2026. Track: Learn a New Skill. Live since 26 Dec, 01:02 IST.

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
4. **Say the kind of proof.** If the whole line, or a listen that holds a neighbour, also wrote the near word, the slip is said at once. If only the word cut out alone sounded like the near word, the ear says so (`proof: alone`), and the app asks for that one word once more. Nobody is blamed until then: a right word said fast can sound the same.
5. **Show.** For each word you see three things: what you meant, what a normal ear wrote (plain Saaras), and what the street heard.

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

**On 1,200 words that 126 real people said right, the ear blamed 1.5%. A letter-by-letter match of the plain transcript calls 14.4% of the same words wrong.** A tutor that blames one right word in seven is of no use. That gap is the reason for the method.

The ear has two answers for a slip. When the whole line, or a listen that holds a neighbour word, also wrote the near word, it **says the slip at once**. When the word passes in the sentence and sounds like the near word only when it is cut out alone, it **asks for that one word once more** and blames nobody until then. A right word said fast can sound the same, and no rule on these listens can tell the two apart.

| Kannada, 25 December 2026 | Plain Saaras, whole line | Strict ear `1e2964f`: says the slip at once | Strict ear `1e2964f`: asks for the word once more |
|---|---|---|---|
| 24 planted slips, computer voices | wrote the **correct** word for 17 (71%): the learner never hears about the slip | caught **10** (42%) | **4** (17%) |
| 28 planted slips, spliced into real voices | wrote the **correct** word for 12 (43%) | caught **12** (43%). In 16 of the 28 only the length of the last vowel is wrong, and the ear forgives that by rule | **0** (0%) |
| 1,200 words that real people said right | 173 (14.4%) differ from the line, letter by letter | blamed **18**: **1.5%** (95% interval 0.8% to 2.2%) | **0**: 0.0% |
| 150 lines that real people said right | | 17 lines with a wrong blame: **11.3%** (6.5% to 16.4%) | |
| The hard words: right words that have a known near word | | blamed: Kannada **0** of 57 (0.0%, interval 0.0% to 6.3%); Tamil **2** of 81 (2.5%, interval 0.0% to 6.3%) | Kannada **0** of 57 (0.0%, interval 0.0% to 6.3%); Tamil **2** of 81 (2.5%, interval 0.0% to 6.3%) |

"Not sure" is a third answer: 5.2% of the 1,200 right words. It blames nobody. "Asks once more" still costs a right speaker one extra try and one wrong picture.

The limit of this table: one language, Kannada, and 126 people who read aloud in a quiet room ([IISc-MILE, OpenSLR 126](https://www.openslr.org/126/), CC BY 2.0). Nobody tuned the ear on them. The planted slips are computer voices and spliced clips, not learners. The 24 computer-voice slips are the first set of the project: the builder of the ear knew them, and 5 of their 8 word pairs stand in the ear's own list of near words. So 14 of 24 is not clean proof. The hard-word sets are small: 57 and 81 words. No learner, phone or street was tested, and no native speaker has checked the words. The table is made by [`lab/proof/make.py`](lab/proof/make.py); the full report is [`lab/human/REPORT.md`](lab/human/REPORT.md), and the method is [`lab/human/method.md`](lab/human/method.md).

What the table says plainly: the ear is careful first. It still misses many planted slips (10 of the 24, and 16 of the 28, all 16 of them the kind it forgives by rule), and it rarely blames a right word. "At once" does not mean "certain": all 45 wrong blames in the two clean sets are of that kind. Asking once more protects only against one kind of mistake, the word that sounds wrong when it is cut out.

| Also measured | Result | On what |
|---|---|---|
| How we got here | The first recipe blamed 7.4% of right words (57 volunteers, [OpenSLR 79](https://www.openslr.org/79/)). Then three listens had to agree: 1.4% on 126 new people. Then a word with a known near word was heard alone first, because a neighbour word hid our own lizard slip. That caught more slips and blamed more right words, so the ear now says which kind of proof it has | Ear `af1e811`, `34b6deb`, `ba11efc`, `7819df9`. The ears side by side: [`lab/human/REPORT.md`](lab/human/REPORT.md) |
| What the list of near words costs | On right Tamil words that have a known near word, the ear with the list blamed 4 of 81 and the ear before it 2 of 81. With the two kinds of proof: 2 blamed at once, and 2 asked once more. Half of these clips stayed hidden from the builder of the ear, and the hidden half gave the same counts as the shown half. In Kannada: 0 of 57 | Tamil: 75 people (IISc-MILE). Kannada: 30 people (IISc-MILE) and 21 lines of [FLEURS](https://huggingface.co/datasets/google/fleurs), which names no speakers. Nobody tuned the ear on them. Small sets |
| One step back | The clean Kannada number went from 17 to 18 blamed words (1.4% to 1.5%) with a rule for the book form of spoken Kannada words. One word can be chance. We show the higher number. The builder of the ear was not shown the word, so the set stays clean | Ear `84f7cf2` against `ba11efc` |
| Tamil, a clean test | **Worse than Kannada.** 27 of 972 right words blamed: 2.8% (1.7% to 4.0%). A wrong blame in 15.3% of 150 lines. Some of the 27 look like typing mistakes in the text of the set, but no native speaker has checked, so the number stays | 150 new people ([IISc-MILE Tamil, OpenSLR 127](https://www.openslr.org/127/), CC BY 2.0), ear `7819df9`. Planted Tamil slips, spliced into real voices (7 people, and the ear was tuned on some of them): **9 of 17** caught at once (53%, range 26% to 78%), 2 not sure, 6 missed. Plain Saaras wrote the right word for 7 of the 17 |
| One word alone, said right | **Kannada: 55 of 60 words pass. Tamil: only 41 of 60**, and for 16 of the other 19 the ear wrote the near word. A single word gives speech-to-text nothing to lean on. So one word alone is good for a question, and it is not a verdict | Kannada: 11 people. Tamil: 2 people, and one of them said 52 of the 60 words, so this is nearly one voice. Clips of [Lingua Libre](https://lingualibre.org), ear `7819df9`. Nobody of us checked the clips by ear. Report: [`lab/human/REPORT.md`](lab/human/REPORT.md) |
| Hindi and Telugu, real people | **Hindi is weak.** The ear caught 8 of 22 spliced Hindi slips (2 of the 8 by asking once more); plain Saaras wrote the right word for 15 of the 22. It called 8 of 220 right Hindi words a slip (3.6%, interval 1.6% to 6.0%): 3 blamed at once and 5 asked once more. Telugu: 15 of 20 slips caught, and 4 of 195 right words blamed (2.1%, interval 0.5% to 4.2%). Our own bench with computer voices says 23 of 27 for Hindi. That number does not carry over to real people, so we do not quote it | Hindi: 30 people of [Common Voice 17.0](https://commonvoice.mozilla.org/) (CC0), who recorded at home on their own phone or laptop, so part of the gap can be the sound. Telugu: 40 people of [OpenSLR 66](https://www.openslr.org/66/) (CC BY-SA 4.0). Nobody tuned the ear on them. About 40 lines and 20 slips for each, and the slips come from 5 and 9 speakers. Ear `1e2964f` |
| One check of a 5-word line | With one known word: 5 listens when it is said right, 7 with the slip, about 0.11 rupees, 0.47 s. On real voices a line takes 4.5 to 5.5 listens | [`docs/ear/cost-and-speed.md`](docs/ear/cost-and-speed.md). A 30-word passage is an estimate from an older plan: about 0.47 rupees |
| The deployed site, end to end | **53 of 54 checks pass at `975d24a` (26 Dec, 02:50 IST)** on the staging site, and none failed: the last one (a photo that is no photo) was not run, because our own daily limit for one address was used up. At `7dfd033` all 54 passed. The live site runs the same server code. Four of them check how a line is said: a rude "you" in Kannada and in Hindi makes the driver angry, a plain request stays plain, and a Hindi price that ends almost like a rude word stays plain. One check makes a NEW computer-voice clip of the lizard slip in each run, so it can fail: it failed at `c9d9d76` and `94f1da7` and passed in the three runs after them. **Of 19 new clips of that line so far (9 runs of this check and a count of 10) the ear caught 16.** For the 10 counted clips plain Saaras wrote the right word 10 times. A missed clip is missed each time it is sent, by an older build of the server too, so it is the clip and not the minute. Nobody has listened to the missed clips yet, so we do not know if the computer voice said the slip in them. The same slip as a fixed clip is caught in every run: heard in the word alone, the driver asks for that one word, and a wrong second try makes the slip count. A second script runs one fixed ride in each of the 10 languages (a right line, and a line with a near word that must become a question): 10 of 10 at `94f1da7`, and 9 of 10 at `fb52115`. There the Gujarati ride stopped for a good reason: the ear now catches that slip, so the driver asked for the word, and the script did not expect it. Its right line, sent alone, passed. Its clips were picked because the ear catches them, so it tests the path and not how good the ear is; to find them, 24 near-word clips were tried, and the ear of that day caught 0 of 5 in Gujarati. The new ear catches at least one of them | Real Sarvam. `crates/edge/eval/check.py` costs about 2.3 to 2.8 rupees a run, `languages.py` about 2.4. Ear `1e2964f`, and `7819df9` before it |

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

The live site is https://survive.kelashik.in (it opens https://survive-india.kelashik.workers.dev), with real Sarvam. One small wallet pays for it: 60 rupees a day for everybody, about 65 rides, and 20 rupees for one address. When the money of the day is used, the site says so and opens again at midnight in India. New builds go to a staging site first.

| Part | State on 26 Dec |
|---|---|
| The game, 12 scenes in 10 languages, the 3D street | Live. Every scene moves in every state, in 3D and on the drawn street for phones without WebGL 2 |
| How you say it: a rude "you" makes the driver get out and tell you off, "sorry" calms him, a kind word gets a better first price, and the end card teaches the polite word | Live. The word lists are in [`content/tone`](content/tone): two named sources for each word, mild words only, no native speaker has checked them |
| Strict only where proven: Kannada is strict, the other nine ask for the word once more first | Live |
| "Try the ear" and `POST /v1/ear` | Live |
| The 12 languages that Sarvam hears and does not speak: `GET` and `POST /v1/phrases` | Live, with a screen: ten phrases for each language, and what Sarvam wrote under each word. One clip of a real person in each of the 12 got an answer (26 Dec, `5ff4462`, on staging). No native speaker has checked the phrases |
| The recorded ride, plain Saaras next to the strict ear | Live |
| Passkey sign-in, saved progress, developer keys | The server part is live. Not tried on real phones |
| Landlord call, "Read the street" in parts, "How do I say this" | Live |

## Languages: what works where

Sarvam can hear 22 Indian languages (Saaras v4). It has a voice and a chat model for 10 of them. So there are two groups, and we say which is which.

| Group | Languages | State on 26 Dec |
|---|---|---|
| The 10 with a Sarvam voice and chat model | Kannada, Hindi, Tamil, Telugu, Malayalam, Marathi, Bengali, Gujarati, Punjabi, Odia | The full game: a driver who speaks, the strict ear, the street. All ten have a first test on real people (table below) |
| The 12 that Sarvam can hear but not speak | Assamese, Urdu, Nepali, Konkani, Kashmiri, Sindhi, Sanskrit, Santali, Manipuri, Bodo, Maithili, Dogri | The ear only, phrase by phrase, and **nobody is blamed**: you see what Sarvam heard, word by word, next to how well Sarvam hears that language. No driver and no voice. We do not put another company's voice in the product, and a Hindi voice that reads Nepali would teach the wrong sounds |

**What Saaras v4 does with the 12, measured.** We sent 205 short clips of real people to Saaras v4. Every clip got text, and the middle call took 0.25 seconds. The word error on 10 clips for each language runs from 3% (Urdu) to 53% (Dogri): under 20% for Urdu, Assamese and Konkani; 21% to 26% for Nepali, Sanskrit, Sindhi, Santali and Bodo; 37% to 53% for Kashmiri, Maithili, Manipuri and Dogri. These clips are from a set that Sarvam made, which can make the numbers look better; where a second set from other makers exists, the error is higher (Urdu 11%, Assamese 17%, Nepali 34%, Sanskrit 36%, Maithili 45%). The docs do not say which script comes back, so we measured it: Sindhi comes in Devanagari, Manipuri in Meetei Mayek, Santali in Ol Chiki, Urdu and Kashmiri in Arabic script. Ten clips do not show that a language works. Report, sets and licences: [`lab/languages/REPORT.md`](lab/languages/REPORT.md).

**Strict only where proven.** A language is "strict" (a slip counts at once) only when the ear blamed 2.0% or less of at least 500 right words from at least 20 real people. Today that is Kannada and Bengali. In every other language the street asks for the word once more before a slip counts, at most twice in a ride, so a wrong hearing costs the player one more try and never money. One file made from the reports, [`lab/human/languages.json`](lab/human/languages.json), decides this for the server.

Real people who said the line right, ear `1e2964f`. Sets, licences and limits: [`lab/proof/README-TABLE.md`](lab/proof/README-TABLE.md).

| Language | State | Right words blamed at once (95% range) | Asked once more | Real people, right words | Planted slips caught, at once or by asking |
|---|---|---|---|---|---|
| Bengali | strict | 2 of 503 = 0.4% (0.0 to 1.0) | 1 | 89, 503 | 10 of 20 |
| Hindi | gentle (too few words to call) | 3 of 220 = 1.4% (0.0 to 3.2) | 5 | 30, 220 | 8 of 22 |
| Kannada | strict | 18 of 1,200 = 1.5% (0.8 to 2.2) | 0 | 126, 1,200 | 12 of 28 |
| Telugu | gentle | 4 of 195 = 2.1% (0.5 to 4.2) | 0 | 40, 195 | 15 of 20 |
| Odia | gentle | 5 of 234 = 2.1% (0.4 to 4.0) | 0 | 26 and 11 lines with no name, 234 | not planted yet |
| Malayalam | gentle | 6 of 224 = 2.7% (0.5 to 5.3) | 0 | 38, 224 | 12 of 21 |
| Tamil | gentle | 27 of 972 = 2.8% (1.7 to 4.0) | 0 | 150, 972 | 9 of 17 |
| Gujarati | gentle | 8 of 251 = 3.2% (0.8 to 5.9) | 0 | 35, 251 | 9 of 12 |
| Marathi | gentle | 11 of 244 = 4.5% (1.3 to 8.6) | 0 | 35, 244 | 9 of 17 |
| Punjabi | gentle | 12 of 265 = 4.5% (2.3 to 6.8) | 2 | 27 and 10 lines with no name, 265 | not planted yet |

Only Kannada, Tamil and Bengali have 500 right words or more. For the other seven the ranges are wide and they overlap, so this table is not a ranking. The planted slips are spliced clips, not learners, and each count is small (12 to 28 clips from 4 to 11 people). Gujarati has the highest share and also the fewest clips, so its real rate can be anywhere from 47% to 91%. For Kannada and Tamil the ear was tuned on some of the same people, so those two counts are not a clean test.

## Limits

- No native speaker has checked the lines, the near words or the tips yet. Review sheets are in [`content/review`](content/review).
- The tests with planted slips use computer voices or spliced clips. We have no recordings of real adult learners yet.
- The ear treats some pairs as one word by rule (for example only the length of the last vowel differs). It cannot catch those.
- The ear still misses many planted slips (see Measured). We chose few false alarms first.
- Only Kannada and Bengali pass our own bar on real people, and the bar says nothing about missed slips: the ear caught 12 of 28 planted slips in Kannada and 10 of 20 in Bengali. Marathi and Punjabi are the weakest so far (4.5% of right words blamed at once; in Punjabi 11 of 40 right lines got a wrong blame). Seven of the ten tests have under 300 words, so their ranges are wide.
- Outside Kannada the picture of a slip (the lizard on the street) comes up less often: the ear answers "not sure" to many near words there, and then nothing appears. In Gujarati the ear of 25 December caught none of 5 near-word clips; the ear of 26 December catches at least one of them.
- Sarvam allows about 150 listens a minute for one account, so the whole site serves about 30 line checks a minute. When the site is full, or the daily money limit is reached, it says so. It never shows a sample as a real answer.
- The street needs WebGL. A full spoken ride on real phones is not proven yet.

## How this maps to the judging criteria

| Criterion | Where to look |
|---|---|
| Does it work | Play a ride from the link at the top. [`crates/edge/eval/check.py`](crates/edge/eval/check.py) runs 54 checks against a deployed site |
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

MIT licence. Voices, photos, sounds and fonts of other people keep their own: [`CREDITS.md`](CREDITS.md).
