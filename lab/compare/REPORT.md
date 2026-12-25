# Three listeners, the same clips

Measured on 25 December 2026. Strict ear of commit `1e2964f`, Sarvam `saaras:v4`, ElevenLabs `scribe_v3` (its newest model for recorded sound).
Nobody in these clips is a learner, and no native speaker has checked them.

- **Caught:** the listener shows that the wrong word was said. For a whole-line listener: its text does not hold the right word, but the planted word or a third word.
- **Fixed:** the listener writes the word that should be there, so the learner never knows. For the strict ear: it calls the word right.
- **False alarm:** a word that was said right is called a slip.
- What is left over: the listener wrote something far from both words, or the ear said "not sure".

**Two ways to judge, so compare inside one way.** *By letters*: does the text hold the exact word? This is what an app does that grades the written text. It catches more,
and it blames many people who said the word right, because one word has many good spellings. *By the sound rules* of `crates/ear`: spelling and the length of a last vowel are
forgiven. The strict ear works with these rules only, and it listens closer to each word.

| Clips | Listener | Slips caught, by letters | Slips fixed by the listener | False alarms, by letters | Slips caught, by the sound rules | False alarms, by the sound rules |
|---|---|---|---|---|---|---|
| Real people. Slips are spliced clips, not learners | Saaras, whole line | 54% (15 of 28) | 43% (12 of 28) | 16.5% (667 of 4033) | 32% (9 of 28) | 5.1% (204 of 4033) |
| Real people. Slips are spliced clips, not learners | ElevenLabs Scribe, whole line | 57% (16 of 28) | 39% (11 of 28) | 16.8% (677 of 4033) | 39% (11 of 28) | 6.0% (240 of 4033) |
| Real people. Slips are spliced clips, not learners | Strict ear | does not use letters | 57% (16 of 28) | does not use letters | 43% (12 of 28) | 2.6% (104 of 4033) |
| Kannada, day 1. Bulbul voices, not learners | Saaras, whole line | 29% (7 of 24) | 71% (17 of 24) | 16.7% (16 of 96) | 29% (7 of 24) | 0.0% (0 of 96) |
| Kannada, day 1. Bulbul voices, not learners | ElevenLabs Scribe, whole line | 33% (8 of 24) | 67% (16 of 24) | 20.8% (20 of 96) | 33% (8 of 24) | 3.1% (3 of 96) |
| Kannada, day 1. Bulbul voices, not learners | Strict ear | does not use letters | 38% (9 of 24) | does not use letters | 58% (14 of 24) | 0.0% (0 of 96) |
| ElevenLabs voices, not learners | ElevenLabs Scribe, whole line | 61% (49 of 80) | 35% (28 of 80) | 15.6% (46 of 294) | 56% (45 of 80) | 2.4% (7 of 294) |

The same, only the slips where at least one listen of either company wrote the planted word. This drops clips where the voice or the cut did not carry the slip.
It also drops slips that no listener could hear, so the numbers are higher.

| Clips | Listener | Slips caught, by letters | Slips fixed by the listener | Slips caught, by the sound rules |
|---|---|---|---|---|
| Real people. Slips are spliced clips, not learners | Saaras, whole line | 68% (15 of 22) | 27% (6 of 22) | 41% (9 of 22) |
| Real people. Slips are spliced clips, not learners | ElevenLabs Scribe, whole line | 73% (16 of 22) | 23% (5 of 22) | 50% (11 of 22) |
| Real people. Slips are spliced clips, not learners | Strict ear | does not use letters | 45% (10 of 22) | 55% (12 of 22) |
| Kannada, day 1. Bulbul voices, not learners | Saaras, whole line | 41% (7 of 17) | 59% (10 of 17) | 41% (7 of 17) |
| Kannada, day 1. Bulbul voices, not learners | ElevenLabs Scribe, whole line | 47% (8 of 17) | 53% (9 of 17) | 47% (8 of 17) |
| Kannada, day 1. Bulbul voices, not learners | Strict ear | does not use letters | 12% (2 of 17) | 82% (14 of 17) |
| ElevenLabs voices, not learners | ElevenLabs Scribe, whole line | 85% (45 of 53) | 13% (7 of 53) | 77% (41 of 53) |

## Real people, for each language (slips are spliced clips, not learners)

