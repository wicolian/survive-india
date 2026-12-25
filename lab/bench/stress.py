"""Hard conditions: does the ear stay fair to a speaker who said everything right?

    python3 stress.py                 all conditions, all languages below
    python3 stress.py --wrong         also print each false alarm
    python3 stress.py --groups scene --hard clean      the lines that a player says, in all 10 languages
    python3 stress.py --pairs 8       both numbers in each condition: slips caught and false alarms, on the clips of measure.py

Each line is said right by two voices, then made worse: street noise at 10 and 5 dB, a phone line, a clip with a
cut end. The lines hold what real speakers say: one word, English words, names, prices. "slip" on any of them is
a false alarm. "unsure" is the safe answer. The group "street" holds the words that an older ear called wrong in
Bulbul's own voice, in lines that "Read the street" wrote, and words that lost their first sound in a cut.
"""
import argparse, concurrent.futures as cf, glob, json, os, subprocess
import numpy as np
import ear, sarvam
import measure
from measure import the_ear, RATE
from voices import VOICES

LINES = {
    "kn-IN": {"one word": ["ಹಳ್ಳಿ", "ಬೇಡ", "ಸರಿ", "ಎಷ್ಟು"],
              "english": ["ಮೀಟರ್ ಹಾಕಿ ಸರ್", "ಮೆಜೆಸ್ಟಿಕ್ ಬಸ್ ಸ್ಟಾಪ್ ಹತ್ತಿರ ನಿಲ್ಲಿಸಿ", "ಟ್ರಾಫಿಕ್ ತುಂಬಾ ಜಾಸ್ತಿ ಇದೆ"],
              "names": ["ನನ್ನ ಹೆಸರು ರಾಹುಲ್", "ಅನಿತಾ ಮತ್ತು ಸುರೇಶ್ ಬಂದರು"],
              "numbers": ["ನೂರ ಐವತ್ತು ರೂಪಾಯಿ ಕೊಡ್ತೀನಿ", "ಇನ್ನೂರು ರೂಪಾಯಿ ಜಾಸ್ತಿ ಆಯ್ತು"],
              "street": ["ಮಸಾಲಾ ವಡದ ಬೆಲೆ ಎಷ್ಟು?", "ಒಂದು ಇಡ್ಲಿ ವಡ ಕೊಡಿ.", "ಪ್ಲೇನ್ ದೋಸೆಯಲ್ಲಿ ಖಾರ ಕಡಿಮೆ ಮಾಡಿ.", "ರವೆ ಇಡ್ಲಿ ಇವತ್ತು ಸಿದ್ಧವಾಗಿದೆಯೇ?",
                         "ಅಣ್ಣ ಇಲ್ಲಿ ನಿಲ್ಲಿಸಿ", "ಹಾಲು ಎಷ್ಟು ರೂಪಾಯಿ", "ಒಂದು ಲೀಟರ್ ಹಾಲು ಕೊಡಿ"]},
    "hi-IN": {"one word": ["गाँव", "नहीं", "ठीक", "कितना"],
              "english": ["मीटर से चलो भैया", "बस स्टॉप के पास रोक दो", "ट्रैफिक बहुत ज्यादा है"],
              "names": ["मेरा नाम राहुल है", "अनीता और सुरेश आए थे"],
              "numbers": ["एक सौ पचास रुपये दूँगा", "दो सौ रुपये बहुत ज्यादा है"],
              "street": ["पुरुष शौचालय कहाँ है?", "क्या पुरुष शौचालय खुला है?", "क्या मैं पुरुष शौचालय इस्तेमाल कर सकता हूँ?", "यह सुपर फास्ट ट्रेन है",
                         "फास्ट ट्रेन कहाँ रुकती है"]},
    "ta-IN": {"one word": ["பள்ளி", "வேண்டாம்", "சரி", "எவ்வளவு"],
              "english": ["மீட்டர் போடுங்க அண்ணா", "பஸ் ஸ்டாப் பக்கத்துல நிறுத்துங்க", "டிராஃபிக் ரொம்ப அதிகமா இருக்கு"],
              "names": ["என் பேர் ராகுல்", "அனிதாவும் சுரேஷும் வந்தாங்க"],
              "numbers": ["நூத்தி ஐம்பது ரூபாய் தரேன்", "இருநூறு ரூபாய் ரொம்ப அதிகம்"],
              "street": ["சமத்து என்றால் என்ன அர்த்தம்?", "சேலை விபத்து வரிசை நல்லா இருக்கு.", "இந்த சாலை வரிசையை எழுதியவர் யார்?", "சேலை விபத்து அறிவுரை பிடிக்கும்.",
                         "எவ்வளவு நேரம் ஆகும்"]},
}


