# Cookbook: grade a child who reads aloud

A child reads a passage aloud. You want what a teacher writes down: words correct per minute, and which words were skipped, changed or added. A transcript cannot give you this, because it repairs the words that the child changed.

`report.reading` has these marks. This is [`grade.py`](../../../packages/strict-ear-py/examples/grade.py):

```python sarvam
import sys
from strict_ear import check

audio, text, lang = sys.argv[1:]
report = check(audio, text, lang)
marks = report.reading

words = [w.meant for w in report.words]
for i in marks.skipped:
    words[i] = f"[{words[i]}: skipped]"
for i in marks.changed:
    words[i] = f"[{words[i]}: said {report.words[i].heard}]"
for i in marks.in_doubt:
    words[i] = f"[{words[i]}: listen to {report.words[i].start:.1f} s]"
for extra in reversed(marks.added):
    words.insert(extra.at, f"[+{extra.text}]")

print(" ".join(words))
print()
print(f"{marks.correct} of {len(report.words)} words correct in {marks.seconds:.1f} s: {marks.correct_per_minute} words correct a minute")
print(f"skipped {len(marks.skipped)}, changed {len(marks.changed)}, added {len(marks.added)}, to check by ear {len(marks.in_doubt)}")
```

## Run it

Set `SARVAM_API_KEY` to your Sarvam key. Start at the repository root in a Python virtual environment. The clip in the repository is a computer voice that reads four short sentences. It was told to make three mistakes: say `ಹಲ್ಲಿ` for `ಹಳ್ಳಿ`, leave out `ದೊಡ್ಡ`, and say `ಮಕ್ಕಳು` twice.

```bash sarvam
pip install "./packages/strict-ear-py[local]"
unset EAR_ENDPOINT
python packages/strict-ear-py/examples/grade.py packages/strict-ear/examples/clips/passage.wav \
  "ನಮ್ಮ ಹಳ್ಳಿ ತುಂಬಾ ದೂರ ಇದೆ. ಅಲ್ಲಿ ಒಂದು ದೊಡ್ಡ ಮರ ಇದೆ. ಮರದ ಕೆಳಗೆ ಒಂದು ಬಾವಿ ಇದೆ. ಮಕ್ಕಳು ಅಲ್ಲಿ ಆಟ ಆಡುತ್ತಾರೆ." kn-IN
```

```text
ನಮ್ಮ [ಹಳ್ಳಿ: said ಹಲ್ಲಿ] ತುಂಬಾ ದೂರ ಇದೆ ಅಲ್ಲಿ ಒಂದು [ದೊಡ್ಡ: skipped] ಮರ ಇದೆ ಮರದ ಕೆಳಗೆ ಒಂದು ಬಾವಿ ಇದೆ [+ಮಕ್ಕಳು] ಮಕ್ಕಳು ಅಲ್ಲಿ ಆಟ ಆಡುತ್ತಾರೆ

17 of 19 words correct in 10.6 s: 96 words correct a minute
skipped 1, changed 1, added 1, to check by ear 0
```

It found all three. The transcript of the same clip has `ಹಳ್ಳಿ`, the right word, in place of the wrong one.

## What the marks mean

| Mark | How it is counted |
|---|---|
| `correct` | All words, minus skipped and changed. A word in doubt counts as right: the reader gets the benefit |
| `seconds` | From the start of the first word to the end of the last. Silence before and after does not count |
| `correct_per_minute` | `correct` times 60, divided by `seconds` |
| `added` | An extra word or a repeat. It costs time, and it is not a mistake in `correct` |
| `in_doubt` | The listens did not agree. Play these to a teacher |

`report.words[i].slip` says how a changed word was wrong, for example `retroflex`. Count these over a week, and you know which sound the child needs to practise.

## A passage longer than 30 seconds

One check takes 30 seconds of sound and 60 words. For a longer passage, let the child read a sentence or two at a time, and check each part. Then add up `correct` and `seconds`:

```python sarvam fragment
parts = [check(clip, text, "kn-IN").reading for clip, text in recordings]
rate = 60 * sum(p.correct for p in parts) / sum(p.seconds for p in parts)
```

Check the parts one after the other: a passage takes about one speech-to-text call for each word. See [the rate limit](../cost-and-speed.md#the-rate-limit).

## Good to know

- **Do not compare languages.** One Kannada word can hold what takes three words in English. A goal for words per minute in English says nothing about Kannada.
- **A mark is a hint, not an exam.** The ear was tested with computer voices, not with children. Let a teacher hear the words before a mark counts.
- **A skipped word can come back as in doubt** when the next word sounds a little like it.
- **The voice of a child is personal data.** Ask the parents, and delete the clip after the check.
