# Can Saaras v4 hear the 12 other languages?

Assamese, Urdu, Nepali, Konkani, Kashmiri, Sindhi, Sanskrit, Santali, Manipuri, Bodo, Maithili and Dogri. Sarvam has no voice for them, so Survive India can only listen. Before we let a player try, we asked: what does speech-to-text write when a real person speaks?

We sent 205 short clips of real people to Saaras v4 (`saaras:v4`, mode `transcribe`, with the language code) on 25 and 26 December 2026. No clip is a computer voice.

## What came back

- **Every one of the 205 clips got an answer with text.**
- **Speed:** 0.25 seconds for the middle call, 0.70 for the slowest, from a server in Hyderabad. That is the whole call, for clips of 2 to 20 seconds.
- **Word error is very uneven:** 3% on the ten Urdu clips of free talk, 53% on the ten Dogri clips of the same set.

Ten clips are few. This table says what happened with these clips. It does not say that a language works.

| Language | Script that Saaras wrote | Set | Clips | People | Word error | Letter error | Clips with no error |
|---|---|---|---|---|---|---|---|
| Urdu | Arabic | Indic DiarBench **S** (free talk in online meetings) | 10 | 4 | 3% | 3% | 8 |
| Urdu | Arabic | Google FLEURS, dev (read sentences) | 10 | not named | 11% | 4% | 3 |
| Assamese | Bengali-Assamese | Indic DiarBench **S** (free talk in online meetings) | 10 | 6 | 10% | 5% | 2 |
| Assamese | Bengali-Assamese | Google FLEURS, dev (read sentences) | 10 | not named | 17% | 5% | 3 |
| Konkani | Devanagari | Indic DiarBench **S** (free talk in online meetings) | 10 | 4 | 18% | 6% | 3 |
| Konkani | Devanagari | Meta Omnilingual ASR Corpus (answers in their own words) | 10 | 4 | not counted | not counted |  |
| Sindhi | Devanagari | Indic DiarBench **S** (free talk in online meetings) | 10 | 6 | 23% | 8% | 0 |
| Sindhi | Devanagari | Google FLEURS, dev (read sentences) | 10 | not named | not counted | not counted |  |
| Sanskrit | Devanagari | Indic DiarBench **S** (free talk in online meetings) | 10 | 4 | 23% | 4% | 2 |
| Sanskrit | Devanagari | Su-srota, in_the_wild_test (recited lines) | 10 | not named | 36% | 7% | 4 |
| Nepali | Devanagari | Indic DiarBench **S** (free talk in online meetings) | 10 | 4 | 21% | 8% | 2 |
| Nepali | Devanagari | Google FLEURS, dev (read sentences) | 10 | not named | 34% | 16% | 1 |
| Santali | Ol Chiki | Indic DiarBench **S** (free talk in online meetings) | 10 | 5 | 24% | 12% | 2 |
| Santali | Ol Chiki | Mozilla Common Voice 22.0, test (read sentences) | 10 | 8 | 24% | 14% | 3 |
| Bodo | Devanagari | Indic DiarBench **S** (free talk in online meetings) | 10 | 4 | 26% | 7% | 1 |
| Bodo | Devanagari | Meta Omnilingual ASR Corpus (answers in their own words) | 3 | 1 | not counted | not counted |  |
| Kashmiri | Arabic | Indic DiarBench **S** (free talk in online meetings) | 10 | 5 | 37% | 17% | 0 |
| Kashmiri | Arabic | Meta Omnilingual ASR Corpus (answers in their own words) | 2 | 2 | not counted | not counted |  |
| Maithili | Devanagari | Indic DiarBench **S** (free talk in online meetings) | 10 | 4 | 44% | 16% | 0 |
| Maithili | Devanagari | RESPIN, test (read sentences) | 10 | not named | 46% | 12% | 0 |
| Manipuri | Meetei Mayek | Indic DiarBench **S** (free talk in online meetings) | 10 | 5 | 48% | 22% | 0 |
| Dogri | Devanagari | Indic DiarBench **S** (free talk in online meetings) | 10 | 5 | 53% | 25% | 0 |