def scene_lines(lang):
    """Every line that the scenes give a player to say, with a price in it."""
    price = json.load(open(os.path.join(ear.REPO, "content", "numbers", f"{lang}.json")))["say"]["150"]
    out = []
    for f in sorted(glob.glob(os.path.join(ear.REPO, "content", "scenes", "*.json"))):
        scene = json.load(open(f))
        if scene["lang"] == lang:
            out += [h["text"].replace("{offer}", price) for h in scene["hints"]]
    return list(dict.fromkeys(out))


def street(n, seed=7):
    """Made-up street noise: a low rumble, a hiss, and other people talking (four voices of other clips, mixed)."""
    rng = np.random.default_rng(seed)
    white = rng.standard_normal(n + 400)
    rumble = np.convolve(white, np.ones(400) / 400, "valid")[:n]
    hiss = white[:n]
    talk = np.zeros(n)
    for lang, voice, text in [("hi-IN", 0, "अरे भैया इधर आओ जल्दी करो"), ("kn-IN", 1, "ಇಲ್ಲಿ ಬನ್ನಿ ಸರ್ ಒಳ್ಳೆ ಹಣ್ಣು ಇದೆ"),
                              ("ta-IN", 0, "அண்ணா கொஞ்சம் வழி விடுங்க"), ("hi-IN", 1, "ताज़ा सब्ज़ी ले लो सस्ती सब्ज़ी")]:
        y = sarvam.speak(text, lang, VOICES[lang][voice])
        talk += np.resize(np.roll(y, int(rng.integers(len(y)))), n)
    level = lambda v, k: k * v / (np.sqrt(np.mean(v ** 2)) + 1e-9)
    return (level(rumble, 1.0) + level(hiss, 0.25) + level(talk, 0.8)).astype(np.float32)


def noisy(x, snr):
    loud = np.abs(x) > 0.02
    speech = np.sqrt(np.mean(x[loud] ** 2)) if loud.any() else 0.05
    z = street(len(x))
    return np.clip(x + z * speech / np.sqrt(np.mean(z ** 2)) * 10 ** (-snr / 20), -1, 1).astype(np.float32)


def phone(x):
    raw = subprocess.run(["sox", "-t", "f32", "-r", str(RATE), "-c", "1", "-", "-t", "f32", "-", "sinc", "300-3400", "rate", "8000", "rate", str(RATE)],
                         input=x.astype("<f4").tobytes(), capture_output=True, check=True).stdout
    return np.frombuffer(raw, "<f4").copy()


