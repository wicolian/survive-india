# The strict ear on real human voices

Measured on 25 and 26 December 2026 with the ear of commit `abdb92c` and Sarvam speech-to-text `saaras:v4`.
The recordings are of real people. No native speaker has checked a recording, a word pair or a verdict for us yet.

## Short answer

- **Fair to people, Kannada, clean test:** 126 people whom nobody tuned the ear on read 150 lines, 1200 words. The ear called 18 words a slip that were
  said right: **1.5% of words** (95% interval 0.8 to 2.2). **11.3% of lines** had a false alarm (6.5 to 16.4). "Not sure": 5.7% of words (4.2 to 7.2).
  Of these 18 words the game blames the speaker for **18** and asks for **0** once more, without blame.
  What this is: adults reading aloud in a quiet room. What it is not: learners, a street, or a phone.
- **Fair to people, Tamil, clean test:** 150 people whom nobody tuned the ear on read 150 lines, 972 words. The ear called 27 words a slip that were
  said right: **2.8% of words** (95% interval 1.7 to 4.0). **15.3% of lines** had a false alarm (10.0 to 21.3). "Not sure": 6.2% of words (4.8 to 7.6).
  Of these 27 words the game blames the speaker for **27** and asks for **0** once more, without blame.
  What this is: adults reading aloud in a quiet room. What it is not: learners, a street, or a phone.
- **8 other languages, also not tuned on:** 59 of 2136 words = **2.8%**, and 51 of 369 lines = 13.8%.
- **Planted slips in a real voice:** 157 splices in 8 languages. The ear caught 84: **54%** (for 2 of them the game asks once more, for the rest it says the slip at once). The plain transcript wrote the right word for 60, so it hid **38%** of the slips. These are spliced clips, not learners.
  26 of these splices are pairs that the ear treats as one word by rule, most of them with only the length of the last vowel changed. It cannot catch those. Of the other 131 it caught 84: **64%**.

## Caught and false alarms together (ear `abdb92c`)

| Language | Spliced slips caught | Without the pairs that the ear treats as one word | Slips that plain Saaras hid | False alarms, words said right | 95% interval | Lines with a false alarm | Not sure | Clean test for false alarms? |
|---|---|---|---|---|---|---|---|---|
| Kannada | **43%** (12 of 28) | 12 of 12 | 43% (12) | **1.5%** (18 of 1200) | 0.8 to 2.2 | 11.3% (17 of 150) | 5.7% | yes |
| Tamil | **53%** (9 of 17) | 9 of 13 | 41% (7) | **2.8%** (27 of 972) | 1.7 to 4.0 | 15.3% (23 of 150) | 6.2% | yes |
| Telugu | **75%** (15 of 20) | 15 of 18 | 15% (3) | **2.1%** (4 of 195) | 0.5 to 4.2 | 10.0% (4 of 40) | 7.7% | yes |
| Malayalam | **57%** (12 of 21) | 12 of 21 | 33% (7) | **2.7%** (6 of 224) | 0.5 to 5.3 | 12.5% (5 of 40) | 5.4% | yes |
| Marathi | **53%** (9 of 17) | 9 of 16 | 29% (5) | **4.5%** (11 of 244) | 1.3 to 8.6 | 17.5% (7 of 40) | 6.1% | yes |
| Gujarati | **75%** (9 of 12) | 9 of 12 | 33% (4) | **3.2%** (8 of 251) | 0.8 to 5.9 | 15.0% (6 of 40) | 4.0% | yes |
| Bengali | **50%** (10 of 20) | 10 of 20 | 35% (7) | **0.6%** (3 of 503) | 0.0 to 1.4 | 3.4% (3 of 89) | 8.0% | yes |
| Hindi | **36%** (8 of 22) | 8 of 19 | 68% (15) | **3.6%** (8 of 220) | 1.6 to 6.0 | 20.0% (8 of 40) | 9.5% | yes |

**The limit:** 8 languages, 3809 words that people read aloud from a page. The slips are spliced clips, not learners, about 20 to 30 for each language, so a difference between two languages
can be chance. No learner, phone or street was tested, and no native speaker has checked the words.


## Before and after the last changes of the ear (`34b6deb`, `ba11efc`, `1e2964f`, `abdb92c`)

The change in `ba11efc`: a word with a known near word (village and lizard) is also heard alone from the start, and a neighbour cannot clear it any more. The change in `84f7cf2`: the book form that speech-to-text writes for a spoken Kannada word is the same word. The change in `6fee564`: each slip says its proof. "Together": also a listen with a neighbour, or the line, wrote the wrong word. Then the game blames. "Alone": only the listens to the word alone did. Then the game blames nobody and asks for that one word once more. The change in `abdb92c`: when only two listens wrote the right word, and as many wrote one and the same likely slip, the word is "not sure". Before, it passed as right. Same recordings for all.

