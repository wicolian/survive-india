"""Collects how Saaras writes spoken prices: say every number, listen in verbatim mode."""
import concurrent.futures as cf, json, os, sys
import numpy as np
import sarvam
from voices import VOICES

RUPEES = {"kn-IN": "ರೂಪಾಯಿ", "hi-IN": "रुपये", "ta-IN": "ரூபாய்", "te-IN": "రూపాయలు", "ml-IN": "രൂപ", "mr-IN": "रुपये",
          "bn-IN": "টাকা", "gu-IN": "રૂપિયા", "pa-IN": "ਰੁਪਏ", "od-IN": "ଟଙ୍କା"}
VALUES = list(range(1, 101)) + [110, 120, 125, 130, 150, 175, 180, 200, 220, 250, 280, 300, 350, 375, 400, 450, 500, 550, 600, 700, 750, 800, 900, 1000, 1200, 1500, 2000, 2500]


def one(job):
    lang, n = job
    x = sarvam.speak(f"{n} {RUPEES[lang]}", lang, VOICES[lang][n % 2])
    x = np.concatenate([np.zeros(3200), x, np.zeros(3200)])
    return lang, n, sarvam.listen(x, lang, "verbatim")["text"]


if __name__ == "__main__":
    langs = sys.argv[1:] or list(RUPEES)
    out = {}
    with cf.ThreadPoolExecutor(16) as ex:
        for lang, n, text in ex.map(one, [(l, n) for n in VALUES for l in langs]):
            out.setdefault(lang, {})[n] = text
    with open(os.path.join(sarvam.HERE, "cache", "numbers.json"), "w") as f:
        json.dump(out, f, ensure_ascii=False, indent=0)
    print(sarvam.bill())
