"""What was really said, word by word, for 10 Indian languages on top of Sarvam speech-to-text.

    from strict_ear import check

    report = check("clip.wav", "ನಮ್ಮ ಹಳ್ಳಿ ತುಂಬಾ ದೂರ ಇದೆ", "kn-IN")
    for word in report.words:
        if word.verdict == "slip":
            print(word.meant, "was said as", word.heard)
"""
from ._check import Added, Akshara, EarError, Listen, Reading, Report, Slip, Usage, Word, check
from ._core import aksharas, listens, next_probes, plain_words, plan, report, rivals, roman

__all__ = ["Added", "Akshara", "EarError", "Listen", "Reading", "Report", "Slip", "Usage", "Word", "aksharas", "check", "listens", "next_probes", "plain_words", "plan", "report", "rivals", "roman"]
