# Tuning sets

Real people who read lines aloud. **Use these to choose the rules of the ear.** The people of the test are not here, and a result on these sets is not a clean test.
No sound is in this repository. The lists hold the id, the text and the address of each clip.

| Language | Folder | People | Right lines | Words | Planted slips, at most | Set, licence (lines) |
|---|---|---|---|---|---|---|
| Hindi | `tune/hi/` | 102 | 100 | 557 | 24 | [Mozilla Common Voice 17.0](https://commonvoice.mozilla.org/), CC0 1.0 (100) |
| Tamil | `tune/ta/` | 107 | 100 | 453 | 24 | [Mozilla Common Voice 22.0](https://commonvoice.mozilla.org/), CC0 1.0 (100) |
| Malayalam | `tune/ml/` | 74 | 100 | 398 | 0 | [Mozilla Common Voice 22.0](https://commonvoice.mozilla.org/), CC0 1.0 (96), [Google crowdsourced Malayalam, OpenSLR 63](https://www.openslr.org/63/), CC BY-SA 4.0 (4) |
| Telugu | `tune/te/` | 44 | 100 | 430 | 6 | [Mozilla Common Voice 22.0](https://commonvoice.mozilla.org/), CC0 1.0 (94), [Google crowdsourced Telugu, OpenSLR 66](https://www.openslr.org/66/), CC BY-SA 4.0 (6) |
| Odia | `tune/od/` | 23 | 100 | 527 | 24 | [Mozilla Common Voice 22.0](https://commonvoice.mozilla.org/), CC0 1.0 (100) |
| Punjabi | `tune/pa/` | 30 | 100 | 643 | 4 | [Mozilla Common Voice 22.0](https://commonvoice.mozilla.org/), CC0 1.0 (100) |
| Marathi | `tune/mr/` | 37 | 100 | 595 | 24 | [Mozilla Common Voice 17.0](https://commonvoice.mozilla.org/), CC0 1.0 (85), [Google crowdsourced Marathi, OpenSLR 64](https://www.openslr.org/64/), CC BY-SA 4.0 (15) |
| Gujarati | `tune/gu/` | not given | 100 | 1030 | 0 | [FLEURS](https://huggingface.co/datasets/google/fleurs), CC BY 4.0 (100) |
| Bengali | `tune/bn/` | 100 | 100 | 573 | 0 | [Mozilla Common Voice 17.0](https://commonvoice.mozilla.org/), CC0 1.0 (99), [Google Indian Bengali, OpenSLR 37](https://www.openslr.org/37/), CC BY-SA 4.0 (1) |
| Kannada | `tune/kn/` | 57 | 100 | 495 | 16 | [Google crowdsourced Kannada, OpenSLR 79](https://www.openslr.org/79/), CC BY-SA 4.0 (100) |

- `lines.json`: right lines. Every word the ear calls a slip here is a false alarm, if the text of the set is right.
- `slips.json`: pairs of lines of one person, made into spliced slips by `splice.py`, two for each pair. They are not learners.
- Telugu, Punjabi and Odia: some clips have only one vote that the text is right. Look at a strange line before you trust it.
- Tamil, Telugu and Malayalam: the test uses other collections, so nobody can compare the ids. The same person in both is not likely, but we cannot prove it.
- Gujarati: FLEURS gives no names, and its lines are longer. We cannot count the people, and no slips can be spliced.
- Kannada: the ear was already tuned on these people. The clean Kannada test uses another set, OpenSLR 126.

How to use it: the top of `tune.py`. Do not open `~/.cache/survive-india/proof-clean`: it holds the answers of the test.