**S** = the set was made by Sarvam, who also makes Saaras. The makers say that a machine wrote the first draft of the text and people corrected it. Both can make the number look better than it is. Where a language has a second set, look at that one too. For Assamese, Nepali, Sanskrit and Urdu the second set gave a higher error. For Maithili and Santali it was about the same. The two sets also hold different speech (free talk and read lines), so the gap has more than one possible cause.

**not counted** = the reference text does not match the sound or its usual spelling, so a word error would mean nothing:

- Konkani, Meta Omnilingual ASR Corpus: the reference spells many words another way than the books do.
- Sindhi, Google FLEURS, dev: the reference is in Arabic script and Saaras writes Devanagari, so no word can be counted.
- Bodo, Meta Omnilingual ASR Corpus: the reference does not use the usual spelling of Bodo.
- Kashmiri, Meta Omnilingual ASR Corpus: the reference of the first clip is another text than the speech.

We saw the mismatches in Konkani, Bodo and Kashmiri after the answers came back, so the choice was not blind. The error with them counted was higher, not lower: 0.73 for Konkani, 1.0 for Bodo, 0.96 for Kashmiri.

**not named** = the set does not say who speaks. It can be one person or ten.

Manipuri and Dogri have Sarvam's own set only. We found no second open set of real people for them.

## How the errors are counted

Word error = (words changed + missing + added) / words in the reference, with all clips of a set together. Letter error is the same over letters, without the spaces.

Before the count, both sides lose punctuation of every script, brackets, invisible marks and capital letters, and go to Unicode NFC. Arabic script also loses its vowel marks, and the two shapes of yeh, kaf and heh count as one. Nothing else is forgiven. So another spelling of the same word is an error, and Dogri, Maithili, Konkani, Bodo and Kashmiri have many words with more than one spelling. The letter error is the fairer number for them.

What we saw when we read the answers (we do not speak these languages):

- **Dogri:** many errors are a Hindi word in place of the Dogri one (होर became और, रुट्टी became रोटी). For a game about small sounds this matters: Saaras can "repair" the word that the player said.
- **Manipuri:** one clip is English speech. The reference has it in Meetei Mayek, Saaras wrote it in Latin letters.
- **Sindhi:** Saaras wrote Devanagari even for the FLEURS clips, whose own text is in Arabic script.

## How the clips were chosen

The rule was fixed before we saw an answer. Indic DiarBench: the turns in their order, 3 to 8 seconds, 5 words or more, no noise tag, no digit, no English, nobody else talking, and one turn from each speaker before a second one. Where that gave fewer than ten, a wider rule filled the rest (2 to 12 seconds, 4 words or more, English allowed): clips by the wider rule: Urdu 1, Sindhi 5, Nepali 4, Bodo 1, Manipuri 6, Dogri 5. For Bodo and Kashmiri the Omnilingual clips are long, so we sent 3 and 2 of them to save money.

The rules in full are at the top of `fetch_talk.py` and `fetch_read.py`. Sets, makers and licences: `ATTRIBUTION.md`.

## Scripts and fonts, for a screen

| Language | Script to show | Direction | Font | Other scripts people use |
|---|---|---|---|---|
| Assamese | Bengali-Assamese (with ৰ and ৱ) | left to right | Noto Sans Bengali | |
| Urdu | Arabic, Nastaliq style | **right to left** | Noto Nastaliq Urdu | |
| Kashmiri | Arabic, Nastaliq style, with vowel marks | **right to left** | Noto Nastaliq Urdu | Devanagari, Sharada |
| Nepali, Sanskrit | Devanagari | left to right | Noto Sans Devanagari | |
| Konkani | Devanagari | left to right | Noto Sans Devanagari | Roman, Kannada, Malayalam |
| Sindhi | Devanagari (with ॻ ॼ ॾ ॿ) | left to right | Noto Sans Devanagari | Arabic |
| Bodo | Devanagari | left to right | Noto Sans Devanagari | Roman, Bengali-Assamese |
| Maithili | Devanagari | left to right | Noto Sans Devanagari | Tirhuta, Kaithi |
| Dogri | Devanagari | left to right | Noto Sans Devanagari | Dogra, Arabic |
| Santali | Ol Chiki | left to right | Noto Sans Ol Chiki | Bengali, Devanagari, Odia, Roman |
| Manipuri | Meetei Mayek | left to right | Noto Sans Meetei Mayek | Bengali |