| Test | Ear `34b6deb` | Ear `ba11efc` | Ear `1e2964f` | Ear `abdb92c` |
|---|---|---|---|---|
| Planted slips caught, computer voices | 11 of 24 (**46%**) | 14 of 24 (**58%**) | 14 of 24 (**58%**) | 14 of 24 (**58%**) |
| Of these: the game asks once more | 0 | 0 | 4 | 4 |
| Planted slips caught, Kannada, spliced into real voices | 11 of 28 (**39%**) | 12 of 28 (**43%**) | 12 of 28 (**43%**) | 12 of 28 (**43%**) |
| Of these: the game asks once more | 0 | 0 | 0 | 0 |
| Caught, without the pairs that the ear treats as one word | 11 of 12 (**92%**) | 12 of 12 (**100%**) | 12 of 12 (**100%**) | 12 of 12 (**100%**) |
| Right words blamed, Kannada, clean test | 17 of 1200 (**1.4%**) | 17 of 1200 (**1.4%**) | 18 of 1200 (**1.5%**) | 18 of 1200 (**1.5%**) |
| The same set, right words asked once more | 0 of 1200 (**0.0%**) | 0 of 1200 (**0.0%**) | 0 of 1200 (**0.0%**) | 0 of 1200 (**0.0%**) |
| The same set, lines with blame | 16 of 150 (**10.7%**) | 16 of 150 (**10.7%**) | 17 of 150 (**11.3%**) | 17 of 150 (**11.3%**) |
| The same set, not sure, words | 65 of 1200 (**5.4%**) | 65 of 1200 (**5.4%**) | 63 of 1200 (**5.2%**) | 68 of 1200 (**5.7%**) |
| The same set, listens | 1021 | 1036 | 1035 | 1035 |
| Right words blamed, Tamil, clean test | 27 of 972 (**2.8%**) | 27 of 972 (**2.8%**) | 27 of 972 (**2.8%**) | 27 of 972 (**2.8%**) |
| The same set, right words asked once more | 0 of 972 (**0.0%**) | 0 of 972 (**0.0%**) | 0 of 972 (**0.0%**) | 0 of 972 (**0.0%**) |
| The same set, lines with blame | 23 of 150 (**15.3%**) | 23 of 150 (**15.3%**) | 23 of 150 (**15.3%**) | 23 of 150 (**15.3%**) |
| The same set, not sure, words | 59 of 972 (**6.1%**) | 59 of 972 (**6.1%**) | 59 of 972 (**6.1%**) | 60 of 972 (**6.2%**) |
| The same set, listens | 916 | 920 | 920 | 920 |
| Right words blamed, Kannada, voices the ear was tuned on | 9 of 753 (**1.2%**) | 9 of 753 (**1.2%**) | 9 of 753 (**1.2%**) | 9 of 753 (**1.2%**) |
| The same set, right words asked once more | 0 of 753 (**0.0%**) | 0 of 753 (**0.0%**) | 0 of 753 (**0.0%**) | 0 of 753 (**0.0%**) |
| The same set, lines with blame | 9 of 150 (**6.0%**) | 9 of 150 (**6.0%**) | 9 of 150 (**6.0%**) | 9 of 150 (**6.0%**) |
| The same set, not sure, words | 36 of 753 (**4.8%**) | 35 of 753 (**4.6%**) | 35 of 753 (**4.6%**) | 36 of 753 (**4.8%**) |
| Right words blamed, Tamil, voices the ear was tuned on | 3 of 265 (**1.1%**) | 5 of 265 (**1.9%**) | 3 of 265 (**1.1%**) | 3 of 265 (**1.1%**) |
| The same set, right words asked once more | 0 of 265 (**0.0%**) | 0 of 265 (**0.0%**) | 1 of 265 (**0.4%**) | 1 of 265 (**0.4%**) |
| The same set, lines with blame | 3 of 50 (**6.0%**) | 4 of 50 (**8.0%**) | 3 of 50 (**6.0%**) | 3 of 50 (**6.0%**) |
| The same set, not sure, words | 15 of 265 (**5.7%**) | 13 of 265 (**4.9%**) | 14 of 265 (**5.3%**) | 14 of 265 (**5.3%**) |

**Read this before you quote it.** The slips with computer voices are the first set of the project. 5 of their 8 word pairs stand in the ear's own list of known pairs since `ba11efc`, so the higher number there is no
clean proof. And in the clean Kannada set only 11 of 1200 words have a known near word (Tamil: 4 of 972). So these sets show that nothing else broke. They cannot show what the change costs.
No rule on these listens can tell a hidden slip from a right word that was cut out of fast speech: the neighbour listen writes the right word in both, and the listens alone write the near word in both.
That is why the game asks and does not blame there. "Asked once more" is not free: a speaker who was right must say the word again and sees one wrong picture.
"Together" is not "certain" either: most false alarms on real people are of that kind.

In all sets of this page together, the proof "alone" stood under 4 planted slips and under 11 right words. That is why the game asks and does not blame.


**The cost, on the words that the change is about.** For this we took new lines from the same clean archives. Each one holds a word from the list of known pairs, and a real person said it right. The rule for the choice stands in `known.py` and was fixed before the first listen. Only these words are counted.