def cut_end(x):
    """The microphone closed too early: the last 0.35 seconds of speech are gone."""
    loud = np.nonzero(np.abs(x) > 0.02)[0]
    return x[: max(RATE // 4, (loud[-1] if len(loud) else len(x)) - int(0.35 * RATE))]


HARD = {"clean": lambda x: x, "noise 10 dB": lambda x: noisy(x, 10), "noise 5 dB": lambda x: noisy(x, 5), "phone line": phone, "end cut off": cut_end}


def run(job):
    lang, group, line, voice, hard = job
    x = HARD[hard](sarvam.speak(line, lang, voice))
    return job, the_ear(x, line, lang)[0]["words"]


def both_numbers(langs, most, hard, wrong):
    """The clips of measure.py, made worse. A slip counts only when it was heard in the clean clip."""
    with cf.ThreadPoolExecutor(8) as ex:
        clean = list(ex.map(measure.run, [c for l in langs for c in measure.clips(l, most, 0)]))
    clean = [c for c in clean if not c["slip"] or c["spoken"]]

    def worse(job):
        c, h = job
        x = HARD[h](sarvam.speak(c["text"], c["lang"], c["voice"]))
        return c, h, the_ear(x, c["line"], c["lang"])[0]["words"]
    with cf.ThreadPoolExecutor(8) as ex:
        done = list(ex.map(worse, [(c, h) for h in hard for c in clean if h != "end cut off" or not c["slip"]]))
    print("| Language | Condition | Slips caught | together / alone | Not sure, slips | False alarms, words said right | together / alone | Not sure, words said right | Missing |")
    print("|---|---|---|---|---|---|---|---|---|")
    for l in langs + (["all"] if len(langs) > 1 else []):
        for h in hard:
            rows = [(c, ws) for c, k, ws in done if k == h and l in (c["lang"], "all")]
            slips = [ws[c["word"]] for c, ws in rows if c["slip"]]
            # The last word of a clip that lost its end was not said.
            right = [w for c, ws in rows for i, w in enumerate(ws) if not (c["slip"] and i == c["word"]) and not (h == "end cut off" and i == len(ws) - 1)]
            n = lambda ws, v: sum(w["verdict"] == v for w in ws)
            kinds = lambda ws: " / ".join(str(sum(w["proof"] == k for w in ws)) for k in ("together", "alone"))
            of = lambda a, ws: f"{a} of {len(ws)} ({100 * a / len(ws):.1f}%)" if ws else "none"
            print("|", " | ".join([l, h, of(n(slips, "slip"), slips), kinds(slips), str(n(slips, "unsure")), of(n(right, "slip"), right), kinds(right), of(n(right, "unsure"), right), str(n(right, "missing"))]), "|")
    if wrong:
        for c, h, ws in done:
            for i, w in enumerate(ws):
                if w["verdict"] == "slip" and not (c["slip"] and i == c["word"]):
                    print("FALSE", c["lang"], h, w["meant"], "->", w["heard"], w["slip"]["kind"], w["proof"], "|", c["text"])


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("langs", nargs="*")
    ap.add_argument("--hard", nargs="*", default=list(HARD))
    ap.add_argument("--groups", nargs="*", default=["one word", "english", "names", "numbers", "street"])
    ap.add_argument("--wrong", action="store_true")
    ap.add_argument("--pairs", type=int, help="count slips too, on this many pairs of each language")
    o = ap.parse_args()
    if o.pairs:
        both_numbers(o.langs or list(LINES), o.pairs, o.hard, o.wrong)
        return print({k: (v["calls"], round(v["rupees"], 1)) for k, v in sarvam.bill().items()})
    jobs = [(l, g, t, v, h) for l in o.langs or LINES for g in o.groups for t in LINES.get(l, {}).get(g, []) for v in VOICES[l][:2] for h in o.hard if g != "scene"]
    if "scene" in o.groups:
        jobs += [(l, "scene", t, VOICES[l][i % 4], h) for l in o.langs or VOICES for i, t in enumerate(scene_lines(l)) for h in o.hard]
    with cf.ThreadPoolExecutor(16) as ex:
        done = list(ex.map(run, jobs))

    def row(name, rows):
        ws = [w["verdict"] for _, r in rows for w in r]
        if ws:
            print(f"{name:14} {len(ws):4} words | " + "  ".join(f"{v} {100 * ws.count(v) / len(ws):5.1f}%" for v in ("ok", "slip", "unsure", "missing")))
    for h in o.hard:
        row(h, [d for d in done if d[0][4] == h])
    print()
    for g in o.groups:
        row(g, [d for d in done if d[0][1] == g])
    print()
    for l in VOICES:
        row(l, [d for d in done if d[0][0] == l])
    if o.wrong:
        for (l, g, t, v, h), r in done:
            for w in r:
                if w["verdict"] == "slip" and not (h == "end cut off" and w is r[-1]):
                    print("FALSE", l, h, "|", w["meant"], "->", w["heard"], w["slip"]["kind"], "|", t)
    print({k: (v["calls"], round(v["rupees"], 1)) for k, v in sarvam.bill().items()})


if __name__ == "__main__":
    main()
