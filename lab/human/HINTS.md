# Does a hint help Saaras to hear the slip? (26 Dec 2026)

Saaras v4 takes `keyterms`. If the hint is the near word, can one listen to the whole line show the slip? We hoped so. The answer: not well enough.

Real people, 8 languages, 157 clips with one spliced wrong word ([splice.py](splice.py)). The control is the same person who says the same line right, with the same hint.

| Language | Clips | Plain Saaras showed the slip | With the hint | Our ear | Ear or hint | Right line: the near word was written |
|---|---|---|---|---|---|---|
| Bengali | 20 | 11 | 15 | 10 | 17 | 0 |
| Gujarati | 12 | 8 | 8 | 9 | 9 | 0 |
| Hindi | 22 | 5 | 7 | 8 | 12 | 0 |
| Kannada | 28 | 15 | 17 | 12 | 17 | 5 |
| Malayalam | 21 | 14 | 16 | 12 | 18 | 1 |
| Marathi | 17 | 11 | 11 | 9 | 12 | 3 |
| Tamil | 17 | 9 | 9 | 9 | 11 | 0 |
| Telugu | 20 | 16 | 17 | 15 | 18 | 1 |
| All | 157 | 89 | 100 | 84 | 114 | 10 |

- The hint shows 11 more slips than no hint, and it writes a wrong word in 10 of 157 lines that were said right. So it cannot blame anybody.
- The 5 Kannada cases differ only in the length of the last vowel. The ear forgives that by rule.
- "Our ear" is lower than plain Saaras here because the ear says "not sure" when its listens do not agree. It blames fewer right people for that price, see [REPORT.md](REPORT.md).
- We also tried a rule that costs no listen: ask once more when the ear is not sure and the whole line wrote the same other word. It would ask for 10 more of the 157 slips, and for 118 of 5,326 right words (2.2%).

So the ear did not change. The computer-voice lizard clip of the README is an easy case for the hint. Real voices are not.

Run it: `./run.sh hints.py hi ta kn te bn gu mr ml` (about 12 rupees). Limits: spliced clips, not learners, 12 to 28 clips for each language, and the hint was always the word that was really said.