| Language | Ear | Lines | Words with a known near word, said right | Blamed (count; 95% interval) | Asked once more (count; 95% interval) | Not sure (count; 95% interval) | Listens |
|---|---|---|---|---|---|---|---|
| Kannada | `34b6deb` | 56 | 57 (23 different) | **0.0%** (0; 0.0 to 6.3) | **0.0%** (0; 0.0 to 6.3) | **1.8%** (1; 0.0 to 5.6) | 118 |
| Kannada | `ba11efc` | 56 | 57 (23 different) | **0.0%** (0; 0.0 to 6.3) | **0.0%** (0; 0.0 to 6.3) | **3.5%** (2; 0.0 to 9.1) | 183 |
| Kannada | `84f7cf2` | 56 | 57 (23 different) | **0.0%** (0; 0.0 to 6.3) | **0.0%** (0; 0.0 to 6.3) | **3.5%** (2; 0.0 to 9.1) | 183 |
| Kannada | `6fee564` | 56 | 57 (23 different) | **0.0%** (0; 0.0 to 6.3) | **0.0%** (0; 0.0 to 6.3) | **3.5%** (2; 0.0 to 9.1) | 183 |
| Kannada | `7819df9` | 56 | 57 (23 different) | **0.0%** (0; 0.0 to 6.3) | **0.0%** (0; 0.0 to 6.3) | **3.5%** (2; 0.0 to 9.1) | 183 |
| Kannada | `1e2964f` | 56 | 57 (23 different) | **0.0%** (0; 0.0 to 6.3) | **0.0%** (0; 0.0 to 6.3) | **3.5%** (2; 0.0 to 9.1) | 183 |
| Kannada | `abdb92c` | 56 | 57 (23 different) | **0.0%** (0; 0.0 to 6.3) | **0.0%** (0; 0.0 to 6.3) | **5.3%** (3; 0.0 to 12.3) | 183 |
| Tamil | `34b6deb` | 80 | 81 (26 different) | **2.5%** (2; 0.0 to 6.3) | **0.0%** (0; 0.0 to 4.5) | **4.9%** (4; 1.2 to 9.8) | 194 |
| Tamil | `ba11efc` | 80 | 81 (26 different) | **4.9%** (4; 1.2 to 10.3) | **0.0%** (0; 0.0 to 4.5) | **8.6%** (7; 3.7 to 14.6) | 289 |
| Tamil | `84f7cf2` | 80 | 81 (26 different) | **4.9%** (4; 1.2 to 10.3) | **0.0%** (0; 0.0 to 4.5) | **8.6%** (7; 3.7 to 14.6) | 289 |
| Tamil | `6fee564` | 80 | 81 (26 different) | **2.5%** (2; 0.0 to 6.3) | **2.5%** (2; 0.0 to 6.3) | **7.4%** (6; 2.5 to 13.5) | 289 |
| Tamil | `7819df9` | 80 | 81 (26 different) | **2.5%** (2; 0.0 to 6.3) | **2.5%** (2; 0.0 to 6.3) | **8.6%** (7; 3.7 to 14.6) | 289 |
| Tamil | `1e2964f` | 80 | 81 (26 different) | **2.5%** (2; 0.0 to 6.3) | **2.5%** (2; 0.0 to 6.3) | **8.6%** (7; 3.7 to 14.6) | 289 |
| Tamil | `abdb92c` | 80 | 81 (26 different) | **2.5%** (2; 0.0 to 6.3) | **2.5%** (2; 0.0 to 6.3) | **8.6%** (7; 3.7 to 14.6) | 289 |

