| Kannada, 25 December 2026 | Plain Saaras, whole line | Strict ear, commit `34b6deb` |
|---|---|---|
| 24 planted slips, computer voices | wrote the **correct** word for 17 (71%): the learner never hears about the slip | caught **11** (46%) |
| 28 planted slips, spliced into real voices | wrote the **correct** word for 12 (43%) | caught **11** (39%). In 16 of the 28 only the length of the last vowel is wrong, and the ear forgives that by rule. Of the other 12 it caught 11 |
| 1200 words that real people said right | 173 (14.4%) differ from the line, letter by letter | called 17 wrong: **1.4%** (95% interval 0.8% to 2.1%). Not sure: 5.4%, and then it blames nobody |
| 150 lines that real people said right | | 16 lines with a false alarm: **10.7%** (6.0% to 15.8%) |

**The limit:** one language, Kannada, and 126 people who read 1200 words aloud in a quiet room ([IISc-MILE, OpenSLR 126](https://www.openslr.org/126/), CC BY 2.0). Nobody tuned the ear on them.
The planted slips are computer voices and spliced clips, not learners. The 24 computer voice slips are the first set of the project, so the builder of the ear knew them. No learner, phone or street was tested, and no native speaker has checked the words.

Repeat the table: `lab/human/build_ear.sh 34b6deb && python3 lab/proof/make.py`. Repeat the test from the sound: "Run it again" in `lab/human/REPORT.md`.
