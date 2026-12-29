"""Does Bulbul say a price right when the text holds digits? Writes DIGITS.md.

Each price is spoken twice by each voice: "150 ರೂಪಾಯಿ" and the same price in words. Saaras writes down what it hears,
and the crate reads the number in it. The clip with words is the control: when that one is right and the one with digits
is wrong, the voice is at fault, not the listener.
"""
import concurrent.futures as cf, json, os
import numpy as np
import ear, sarvam
from say_numbers import RUPEES
from voices import VOICES

PRICES = [50, 80, 100, 120, 150, 180, 200, 220, 250, 300, 350, 500]
MODEL = "bulbul:v4-flash"
NAMES = {"kn-IN": "Kannada", "hi-IN": "Hindi", "ta-IN": "Tamil", "te-IN": "Telugu", "ml-IN": "Malayalam", "mr-IN": "Marathi",
         "bn-IN": "Bengali", "gu-IN": "Gujarati", "pa-IN": "Punjabi", "od-IN": "Odia"}


def one(job):
    lang, voice, price, how, text = job
    x = sarvam.speak(text, lang, voice, model=MODEL)
    pad = np.zeros(int(0.25 * sarvam.RATE), np.float32)
    heard = sarvam.listen(np.concatenate([pad, x, pad]), lang, "verbatim")["text"]
    return dict(lang=lang, voice=voice, price=price, how=how, text=text, heard=heard, value=ear.ask(op="rupees", meant=heard, lang=lang))


def kannada():
    """The fault in detail: other numbers, other writing, the older model, and the length of the speech."""
    say = json.load(open(os.path.join(ear.REPO, "content", "numbers", "kn-IN.json")))["say"]
    a, b = VOICES["kn-IN"][:2]
    jobs = [(f"{p} ರೂಪಾಯಿ", v, MODEL) for v in (a, b) for p in (100, 120, 150, 200, 250)]
    jobs += [(f"{say[str(p)]} ರೂಪಾಯಿ", v, MODEL) for v in (a, b) for p in (120, 150, 250)]
    jobs += [(f"{p} ರೂಪಾಯಿ", a, MODEL) for p in (110, 125, 130, 140, 160, 170, 180, 190, 1500, 2500)]
    jobs += [("₹150", a, MODEL), ("ಮೆಜೆಸ್ಟಿಕ್‌ಗೆ 150 ರೂಪಾಯಿ ಆಗುತ್ತೆ", a, MODEL)]
    jobs += [(f"{p} ರೂಪಾಯಿ", v, "bulbul:v3") for v in ("shubh", "priya") for p in (120, 150, 250)]

    def go(j):
        text, voice, model = j
        x = sarvam.speak(text, "kn-IN", voice, model=model)
        loud = np.nonzero(np.abs(x) > 0.02)[0]
        pad = np.zeros(int(0.25 * sarvam.RATE), np.float32)
        heard = sarvam.listen(np.concatenate([pad, x, pad]), "kn-IN", "verbatim")["text"]
        return f"| `{model}` | `{voice}` | {text} | {heard} | {(loud[-1] - loud[0]) / sarvam.RATE:.2f} s |"
    with cf.ThreadPoolExecutor(12) as ex:
        return ["", "## Kannada in detail", "",
                "\"Length\" is the time from the first to the last loud sound. It needs no listener. \"150 ರೂಪಾಯಿ\" in digits is about as long as",
                "\"100 ರೂಪಾಯಿ\", and shorter than the same price in words. So the tens are not spoken at all.", "",
                "| Model | Voice | Text given | Text heard | Length |", "|---|---|---|---|---|", *ex.map(go, jobs)]