Tamil: 75 people of OpenSLR 127. Kannada: 30 people of OpenSLR 126, and 21 lines of [FLEURS](https://huggingface.co/datasets/google/fleurs) (Google, CC BY 4.0), which gives no speaker ids. Nobody tuned the ear on them.


## Clean sets are kept apart

A test is clean only when nobody chose a rule of the ear with it. Twice on this day we read the answers and made the ear better with them
(Kannada OpenSLR 79, then Tamil OpenSLR 65). That is good for the ear, but those people are then no test any more. So we took new people for both languages, and we keep the
answers, the mistakes and the new line lists of all clean sets **outside this repository**, in a private folder. Here you find totals, tables and kinds of mistake.
`tuned.json` lists what was tuned on, `speakers.json` has the counts of each person with that mark, and `report.json` has a fingerprint of each line list.

## Who was tested

| Language | Set | Licence | Lines used | People used | Who they are | Was the ear tuned on them? |
|---|---|---|---|---|---|---|
| Kannada | [IISc-MILE Kannada, OpenSLR 126, test part](https://www.openslr.org/126/) | CC BY 2.0 | 150 | 126 | People in Karnataka who read sentences in a quiet room with a good USB microphone. Age and sex are not given | no |
| Tamil | [IISc-MILE Tamil, OpenSLR 127, training part](https://www.openslr.org/127/) | CC BY 2.0 | 150 | 150 | People in Tamil Nadu and Karnataka who read sentences aloud. Age and sex are not given | no |
| Kannada | [Google crowdsourced Kannada, OpenSLR 79](https://www.openslr.org/79/) | CC BY-SA 4.0 | 150 | 57 | Volunteers, native speakers, who read sentences aloud | yes |
| Tamil | [Google crowdsourced Tamil, OpenSLR 65](https://www.openslr.org/65/) | CC BY-SA 4.0 | 50 | 50 | Volunteers, native speakers, who read sentences aloud | yes |
| Telugu | [Google crowdsourced Telugu, OpenSLR 66](https://www.openslr.org/66/) | CC BY-SA 4.0 | 40 | 40 | Volunteers, native speakers, who read sentences aloud | no |
| Malayalam | [Google crowdsourced Malayalam, OpenSLR 63](https://www.openslr.org/63/) | CC BY-SA 4.0 | 40 | 38 | Volunteers, native speakers, who read sentences aloud | no |
| Marathi | [Mozilla Common Voice 17.0](https://commonvoice.mozilla.org/) | CC0 1.0 | 37 | 32 | Volunteers who read sentences at home, on their own phone or laptop. Two or more people voted each clip right. Mother tongue is not asked | no |
| Marathi | [Google crowdsourced Marathi, OpenSLR 64](https://www.openslr.org/64/) | CC BY-SA 4.0 | 3 | 3 | Volunteers, native speakers, who read sentences aloud. Women only | no |
| Gujarati | [Google crowdsourced Gujarati, OpenSLR 78](https://www.openslr.org/78/) | CC BY-SA 4.0 | 40 | 35 | Volunteers, native speakers, who read sentences aloud | no |
| Bengali | [Mozilla Common Voice 17.0](https://commonvoice.mozilla.org/) | CC0 1.0 | 89 | 89 | Volunteers who read sentences at home, on their own phone or laptop. Two or more people voted each clip right. Mother tongue is not asked | no |
| Hindi | [Mozilla Common Voice 17.0](https://commonvoice.mozilla.org/) | CC0 1.0 | 40 | 30 | Volunteers who read sentences at home, on their own phone or laptop. Two or more people voted each clip right. Mother tongue is not asked | no |
| Punjabi | [FLEURS](https://huggingface.co/datasets/google/fleurs) | CC BY 4.0 | 10 | not given | Paid native speakers who read Wikipedia sentences. The set gives no speaker names | no |
| Punjabi | [Mozilla Common Voice 22.0](https://commonvoice.mozilla.org/) | CC0 1.0 | 30 | 27 | Volunteers who read sentences at home, on their own phone or laptop. Two or more people voted each clip right. Mother tongue is not asked | no |
| Odia | [Mozilla Common Voice 22.0](https://commonvoice.mozilla.org/) | CC0 1.0 | 29 | 26 | Volunteers who read sentences at home, on their own phone or laptop. Two or more people voted each clip right. Mother tongue is not asked | no |
| Odia | [FLEURS](https://huggingface.co/datasets/google/fleurs) | CC BY 4.0 | 11 | not given | Paid native speakers who read Wikipedia sentences. The set gives no speaker names | no |

## False alarms on correct speech, clean test (ear `abdb92c`)

![False alarms for each language](charts/false-alarms.svg)

| Language | Lines | People | Women / men / not given | Words | Words called a slip | 95% interval | Of these: blamed | Of these: asked once more | Not sure | 95% interval | Lines with a false alarm | 95% interval | Listens for a line | Rupees for a line |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Kannada | 150 | 126 | 0 / 0 / 150 | 1200 | **1.5%** (18) | 0.8 to 2.2 | 18 | 0 | 5.7% | 4.2 to 7.2 | 11.3% (17) | 6.5 to 16.4 | 6.9 | 0.15 |
| Tamil | 150 | 150 | 0 / 0 / 150 | 972 | **2.8%** (27) | 1.7 to 4.0 | 27 | 0 | 6.2% | 4.8 to 7.6 | 15.3% (23) | 10.0 to 21.3 | 6.1 | 0.13 |
| Telugu | 40 | 40 | 20 / 20 / 0 | 195 | **2.1%** (4) | 0.5 to 4.2 | 4 | 0 | 7.7% | 3.6 to 12.2 | 10.0% (4) | 2.5 to 20.0 | 5.2 | 0.11 |
| Malayalam | 40 | 38 | 20 / 20 / 0 | 224 | **2.7%** (6) | 0.5 to 5.3 | 6 | 0 | 5.4% | 2.3 to 8.9 | 12.5% (5) | 2.6 to 23.7 | 5.5 | 0.11 |
| Marathi | 40 | 35 | 20 / 20 / 0 | 244 | **4.5%** (11) | 1.3 to 8.6 | 11 | 0 | 6.1% | 2.6 to 11.0 | 17.5% (7) | 7.1 to 30.0 | 6.0 | 0.12 |
| Gujarati | 40 | 35 | 20 / 20 / 0 | 251 | **3.2%** (8) | 0.8 to 5.9 | 8 | 0 | 4.0% | 1.8 to 6.7 | 15.0% (6) | 4.9 to 27.0 | 5.8 | 0.12 |
| Bengali | 89 | 89 | 14 / 38 / 37 | 503 | **0.6%** (3) | 0.0 to 1.4 | 2 | 1 | 8.0% | 5.0 to 11.1 | 3.4% (3) | 0.0 to 7.9 | 5.6 | 0.11 |
| Hindi | 40 | 30 | 20 / 20 / 0 | 220 | **3.6%** (8) | 1.6 to 6.0 | 3 | 5 | 9.5% | 5.5 to 14.2 | 20.0% (8) | 9.1 to 32.4 | 6.2 | 0.11 |
| Punjabi | 40 | 27 and 10 lines with no name | 14 / 13 / 13 | 265 | **5.3%** (14) | 3.1 to 7.6 | 12 | 2 | 9.1% | 5.3 to 13.1 | 32.5% (13) | 18.9 to 45.2 | 7.2 | 0.13 |
| Odia | 40 | 26 and 11 lines with no name | 14 / 13 / 13 | 234 | **2.1%** (5) | 0.4 to 4.0 | 5 | 0 | 11.1% | 7.3 to 15.2 | 12.5% (5) | 2.6 to 23.1 | 6.5 | 0.13 |

**Languages that mix two sets, set by set:**

| Language | Set | Lines | Words | Blamed at once | 95% interval | Asked once more | Not sure | Lines with a blame |
|---|---|---|---|---|---|---|---|---|
| Marathi | Mozilla Common Voice 17.0 | 37 | 226 | **4.9%** (11) | 1.4 to 9.4 | 0 | 12 | 7 |
| Marathi | Google crowdsourced Marathi, OpenSLR 64 | 3 | 18 | **0.0%** (0) | 0.0 to 17.6 | 0 | 3 | 0 |
| Punjabi | Mozilla Common Voice 22.0 | 30 | 195 | **5.6%** (11) | 3.0 to 8.5 | 1 | 22 | 10 |
| Punjabi | FLEURS | 10 | 70 | **1.4%** (1) | 0.0 to 4.3 | 1 | 2 | 1 |
| Odia | Mozilla Common Voice 22.0 | 29 | 158 | **2.5%** (4) | 0.6 to 5.1 | 0 | 17 | 4 |
| Odia | FLEURS | 11 | 76 | **1.3%** (1) | 0.0 to 3.9 | 0 | 9 | 1 |


A word counts as said right, because the text of the set is taken as the truth. "Not sure" is no accusation: the product asks for the word again. The interval draws
whole speakers again, because the words of one speaker belong together. FLEURS gives no speaker names, so there each clip counts as one speaker.

## False alarms on the people the ear was tuned on (ear `abdb92c`)

**Not a clean test. Do not quote it.** The rules of the ear were chosen with these recordings.

| Language | Lines | People | Women / men / not given | Words | Words called a slip | 95% interval | Of these: blamed | Of these: asked once more | Not sure | 95% interval | Lines with a false alarm | 95% interval | Listens for a line | Rupees for a line |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Kannada | 150 | 57 | 75 / 75 / 0 | 753 | **1.2%** (9) | 0.5 to 2.1 | 9 | 0 | 4.8% | 3.3 to 6.4 | 6.0% (9) | 2.4 to 10.5 | 4.9 | 0.10 |
| Tamil | 50 | 50 | 25 / 25 / 0 | 265 | **1.5%** (4) | 0.4 to 3.0 | 3 | 1 | 5.3% | 2.7 to 8.2 | 8.0% (4) | 2.0 to 16.0 | 5.2 | 0.10 |

## Which slips the false alarms claim (ear `abdb92c`)

"Whole line only" is the ear before it listens closer. "Plain text" is the share of words that a simple text match calls wrong.

| Language | length | double | nasal | retroflex | vowel | aspiration | voicing | other | sibilant | Whole line only | Plain text |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Kannada (clean) | 6 | 7 | 1 | 0 | 0 | 2 | 1 | 0 | 1 | 4.5% | 14.4% |
| Tamil (clean) | 3 | 5 | 5 | 9 | 2 | 0 | 1 | 2 | 0 | 5.9% | 21.2% |
| Telugu | 2 | 1 | 0 | 0 | 0 | 0 | 1 | 0 | 0 | 3.1% | 24.1% |
| Malayalam | 1 | 3 | 1 | 0 | 0 | 0 | 0 | 1 | 0 | 4.9% | 23.7% |
| Marathi | 4 | 1 | 1 | 0 | 3 | 2 | 0 | 0 | 0 | 6.1% | 14.3% |
| Gujarati | 2 | 0 | 4 | 0 | 0 | 2 | 0 | 0 | 0 | 3.6% | 10.8% |
| Bengali | 0 | 0 | 0 | 1 | 1 | 1 | 0 | 0 | 0 | 3.0% | 14.9% |
| Hindi | 3 | 0 | 1 | 0 | 2 | 2 | 0 | 0 | 0 | 2.7% | 6.4% |
| Punjabi | 4 | 2 | 4 | 0 | 1 | 1 | 1 | 1 | 0 | 8.3% | 16.2% |
| Odia | 0 | 1 | 0 | 1 | 2 | 0 | 1 | 0 | 0 | 7.7% | 17.9% |
| Kannada (tuned on) | 7 | 1 | 0 | 0 | 0 | 1 | 0 | 0 | 0 | 3.7% | 15.1% |
| Tamil (tuned on) | 1 | 1 | 0 | 1 | 1 | 0 | 0 | 0 | 0 | 3.4% | 16.6% |

## Planted slips in a real voice (ear `abdb92c`)

**These are spliced clips, not learners.** One person reads two lines. Word B is cut out of one line and put in the place of word A in the other line.

![Caught and repaired for each language](charts/planted-slips.svg)

| Language (spliced clips, not learners) | Splices | Speakers | Caught | 95% interval | Of these: asked once more | Not sure | Called right | The plain transcript wrote the right word | 95% interval | It wrote the planted or a third word |
|---|---|---|---|---|---|---|---|---|---|---|
| Kannada (voices the ear was tuned on) | 28 | 11 | **43%** (12) | 23 to 64 | 0 | 0 | 16 | 43% (12) | 23 to 62 | 15 |
| Tamil (voices the ear was tuned on) | 17 | 7 | **53%** (9) | 26 to 78 | 0 | 2 | 6 | 41% (7) | 14 to 71 | 10 |
| Telugu | 20 | 9 | **75%** (15) | 58 to 94 | 0 | 1 | 4 | 15% (3) | 5 to 30 | 16 |
| Malayalam | 21 | 7 | **57%** (12) | 43 to 76 | 0 | 6 | 3 | 33% (7) | 18 to 48 | 14 |
| Marathi | 17 | 6 | **53%** (9) | 18 to 74 | 0 | 6 | 2 | 29% (5) | 10 to 67 | 11 |
| Gujarati | 12 | 4 | **75%** (9) | 47 to 91 | 0 | 1 | 2 | 33% (4) | 14 to 61 | 8 |
| Bengali | 20 | 5 | **50%** (10) | 30 to 70 | 0 | 6 | 4 | 35% (7) | 15 to 57 | 11 |
| Hindi | 22 | 5 | **36%** (8) | 19 to 53 | 2 | 7 | 7 | 68% (15) | 41 to 87 | 6 |

**Two kinds of pair.** The ear treats some pairs as one word by rule, for example ಇದು and ಇದೂ, where only the length of the last vowel differs. Speech-to-text writes the
short vowel for both, so blame there would be unfair. These slips stay in the table above and count as misses. Here are the two kinds apart:

| Language (spliced clips, not learners) | Pairs that the ear can tell apart | Caught | 95% interval | The plain transcript wrote the right word | Pairs that the ear treats as one word | Caught | The plain transcript wrote the right word |
|---|---|---|---|---|---|---|---|
| Kannada | 12 | **100%** (12) | 76 to 100 | 8% (1) | 16 | 0 | 11 |
| Tamil | 13 | **69%** (9) | 47 to 100 | 38% (5) | 4 | 0 | 2 |
| Telugu | 18 | **83%** (15) | 67 to 100 | 11% (2) | 2 | 0 | 1 |
| Malayalam | 21 | **57%** (12) | 43 to 76 | 33% (7) | 0 | 0 | 0 |
| Marathi | 16 | **56%** (9) | 22 to 75 | 25% (4) | 1 | 0 | 1 |
| Gujarati | 12 | **75%** (9) | 47 to 91 | 33% (4) | 0 | 0 | 0 |
| Bengali | 20 | **50%** (10) | 30 to 70 | 35% (7) | 0 | 0 | 0 |
| Hindi | 19 | **42%** (8) | 23 to 64 | 68% (13) | 3 | 0 | 2 |

**Listen check.** After the cut, speech-to-text wrote down the joined word alone. A splice is dropped when that text is empty or far from both words
("broken"). The last column uses only the splices where it wrote the planted word, letter for letter. That part is easier for the ear, because the ear uses the same
speech-to-text. Read it as an upper limit.

| Language (spliced clips, not learners) | Made | Dropped, word not found | Dropped, broken | Wrote the planted word | Wrote the replaced word | Wrote another word | Caught, planted word heard alone |
|---|---|---|---|---|---|---|---|
| Kannada | 30 | 2 | 0 | 21 | 7 | 0 | 57% (12 of 21) |
| Tamil | 20 | 2 | 1 | 13 | 3 | 1 | 69% (9 of 13) |
| Telugu | 24 | 2 | 2 | 18 | 1 | 1 | 78% (14 of 18) |
| Malayalam | 24 | 2 | 1 | 16 | 2 | 3 | 75% (12 of 16) |
| Marathi | 20 | 0 | 3 | 9 | 3 | 5 | 89% (8 of 9) |
| Gujarati | 14 | 2 | 0 | 11 | 0 | 1 | 82% (9 of 11) |
| Bengali | 20 | 0 | 0 | 18 | 0 | 2 | 56% (10 of 18) |
| Hindi | 24 | 0 | 2 | 16 | 2 | 4 | 44% (7 of 16) |

By kind of slip, all languages together (spliced clips, not learners):

| Kind | Splices | Caught | The plain transcript wrote the right word |
|---|---|---|---|
| length | 50 | 26% | 58% |
| nasal | 44 | 73% | 25% |
| retroflex | 19 | 79% | 26% |
| voicing | 15 | 67% | 13% |
| vowel | 10 | 40% | 40% |
| double | 7 | 86% | 43% |
| aspiration | 6 | 50% | 67% |
| other | 4 | 25% | 25% |
| sibilant | 2 | 0% | 50% |

## One word alone, said right (ear `abdb92c`)

Kannada 60 words by **11 speakers**, Tamil 60 words by **2 speakers** (few people). People recorded single words of their own language for [Lingua Libre](https://lingualibre.org) on Wikimedia Commons. This is the closest free test that we found for the one-word try of the game.
It is the same path as in the game: a line of one word through the whole loop of the ear. The game takes the word as right only when the verdict is "ok".

| Language | Which words | Words | Ok | Not sure | Slip, proof alone | Slip, proof together | Not heard |
|---|---|---|---|---|---|---|---|
| Kannada | All | 60 | 55 | 2 | 0 | 3 | 0 |
| Kannada | Only words of our own pairs | 51 | 48 | 1 | 0 | 2 | 0 |
| Kannada | Shown half | 30 | 27 | 2 | 0 | 1 | 0 |
| Kannada | Hidden half | 30 | 28 | 0 | 0 | 2 | 0 |
| Tamil (few people) | All | 60 | 41 | 3 | 2 | 14 | 0 |
| Tamil (few people) | Only words of our own pairs | 60 | 41 | 3 | 2 | 14 | 0 |
| Tamil (few people) | Shown half | 30 | 19 | 3 | 2 | 6 | 0 |
| Tamil (few people) | Hidden half | 30 | 22 | 0 | 0 | 8 | 0 |

Kannada: 5 of 60 right words did not pass = **8.3%** (0.0 to 25.0). Tamil: 19 of 60 right words did not pass = **31.7%** (21.3 to 44.2).
The word in the file name is taken as the truth, and nobody of us checked it. These people speak slowly and clearly into a good microphone, and they know the language. No learner is in it.
Files, speakers, licences and addresses: `alone-files.json`. The rules for the choice stand in `alone.py` and were fixed before the first listen. No sound is in this repository.


## Method

1. **Recordings.** Open sets that need no login: OpenSLR 126, 127, 79, 65, 66, 63, 64, 78 and 37, Common Voice, FLEURS, ReadNet. `ATTRIBUTION.md` has each licence and citation.
   No recording is in this repository.
2. **Choice of clips.** `sample.py` chooses by rule before any listen: 3 to 7 words (Kannada 3 to 12), 1.5 to 6.5 seconds, speakers and sexes take turns,
   lines with a word of a near-word pair first. The ids are in `clips/`. The clean Kannada and Tamil sets come from `mile.py`: it goes through the archive in its
   own order and takes the first line of each new speaker with 3 to 12 words and 1.5 to 6.5 seconds, until it has 150. `known.py` takes other lines from the same
   archives, only lines with a word from the ear's list of known pairs, to measure what the listen to such a word alone costs.
3. **The ear.** The same loop as the product, through the `ear_jsonl` example of `crates/ear`: the whole line once with word times, then each word with its
   neighbour, then the words in doubt alone. Since ear `ba11efc` a word with a known near word is also heard alone from the start. Each cut gets 0.25 seconds of silence at both ends, as in the server.
4. **False alarm.** The text of the set is taken as the truth. Every word that the ear calls a slip is a false alarm. Since ear `6fee564` a slip says its proof. "Together" is blame at once.
   "Alone" is a question: the game asks for the word once more. We always give both numbers.
5. **Planted slips.** `plan_splices.py` finds two lines of one speaker that hold the two words of a near pair (`content/pairs` or `mined-pairs/`).
   `splice.py` cuts at the word times, moves each cut to the quietest 10 ms close by and to a zero crossing, and joins with an 8 ms crossfade.
   Pairs that are two spellings of one word are left out (`variants.json`, chosen by a model before the results). The ear has no say in the plan: a pair that the
   ear treats as one word stays in the test and counts as a miss. The plan is in `splice-plan/`.
6. **Tuning sets.** `tune/` has 100 right lines for each language, and slips where one person has both words of a pair. `tune.py` makes them from people who are
   not in the test, with sentences that are not in the test, and stops if a test person is in the list. `measure.py` leaves those people out when a test grows.
   The builder of the ear may read all of `tune/`. The word-by-word answers of the tests stay in a private folder, and the builder gets the totals only.
   The line lists of the tests are public in `clips/`, so this part is a promise and not a lock. Tamil, Telugu and Malayalam are tuned on Common Voice and
   tested on OpenSLR: the ids cannot be compared. The Gujarati tuning set is FLEURS, which gives no names.
7. **Two lines with no text.** Two Hindi lines of the test are about sex and rape. The public list keeps their ids and leaves the text out; `sample.py` gets it from the set.
8. **Baseline.** The plain transcript of the whole line, first listen of the ear. It repairs a slip when it writes the word that should be there. We compare letters, not sounds.

## How often we looked at the tests

Each look at a test tells the builder of the ear a little about it. If we choose between builds by the test, it is not a clean test any more. So the rule is:
a trial build of the ear gets a free count on the kept listens of the tests (`trial.py`) only to see cost and harm, never to choose between builds, and at most two
counts for each language for each branch. The builder gets counts, and no word and no line.

| Date | Build | What for | Languages | What it showed |
|---|---|---|---|---|
| 25 Dec 2026 | `34b6deb`, `ba11efc`, `84f7cf2`, `6fee564`, `7819df9` | The five versions of the ear while the clean Kannada and Tamil tests already existed. Before the rule. The builder saw the totals after each one | Kannada, Tamil | The section on the changes of the ear in `REPORT.md` |
| 25 and 26 Dec 2026 | `7819df9` | The first result of each language | All others | One look at each. The table at the top of `REPORT.md` |
| 26 Dec 2026 | branch `ear-hindi`, trial file sha256 `cd80b630aa47b5bf`, count 1. This file was a trial of the branch and is not commit `f4c4aae`: the two answer differently for a few small words such as तो and दो, so these are not counts of that commit | Cost and harm of new Hindi rules | All that had listens: Kannada, Tamil, Telugu, Malayalam, Marathi, Gujarati, Bengali, Hindi, Punjabi | Hindi only: 1 of 220 right words goes from "not sure" to "asked", 3 are open and need 6 new listens, no change on 22 planted slips |
| 26 Dec 2026 | `7819df9`, no new build | Cost and harm of a new rule in the game, not in the ear: ask once more for a word that ends "not sure" when the heard word is its known near word (`notsure.py`) | All 10 | 235 right words have a near word on the ear's list, 13 end "not sure", 2 of them (both Tamil) with the near word as the heard word. Of 157 planted slips, 29 end "not sure", 16 with the planted word as the heard word, but only 1 of these pairs is on the ear's list |
| 26 Dec 2026 | branch `ear-game-pairs`, trial file sha256 `fb0d8685d7009956`, count 1. The base of the branch, `cd80b630aa47b5bf`, was run again beside it, only to tell the old Hindi changes apart | Cost and harm of 552 known word pairs in place of 377 (`trial.py`) | All 10, and the hard-word sets of Kannada and Tamil | No right word changes in any language. 3 of 20 planted Telugu slips go from "not sure" to caught. The new pairs touch 64 of these right words. No new listen is needed: the ear asks for the extra listen only when the two words are one small sound apart |
| 26 Dec 2026 | `7819df9`, no new build | How much harm comes from letters that Unicode can store in two ways (`forms.py`) | All 10 | Bengali only: 5 of the 21 "not sure" words. With one form everywhere, 4 become right and 1 needs a new listen. Blamed words do not change |
| 26 Dec 2026 | branch `ear-bengali`, trial file sha256 `ecefa988ee04eebf`, count 1 | Cost and harm of reading a Bengali letter the same in its two stored forms (`trial.py`) | All 10, and the hard-word sets of Kannada and Tamil | Bengali only: 4 of 228 right words go from "not sure" to right, and 6 are open (4 were right, 2 were "not sure"). Then we bought the missing listens (3 were enough, `open_words.py`): the 4 stay right, the 2 stay "not sure". Final: 208 right, 17 "not sure". Blamed stays 2, asked stays 1, no change on 20 planted slips |
| 26 Dec 2026 | The trial files of `ear-bengali` and `ear-game-pairs` again, still count 1 | The same counts, when the Bengali test grew from 228 to 503 right words | Bengali | `ear-bengali`: "not sure" goes from 47 to 40, blamed stays 2. `ear-game-pairs`: no change |
| 26 Dec 2026 | `1e2964f`, the ear after the merges of `ear-bengali`, `ear-hindi`, `ear-game-pairs` and the eight more languages | The new state of the product. Not a look for choosing: the merges were decided before (`rescore.py`, the same recordings, 6 new listens) | All 10, and the hard-word and one-word sets | No right word is blamed that `7819df9` did not blame. Bengali: 7 words go from "not sure" to right. Hindi: 2 blamed words are now asked, 1 "not sure" word is asked, 2 right words are now "not sure". 3 of 20 planted Telugu slips go from "not sure" to caught. All else is the same |
| 26 Dec 2026 | branch `ear-split`, trial file sha256 `6d20d7643412a465`, count 1 | Cost and harm of one new rule (`trial.py`): when only two listens wrote the right word, and as many wrote one and the same likely slip, the word is "not sure" and does not pass as right. The rule comes from one real try on the live site: "halli" (lizard) for "haLLi" (village) had passed | All 10, and the hard-word sets of Kannada and Tamil | No change in blamed or asked words, in any set. Right words that go from right to "not sure": 5 of 1200 in the clean Kannada set, 1 of 972 in the clean Tamil set, 1 of 753 Kannada words of the tuning people, 1 of 57 Kannada hard words, none in the other sets. Planted slips that passed as right and are now "not sure": 1 of 17 Marathi, 1 of 20 Bengali. No new listen |
| 26 Dec 2026 | `abdb92c`, the ear with that rule | The new state of the product. Not a look for choosing (`rescore.py`, the same recordings, 0 new listens) | All 10, and the hard-word and one-word sets | The same counts as the trial. The one-word sets do not change |
| 27 Dec 2026 | The ear of free speech in the ride, not this ear | Questions on right words, for the last few rules of `lab/bench/free.py` | Kannada hard words (49 clips), Bengali (6 clips) | The same count for every rule: 0 in Kannada, 1 in Bengali. The rule had to stay at 2% or less, and the choice between the rules came from other clips |

## Limits

- These people read aloud in quiet places, and most are native speakers. Players are learners on a phone in a street. We have no number for them.
- The text of a set can be wrong, and a reader can slip. We did not check by hand, so the false alarm rate can be a little too high.
- Many false alarms are two spellings of one word, or the more common form that speech-to-text likes.
- The Kannada and Tamil splices use the voices of people the ear was tuned on. The slips themselves were never shown to the ear's builder.
- In the Tamil MILE set, two number pairs stand under two different prefixes. So 150 speaker codes can be 148 people.
- A splice has the wrong word in a real voice, but the melody of the sentence does not fit, and the seams can help or hurt the ear.
- Common Voice sentences and voices may be in the training data of a speech-to-text model. We cannot check that.
- Nobody of us checked the text of the Common Voice lines of the Punjabi test. Two volunteers voted for each line, and that is all. So some of the wrong
  blames there can be mistakes in the text or by the reader, and we cannot say how many.
- Punjabi and Odia come mostly from Common Voice with few women, and from FLEURS with no speaker names. OpenSLR 64 (Marathi) has women only, so the
  Marathi men come from Common Voice.

## Run it again

From the sound, all of it. It streams about 4 GB, keeps about 0.4 GB, needs a Sarvam key and costs about what the table above says:

```
cd lab/human && ./build_ear.sh $(cat EAR_VERSION) && export SARVAM_API_KEY=...
./run.sh mile.py kn ta && ./run_all.sh && ./run.sh readnet.py && python3 report.py
```

The answers of the clean sets go into the private folder (`HUMAN_CLEAN_DIR`), and `report.py` writes the totals here. The test on words with a known near word:

```
for v in 34b6deb ba11efc 84f7cf2 6fee564; do ./build_ear.sh $v; done && ./run.sh known.py pick kn ta
for v in 34b6deb ba11efc 84f7cf2 6fee564; do EAR_BIN=$PWD/cache/bin/ear-$v ./run.sh known.py run kn ta; done
```

The tables alone, with no key and no money:

```
lab/human/build_ear.sh $(cat lab/human/EAR_VERSION) && python3 lab/human/report.py
```

The repository has the answers of the tuned sets only. For the clean sets this second command takes the recorded totals of `report.json`, and it says so.

Your own voice: read the lines of `record.md`, then `./run.sh score_recordings.py path/to/folder`.

## Cost

8710 calls, 18322 seconds of sound, about **186 rupees** at 0.49 rupees a minute. Each call is counted as whole seconds, rounded up.
This holds every call of this folder, also the first Kannada clips that ran on an older recipe and are not in the tables.

| Language | Calls | Seconds | Rupees |
|---|---|---|---|
| Kannada | 3029 | 6553.1 | 65.71 |
| Tamil | 1878 | 3859.9 | 39.49 |
| Telugu | 380 | 934.1 | 9.29 |
| Malayalam | 398 | 901.2 | 9.15 |
| Marathi | 402 | 900.9 | 8.98 |
| Gujarati | 325 | 743.3 | 7.48 |
| Bengali | 673 | 1425.2 | 14.41 |
| Hindi | 1082 | 2040.5 | 21.26 |
| Punjabi | 286 | 472.5 | 5.11 |
| Odia | 257 | 491.0 | 5.14 |