"Script to show" is the one that Saaras wrote for our clips, so that a player sees one script everywhere. We did not look at these fonts on a screen.

Ends of lines: Manipuri comes with `꯫`, Urdu and Kashmiri with `۔` and `،`, Santali with `_` or `।`. Santali and Dogri number words came back as digits in some clips. Assamese and Bodo have a plain `'` inside words.

## Word pairs and phrases

`content/gentle/` has one file for each language: 8 to 12 pairs that a learner mixes up, and ten phrases to survive with. Each pair and phrase names its sources. The meanings of the words were checked by a program against Wiktionary or IndoWordNet, and seven that the dictionary says in other words were read by hand.

- **No native speaker has checked any of them.**
- A phrase is `found` (the source has the line), `respelled` (the source has it in another spelling or in Roman letters) or `built` (we made it from words that the sources have). Of the 120: 42 found, 21 respelled, 57 built.
- Nobody has asked the ear about the pairs yet, and no person has said them to Saaras. The clips of this test do not hold them.

As a second opinion we asked Sarvam-Translate for the English of all 120 phrases. It is not a source. Most lines came back with the meaning that we gave. These did not, and a native speaker should look at them first:

| Language | Phrase | We mean | Translate said | What we did |
|---|---|---|---|---|
| Bodo | फाइखाना बबेयाव? | Where is the toilet? | Where is the payment? | kept: IndoWordNet has the word as toilet |
| Bodo | साबायखर। | Thank you | The bank. | kept: the Bodo lesson has it |
| Konkani | देव बरें करूं। | Thank you | I will do well. | kept: word for word it is "may God do good", and the source gives it as thank you |
| Kashmiri | بہٕ چھُس نہٕ زانان۔ | I don't understand | I don't know. | kept: the verb means both in Wiktionary |
| Manipuri | ꯉꯥꯛꯄꯤꯒꯅꯤ꯫ | Sorry, excuse me | I will excuse you. | kept: Wikivoyage has it for "begging pardon" |
| Sanskrit | मास्तु। | No, I do not want it | No problem. | kept: the source has it |
| Santali | ᱥᱟᱨᱦᱟᱣ! | Thank you | Congratulations! | kept: Tatoeba has it as thanks |
| Santali | ᱱᱚᱰᱮ ᱛᱷᱩᱢ ᱢᱮ᱾ | Stop here | Smile here. | changed to ᱱᱚᱰᱮ ᱛᱷᱩᱢᱚᱜ ᱢᱮ᱾, the form in the Tatoeba sentences. The new line was not asked again |
| Sindhi | हिते रोकियो। | Stop here | I'm stopping here. | kept |
| Sindhi | महिरबानी। | Thank you | Excuse me. | kept: the source has it |
| Sindhi | मूंखे न खपे। | I do not want it | I can't afford it. | kept: the source has it |

## What we did not check

- No native speaker heard a clip, read an answer, or checked a pair or a phrase.
- No noisy street, no phone microphone, no learner with an accent. All clips are people who speak the language, in a meeting or reading a line.
- No single words. A player will say one word or a short phrase, and the clips hold 4 words or more.
- We did not try the other modes of Saaras, or the call without a language code.
- The ear did not judge these clips. `cache/index.json` on our machine has all 205 (clip, reference, what Saaras wrote), so it can.

## Money

13.94 rupees at the list price: 205 calls to Saaras v4 (1,205 seconds, 10.65 rupees) and 12 calls to Sarvam-Translate (3.29 rupees). One line for each call is in `cost.json`.

## Run it again

```sh
python3 -I fetch_talk.py as-IN ur-IN        # the free talk, for any of the 12
python3 -I fetch_read.py                    # the other sets
python3 -I hear.py diarbench 10 as-IN ur-IN # needs SARVAM_API_KEY, costs money, answers are kept
python3 -I score.py                         # free
```
