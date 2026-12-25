# The old and the new ear on every kept request, 26 Dec 2026

Old: main at `cf3a217`. New: this branch with twelve more languages, after the fixes of its reviews. Made by `same.py` from the
kept answers of the whole table (`measure.py`, 10 languages, 15 pairs) and of the tuning sets (`replay.py --tamil`), and from
all word pairs in `content/pairs`. It also puts the four letters that only Sindhi has into Hindi, Marathi and English text.
The first bracket counts requests by kind, the second counts the words of all reports by verdict.

```
bn-IN {'aksharas': 185, 'compare': 64, 'hear_word': 39, 'next': 191, 'next_small': 191, 'plan': 94, 'report': 120, 'rivals': 91, 'roman': 185, 'rupees': 185} {'ok': 418, 'slip': 39, 'unsure': 11}
en-IN {'aksharas': 1136, 'compare': 2288, 'hear_word': 2288, 'plan': 288, 'rivals': 1136, 'roman': 1136, 'rupees': 1136} {}
gu-IN {'aksharas': 203, 'compare': 73, 'hear_word': 18, 'next': 185, 'next_small': 185, 'plan': 104, 'report': 120, 'rivals': 99, 'roman': 203, 'rupees': 203} {'ok': 425, 'slip': 51, 'unsure': 8}
hi-IN {'aksharas': 1416, 'compare': 2383, 'hear_word': 2309, 'next': 222, 'next_small': 222, 'plan': 432, 'report': 130, 'rivals': 1272, 'roman': 1416, 'rupees': 1416} {'ok': 557, 'slip': 43, 'unsure': 10}
kn-IN {'aksharas': 211, 'compare': 80, 'hear_word': 13, 'next': 741, 'next_small': 741, 'plan': 258, 'report': 296, 'rivals': 103, 'roman': 211, 'rupees': 211} {'missing': 3, 'ok': 1170, 'slip': 72, 'unsure': 42}
ml-IN {'aksharas': 178, 'compare': 63, 'hear_word': 19, 'next': 188, 'next_small': 188, 'plan': 92, 'report': 120, 'rivals': 86, 'roman': 178, 'rupees': 178} {'ok': 367, 'slip': 60, 'unsure': 5}
mr-IN {'aksharas': 1000, 'compare': 1689, 'hear_word': 1637, 'next': 187, 'next_small': 187, 'plan': 306, 'report': 120, 'rivals': 898, 'roman': 1000, 'rupees': 1000} {'ok': 376, 'slip': 48, 'unsure': 12}
od-IN {'aksharas': 201, 'compare': 74, 'hear_word': 19, 'next': 191, 'next_small': 191, 'plan': 106, 'report': 120, 'rivals': 95, 'roman': 201, 'rupees': 201} {'missing': 1, 'ok': 327, 'slip': 50, 'unsure': 18}
pa-IN {'aksharas': 189, 'compare': 72, 'hear_word': 15, 'next': 190, 'next_small': 190, 'plan': 96, 'report': 120, 'rivals': 93, 'roman': 189, 'rupees': 189} {'ok': 428, 'slip': 57, 'unsure': 15}
ta-IN {'aksharas': 229, 'compare': 80, 'hear_word': 26, 'next': 362, 'next_small': 362, 'plan': 169, 'report': 170, 'rivals': 110, 'roman': 229, 'rupees': 229} {'missing': 3, 'ok': 577, 'slip': 55, 'unsure': 34}
te-IN {'aksharas': 191, 'compare': 68, 'hear_word': 26, 'next': 185, 'next_small': 185, 'plan': 100, 'report': 120, 'rivals': 91, 'roman': 191, 'rupees': 191} {'ok': 380, 'slip': 52, 'unsure': 4}
41599 requests, 25452 of them with a Sindhi letter, 5718 word verdicts, 0 errors in the old build, 0 answers differ
```

Does the check see a change? Yes. The first version of this branch (0b54db3) read the Sindhi letters in every language, and
this list finds 20,284 different answers there. Its older, shorter list had no such letter and found none.

It does not prove that the ear is right, only that it is the same. And it knows only the requests in the list.
No kept answer has a report in English. An English report now says `measured: false`, because nobody scored English.

Run again when this branch came into main after the Bengali, Hindi and word pair rounds (26 Dec 2026): main at `cd8ea32` against main with the eight
languages, 41,599 requests, 0 answers differ.

Run again for the four scripts Ol Chiki, Meetei Mayek, Urdu and Kashmiri (26 Dec 2026): the branch at `76fab19` with eight later languages against
the branch with twelve, 41,599 requests, 0 answers differ. Also 288,486 made-up requests. In half of them, letters of the four scripts stand inside
words of the ten languages and English. No verdict differs. The Roman text differs in 854, each time for one reason: a full stop, comma or
question mark of the four scripts is now written as `.`, `,` or `?`.

Run again after the fixes of the fifth review (26 Dec 2026): main at `cf3a217` against this branch, 41,599 requests, 0 answers differ (the table above).
Also 598,730 made-up requests in the ten languages and English, 0 answers differ, and 480,216 with letters of the four scripts inside the words:
no verdict differs, and the Roman text differs in 2,800, each time because a full stop, comma or question mark is now written as `.`, `,` or `?`.
