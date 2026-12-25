"""Marks a passage that is read aloud.

    python grade.py passage.wav "the text of the passage" kn-IN
"""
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