| Language | Listener | Slips caught, by letters | Slips fixed by the listener | False alarms, by letters | Slips caught, by the sound rules | False alarms, by the sound rules |
|---|---|---|---|---|---|---|
| Kannada | Saaras, whole line | 54% (15 of 28) | 43% (12 of 28) | 14.4% (173 of 1200) | 32% (9 of 28) | 4.5% (54 of 1200) |
| Kannada | ElevenLabs Scribe, whole line | 57% (16 of 28) | 39% (11 of 28) | 14.6% (175 of 1200) | 39% (11 of 28) | 5.0% (60 of 1200) |
| Kannada | Strict ear | does not use letters | 57% (16 of 28) | does not use letters | 43% (12 of 28) | 1.5% (18 of 1200) |
| Tamil | Saaras, whole line | not tested | not tested | 21.2% (206 of 972) | not tested | 5.9% (57 of 972) |
| Tamil | ElevenLabs Scribe, whole line | not tested | not tested | 23.4% (227 of 972) | not tested | 8.6% (84 of 972) |
| Tamil | Strict ear | does not use letters | not tested | does not use letters | not tested | 2.8% (27 of 972) |
| Telugu | Saaras, whole line | not tested | not tested | 24.1% (47 of 195) | not tested | 3.1% (6 of 195) |
| Telugu | ElevenLabs Scribe, whole line | not tested | not tested | 13.8% (27 of 195) | not tested | 3.6% (7 of 195) |
| Telugu | Strict ear | does not use letters | not tested | does not use letters | not tested | 2.1% (4 of 195) |
| Malayalam | Saaras, whole line | not tested | not tested | 23.7% (53 of 224) | not tested | 4.9% (11 of 224) |
| Malayalam | ElevenLabs Scribe, whole line | not tested | not tested | 24.1% (54 of 224) | not tested | 5.4% (12 of 224) |
| Malayalam | Strict ear | does not use letters | not tested | does not use letters | not tested | 2.7% (6 of 224) |
| Marathi | Saaras, whole line | not tested | not tested | 14.3% (35 of 244) | not tested | 6.1% (15 of 244) |
| Marathi | ElevenLabs Scribe, whole line | not tested | not tested | 14.8% (36 of 244) | not tested | 6.1% (15 of 244) |
| Marathi | Strict ear | does not use letters | not tested | does not use letters | not tested | 4.5% (11 of 244) |
| Gujarati | Saaras, whole line | not tested | not tested | 10.8% (27 of 251) | not tested | 3.6% (9 of 251) |
| Gujarati | ElevenLabs Scribe, whole line | not tested | not tested | 10.4% (26 of 251) | not tested | 4.0% (10 of 251) |
| Gujarati | Strict ear | does not use letters | not tested | does not use letters | not tested | 3.2% (8 of 251) |
| Bengali | Saaras, whole line | not tested | not tested | 11.8% (27 of 228) | not tested | 2.6% (6 of 228) |
| Bengali | ElevenLabs Scribe, whole line | not tested | not tested | 10.5% (24 of 228) | not tested | 2.6% (6 of 228) |
| Bengali | Strict ear | does not use letters | not tested | does not use letters | not tested | 1.3% (3 of 228) |
| Hindi | Saaras, whole line | not tested | not tested | 6.4% (14 of 220) | not tested | 2.7% (6 of 220) |
| Hindi | ElevenLabs Scribe, whole line | not tested | not tested | 7.3% (16 of 220) | not tested | 1.8% (4 of 220) |
| Hindi | Strict ear | does not use letters | not tested | does not use letters | not tested | 3.6% (8 of 220) |
| Punjabi | Saaras, whole line | not tested | not tested | 16.2% (43 of 265) | not tested | 8.3% (22 of 265) |
| Punjabi | ElevenLabs Scribe, whole line | not tested | not tested | 18.5% (49 of 265) | not tested | 8.7% (23 of 265) |
| Punjabi | Strict ear | does not use letters | not tested | does not use letters | not tested | 5.3% (14 of 265) |
| Odia | Saaras, whole line | not tested | not tested | 17.9% (42 of 234) | not tested | 7.7% (18 of 234) |
| Odia | ElevenLabs Scribe, whole line | not tested | not tested | 18.4% (43 of 234) | not tested | 8.1% (19 of 234) |
| Odia | Strict ear | does not use letters | not tested | does not use letters | not tested | 2.1% (5 of 234) |

## ElevenLabs voices, for each language (computer voices, not learners)

