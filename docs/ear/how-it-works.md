# How it works

Speech-to-text is built to understand people. In a whole sentence it writes the word that makes sense, also when the speaker said another one. That is right for a transcript, and it hides the slip that a teacher wants to hear.

One example, in a computer voice: the line has ಇಲ್ಲಿ (here), and the speaker says ಇಲಿ (rat). For the whole line Saaras wrote ಇಲ್ಲಿ. For three close listens it wrote ಇಲಿ, ಇಲಿ and ಇಲಿ. [All four answers](../../lab/proof/one-slip.json).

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

Run this in `packages/strict-ear` after `npm install`. It needs no key.

```bash guest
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
| 1 | A word with a known near word that is one small change away, alone, `mode=verbatim` | One neighbour can be enough to hide a slip. See below |
| 2 | Only a word in doubt, alone, two times: in `transcribe`, and in `verbatim` | A second and a third opinion. A word that was already heard alone in `verbatim` is cut tighter this time, and the two listens count as one opinion when they wrote the same word: they are almost the same sound. Only for a known near word do both count |

**Words with a known near word.** "ನಮ್ಮ ಹಲ್ಲಿ" is "our lizard". Speech-to-text writes "ನಮ್ಮ ಹಳ್ಳಿ", our village, because people say that more often. So the ear has a list of 542 pairs of real words that sound alike ([known.txt](../../crates/ear/src/known.txt)). They are the word pairs of the game, without 11 pairs that we took off by hand (see below). When the two words differ by one small change, the ear hears the word alone from the start. For them, a listen that holds a neighbour cannot clear the speaker. [narrow.py](../../lab/bench/narrow.py) is the test that showed this.

Some pairs of the game are further apart: పల్లె (village) and పల్లి (lizard), or રસ્તો (road) and સસ્તો (cheap). Such a slip shows in the line, so these words cost no listen of their own. For a word that is
not on the list, a change that big is only "not sure". For a pair on the list, both are real words, so three listens that wrote
the same near word can call it a slip. One close listen that heard the right word takes the side of the speaker, alone or with a neighbour: no neighbour
can hide a change that big. For 19 of the 542 pairs the two words are too far apart, such as কম (less) and দম (breath) in Bengali. There the
ear says only "not sure", also when three listens agree.

A last vowel melts into the next word when that word starts with a vowel. A person who says "வேலை இருக்கு" (veelai irukku, there is work) right
can sound like "வேலி இருக்கு" (veeli irukku, there is a fence), also in a listen to the word alone, because it ends at that place. So there the
last vowel needs a witness: the whole line, or the listen with the word before, wrote the near word too. 68 lines of the game have a word like
this, and in 7 of them a right speaker could be blamed before. The price: when the whole line repairs such a slip, the ear only asks.

**Pairs that the ear may not blame.** They stay in the game as pairs to learn, and they are not on the list. The reasons are in [known.py](../../lab/bench/known.py):

- मैं (I) and में (in), Hindi. They are in almost every line, and each would cost one more listen. The words तो and दो, है and हैं get no extra listen for the same reason: they are not on the list, and the ear misses more slips in them.
- ಅಕ್ಕಿ and ಹಕ್ಕಿ, ಆಡು and ಹಾಡು, ಇಡಿ and ಹಿಡಿ, ಏಳು and ಹೇಳು. People who speak Kannada fast drop the h. It is normal speech.
- Two forms of one word, or one word for some speakers: ઘર and ઘેર, पत्ता and पत्ते (Marathi), शाम and श्याम, ਵਾਲ and ਬਾਲ, মাছ and মাস.
- અહીં and દહીં. The word before can give the d.

All listens of one round run at the same time. Each piece gets 0.25 seconds of silence at both ends, because speech-to-text loses sounds at a hard edge.

## 3. Compare sounds, not letters

Each word becomes a row of sounds, with rules for each language: the vowel that Hindi does not say, the k and g of Tamil, two words that run together. Two spellings of one sound are the same word. So are two ways to store one letter: Unicode has য় whole and in parts, and speech-to-text writes both. The same rule holds for ऴ in Hindi and Marathi. It also changes one rare case: ಳ (Kannada), ળ (Gujarati) or ଳ (Odia) with an added dot was the same letter for the ear, and is a near letter now. Those three languages do not write that dot. A difference gets a name (`retroflex`, `length`, `double` and so on) and a place in the word.

Some rules help one language and hurt another. Each of these is a setting with a name, in `crates/ear/src/settings.rs`, so you can see which language has which rule. Of the ten measured languages, only Hindi differs from the rest today:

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

For a word with a known near word, the second rule is different: at least two listens of the word alone wrote the near word, and no listen of the word alone heard the right one. What a listen with a neighbour wrote does not clear the speaker when the change is small. When it is big, it does.

There is one more case: another word altogether. If the whole line and two close listens wrote the same other word, and no close listen heard the right one, that is a slip too.

Everything else is `unsure`. That includes a split: when only two listens wrote the right word, and as many or more wrote one and the same likely slip, the ear does not pass the word. If all close listens of a word failed, for example at the rate limit, the word is `unsure` too. `unsure` never lowers the score.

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
| Santali, in Ol Chiki | ᱚ and ᱳ. ᱬ and ᱱ. ᱣ and ᱩ, ᱭ and ᱤ after a vowel. At the end of a word ᱜ and ᱠ, and the same for the other stops. ᱲ and ᱨ, because Saaras writes ᱟᱨᱟᱜ for ᱟᱲᱟᱜ | the dot of ᱟᱹ, long vowels |
| Manipuri, in Meetei Mayek | a closed letter and an open one with ꯭ (ꯛ and ꯀ꯭). ꯩ and ꯏ after a bare consonant, and the same for ꯧ and ꯎ | tones, and the bare vowel after ꯔ or ꯁ at the end of a word |
| Urdu | ت and ط. س, ص and ث. ز, ذ, ض and ظ. ہ and ح. ک and ق, گ and غ, کھ and خ, پھ and ف. ڑ and ڈ. لئے and لیے. ہ and ا at the end of a word, so شکریہ and شکریا too, but not رویہ and رویا. ہ and ھ after ن, م, ل and ر: منہ and منھ. ی and ے inside a word. ں and ن before a stop. So a word in one piece or in two is one word: کیونکہ and کیوں کہ, بیشک and بے شک. The small alef and ا: رحمٰن and رحمان | ع, a short vowel, and the choice of vowel for و and ی in the middle of a word |
| Kashmiri | the same letters as Urdu, and چ and ژ | every vowel, and the soft consonants (ؠ, ۍ) |

**Urdu and Kashmiri have a limit that no code can remove.** The Arabic script leaves out short vowels, so "is" and "us" are the same
letters. In Kashmiri, Saaras writes the vowel marks in another way each time, so the ear judges the consonants only. Roman text in Urdu is
a rough guide for the same reason: کتاب comes out as "kataab", and شیر is "shiir" for the lion and for the milk.
The ear still says "not sure", never "slip", for some Urdu words that people write in two ways, such as جاؤ and جاو, or اعلیٰ and اعلا.
The same for ن and م before ب and پ, as in گنبد and گمبد: the script does not show if a vowel stands between the two letters.
Everywhere else ن for م is a slip: مگر and نگر.

A nasal before another consonant can be written in many ways. In Nepali and Maithili the sign (ं, ँ) and the letters count as one before every
consonant: घण्टा and घंटा, सन्सार and संसार, सम्विधान and संविधान. In Bodo and Assamese they count as one before a stop, and before a letter
that is said as s or z.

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
| Assamese | 257 | 39 | 6 | 21 | 12 |
| Sindhi | 205 | 23 | 2 | 8 | 13 |
| Santali | 195 | 24 | 9 | 0 | 15 |
| Manipuri | 91 | 18 | 0 | 7 | 11 |
| Urdu | 291 | 7 | 2 | 0 | 5 |
| Kashmiri | 260 | 53 | 41 | 0 | 12 |

The 7 words of Manipuri are one English sentence that the text has in Meetei Mayek and Saaras wrote in English letters. The rule for
English words joins them, and every language has that rule.

Of the 21 Assamese words that a Bengali rule joins, 16 differ in no letter that a person can see: they hold the letter য় in one Unicode code or in two.

"Still two words" holds real mistakes of speech-to-text, readers who said another word, and spellings that no rule knows. We did not sort
them. Some rules above were chosen on these same words, so this is no test. It says nothing about how often the ear blames a right word.

Open questions. We do not know these, and only a person who speaks the language can answer:

- **Dogri:** is ढ़ a tone, as we treat it? Is शहर said like शैर?
- **Assamese:** is ক্ষ said kh? Is স still "s" in a cluster such as স্কুল? Do ৱ and ব mix? Is "xotz" a good Roman text for সত্য?
- **Konkani:** the nasal sign at the end of a word is not judged, and that very likely hides real slips: ते and तें (they, it), करता and करतां
  (he does, I do), केले and केलें. This is the grammar knowledge of a reviewer, no speaker checked it. We leave the sign out because Saaras
  itself writes and drops it.
- **Sanskrit:** is रामः said "raamaha"? How is ः said inside दुःख, and the dot before s or h?
- **Maithili:** is ष said kh, and य said j?
- **Bodo:** how is the last vowel of बर' said, and the letter च?
- **Sindhi:** can a nasal vowel alone change a word? Do short and long i and u change a word?
- **Santali:** the books have two sounds for ᱚ and ᱳ, and a vowel of its own for ᱟᱹ. Saaras mixes the letters of each pair, so we do not judge them. Nor do we judge ᱲ against ᱨ, for the same reason. This does hide real pairs: ᱫᱟᱞ (to hit) and ᱫᱟᱹᱞ (lentils) are one word for the ear, so it says "right" for both. How many more are there?
- **Manipuri:** is "ei" said like ꯦ? When is the bare vowel after a last ꯔ or ꯁ said? Roman text writes it each time ("manipura" for ꯃꯅꯤꯄꯨꯔ).
- **Urdu and Kashmiri:** is it right to let ق pass as ک, and غ as گ? Careful speakers keep them apart. In Kashmiri, is a soft consonant heard well enough to judge it?

The ten measured languages did not change. The old and the new program gave the same answers to 41,599 requests: all that the
bench had kept, and every word pair of the game, also with the four Sindhi letters put into Hindi, Marathi and English text
(`lab/bench/same.py`, counts in `lab/bench/SAME.md`). Outside Sindhi the ear skips those letters, as before.

## What the ear does not hear today

- **Hindi:** संसार (world) said without its nasal sound, ससार, is the same word for the ear. It is a hole, and we left it: a change here moves a language that is already measured.

## What was not checked

- The tests use computer voices. A voice does not always say the planted slip, and a computer voice is cleaner than a person on a street.
- The same speech-to-text judges the test clips. The rate says how many slips the ear reports out of those that speech-to-text can hear at all.
- No native speaker has checked the sound rules, the near words or the tips.
- A word that is skipped can come back as `unsure` in place of `missing`, when the next word sounds a little like it.