SUMMARY = """## The fault, ready to send

**Kannada, `bulbul:v4-flash` and `bulbul:v3`: the tens of a price are lost when the text holds digits.**

- Text given: `150 ರೂಪಾಯಿ`, language `kn-IN`. Expected: "ನೂರ ಐವತ್ತು ರೂಪಾಯಿ". Heard: "ನೂರು ರೂಪಾಯಿ", which is 100 rupees.
- It happens for 110, 120, 130, 150, 160, 170, 190, 220, 250 and 350. It does not happen for 125, 140, 180, 1500 and 2500.
- It happens with "₹150" and inside a whole sentence too.
- The same price in words is always right (24 of 24). So the listener is not the cause.
- Hear it: [digits-150-kn.mp3](digits-150-kn.mp3), made on 28 December 2026. First `150 ರೂಪಾಯಿ`, then `ನೂರ ಐವತ್ತು ರೂಪಾಯಿ`.
- The nine other languages said all of their digit prices right (24 of 24 each).
- Sarvam's latest TTS model has the same fault (29 December 2026, the same two voices and 12 prices): 120, 150, 220, 250 and 350 were wrong with both
  voices, 10 of 24. In words 24 of 24 were right. Hear it: [digits-150-kn-latest.mp3](digits-150-kn-latest.mp3), first in digits, then in words.
- Why it matters: a voice agent tells a Kannada customer 100 rupees when the bill is 150.
- What we do until it is fixed: we write every price in words before we send it to the voice.
"""


def main():
    jobs = []
    for lang, rupees in RUPEES.items():
        say = json.load(open(os.path.join(ear.REPO, "content", "numbers", f"{lang}.json")))["say"]
        for v in VOICES[lang][:2]:
            for p in PRICES:
                jobs.append((lang, v, p, "digits", f"{p} {rupees}"))
                if str(p) in say:
                    jobs.append((lang, v, p, "words", f"{say[str(p)]} {rupees}"))
    rows = []
    with cf.ThreadPoolExecutor(20) as ex:
        for f in [ex.submit(one, j) for j in jobs]:
            try:
                rows.append(f.result())
            except RuntimeError as e:
                print("left out:", str(e)[:150])
    ok = lambda r: r["value"] == r["price"]
    words = {(r["lang"], r["voice"], r["price"]): r for r in rows if r["how"] == "words"}
    out = ["# Bulbul and prices in digits", "",
           f"Made by `digits.py`. Text to speech: `{MODEL}`, 16 kHz WAV, pace 1.0, temperature 0.4. Speech to text: `saaras:v4`, mode",
           "`verbatim`. Prices: " + ", ".join(map(str, PRICES)) + ". Two voices for each language.", "",
           "The same price is also spoken from words, as a control. \"Voice at fault\" counts the prices where the words came back",
           "right and the digits did not. No native speaker has listened to the clips.", "", *SUMMARY.splitlines(), "",
           "## All languages", "",
           "| Language | Digits right | Words right | Voice at fault |", "|---|---|---|---|"]
    faults = []
    for lang in RUPEES:
        d = [r for r in rows if r["lang"] == lang and r["how"] == "digits"]
        w = [r for r in rows if r["lang"] == lang and r["how"] == "words"]
        bad = [r for r in d if not ok(r) and (k := words.get((lang, r["voice"], r["price"]))) and ok(k)]
        faults += bad
        out.append(f"| {NAMES[lang]} | {sum(map(ok, d))} of {len(d)} | {sum(map(ok, w))} of {len(w)} | {len(bad)} |")
    out += ["", "## Each fault", "", "| Language | Voice | Text given | Text heard | Price heard | Same price in words, heard |", "|---|---|---|---|---|---|"]
    for r in faults:
        k = words[(r["lang"], r["voice"], r["price"])]
        out.append(f"| {r['lang']} | `{r['voice']}` | {r['text']} | {r['heard']} | {r['value'] if r['value'] is not None else 'none'} | {k['heard']} |")
    other = [r for r in rows if r["how"] == "words" and not ok(r)]
    if other:
        out += ["", "## Prices in words that did not come back", "", "The voice, the listener or our number reader can be at fault here.", "",
                "| Language | Voice | Text given | Text heard | Price read |", "|---|---|---|---|---|"]
        out += [f"| {r['lang']} | `{r['voice']}` | {r['text']} | {r['heard']} | {r['value'] if r['value'] is not None else 'none'} |" for r in other]
    out += kannada()
    with open(os.path.join(sarvam.HERE, "DIGITS.md"), "w") as f:
        f.write("\n".join(out) + "\n")
    print("\n".join(out))


if __name__ == "__main__":
    main()