| Language | Listener | Slips caught, by letters | Slips fixed by the listener | False alarms, by letters | Slips caught, by the sound rules | False alarms, by the sound rules |
|---|---|---|---|---|---|---|
| Kannada | ElevenLabs Scribe, whole line | 50% (4 of 8) | 50% (4 of 8) | 0.0% (0 of 28) | 50% (4 of 8) | 0.0% (0 of 28) |
| Tamil | ElevenLabs Scribe, whole line | 75% (6 of 8) | 25% (2 of 8) | 13.3% (4 of 30) | 75% (6 of 8) | 6.7% (2 of 30) |
| Telugu | ElevenLabs Scribe, whole line | 100% (8 of 8) | 0% (0 of 8) | 17.6% (6 of 34) | 100% (8 of 8) | 0.0% (0 of 34) |
| Malayalam | ElevenLabs Scribe, whole line | 88% (7 of 8) | 0% (0 of 8) | 53.6% (15 of 28) | 88% (7 of 8) | 3.6% (1 of 28) |
| Marathi | ElevenLabs Scribe, whole line | 50% (4 of 8) | 50% (4 of 8) | 3.6% (1 of 28) | 50% (4 of 8) | 0.0% (0 of 28) |
| Gujarati | ElevenLabs Scribe, whole line | 25% (2 of 8) | 75% (6 of 8) | 9.4% (3 of 32) | 0% (0 of 8) | 6.2% (2 of 32) |
| Bengali | ElevenLabs Scribe, whole line | 75% (6 of 8) | 25% (2 of 8) | 0.0% (0 of 26) | 50% (4 of 8) | 0.0% (0 of 26) |
| Hindi | ElevenLabs Scribe, whole line | 25% (2 of 8) | 75% (6 of 8) | 11.1% (4 of 36) | 25% (2 of 8) | 2.8% (1 of 36) |
| Punjabi | ElevenLabs Scribe, whole line | 62% (5 of 8) | 12% (1 of 8) | 21.4% (6 of 28) | 62% (5 of 8) | 3.6% (1 of 28) |
| Odia | ElevenLabs Scribe, whole line | 62% (5 of 8) | 38% (3 of 8) | 29.2% (7 of 24) | 62% (5 of 8) | 0.0% (0 of 24) |

## Scribe with key terms

Scribe takes a list of words to listen for. We gave it both words of the near pair, without saying which one is right. This needs a list of the slips that can
happen, and it was not tested on the real recordings.

| Clips | Listener | Slips caught, by letters | Slips fixed by the listener | False alarms, by letters | Slips caught, by the sound rules | False alarms, by the sound rules |
|---|---|---|---|---|---|---|
| Kannada, day 1. Bulbul voices, not learners | ElevenLabs Scribe, whole line | 33% (8 of 24) | 67% (16 of 24) | 20.8% (20 of 96) | 33% (8 of 24) | 3.1% (3 of 96) |
| Kannada, day 1. Bulbul voices, not learners | Scribe, given the two near words | 50% (12 of 24) | 50% (12 of 24) | 19.8% (19 of 96) | 50% (12 of 24) | 4.2% (4 of 96) |
| ElevenLabs voices, not learners | ElevenLabs Scribe, whole line | 61% (49 of 80) | 35% (28 of 80) | 15.6% (46 of 294) | 56% (45 of 80) | 2.4% (7 of 294) |
| ElevenLabs voices, not learners | Scribe, given the two near words | 65% (52 of 80) | 32% (26 of 80) | 9.9% (29 of 294) | 60% (48 of 80) | 1.0% (3 of 294) |

## Run it again

The tables, from the stored answers. No key and no money. The answers on real people are kept outside the repository (see `../human/REPORT.md`, "Clean sets are kept
apart"), so without a run of your own these rows come from the counts in `report.json`:

```
lab/human/build_ear.sh $(cat lab/human/EAR_VERSION) && python3 lab/compare/report.py
```

From the sound. It needs `SARVAM_API_KEY` and `ELEVENLABS_API_KEY`, and the clips of `../human`:

```
cd lab/compare
./run.sh learners.py            # makes the ElevenLabs clips
./run.sh listen.py right kn-clean ta-clean te ml mr gu bn hi pa od
./run.sh listen.py splices
./run.sh listen.py learners
./run.sh listen.py day1         # the clips come from ../strict-ear/gen.py: put them in cache/day1
```

## How the listeners were called

- **Saaras:** `mode=transcribe`, the language given, word times on. It is the first listen of the ear.
- **Scribe:** `scribe_v3`, the language given, word times on, audio events off, temperature 0, no key terms. The docs list all ten languages.
- **Strict ear:** the loop of the product: the whole line, each word with a neighbour, then the words in doubt alone. It needs 6 to 7 listens for a line, the others need 1.

## Not checked

- Learners. Every slip here is spliced or comes from a computer voice.
- The strict ear on top of Scribe. The ear was tuned on Saaras, so this table says nothing about which company has the better speech-to-text in general.
- Scribe with `no_verbatim`, Scribe v3 Live, and key terms on the real recordings.
- Common Voice, FLEURS and OpenSLR sentences may be in the training data of either company.

## Cost

ElevenLabs: 1230 listens, 75 minutes of sound, 3180 characters of speech. The Sarvam cost is in `../human/cost.json`, this test included.
