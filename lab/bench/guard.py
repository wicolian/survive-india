"""A guard for words with a known near word: is it a slip, or only fast speech? A trial, not what the ear does.

    python3 guard.py

When the line and every listen with a neighbour wrote the right word, and only the lone listens accuse, the lone listens
are weak proof: they hear the same cut, so they make the same mistake together. The trial adds one listen of another
kind: the word with a part of each neighbour, half a word that adds no sense. Cases: planted slips of the auto ride that
only the lone rule catches, and Tamil words that real people said right (OpenSLR 65, a set that was used before).
"""
import json, os, wave
import numpy as np
import ear, measure, narrow, replay, sarvam
from explore import cut

WIDE = (0.12, 0.2, 0.3)
LEAD = os.path.expanduser("~/.cache/survive-india/lizard-chaitra-staging.wav")


def cases():
    for c in narrow.clips("kn-IN", "bengaluru-auto", 1):
        yield ("slip" if c["slip"] else "right"), c["voice"][:7], c["lang"], c["line"], c["at"], sarvam.speak(c["text"], c["lang"], c["voice"])
    if os.path.exists(LEAD):
        with wave.open(LEAD) as w:
            yield "slip", "staging", "kn-IN", "ನಮ್ಮ ಹಳ್ಳಿ ತುಂಬಾ ದೂರ ಇದೆ", 1, np.frombuffer(w.readframes(w.getnframes()), "<i2").astype(np.float32) / 32768
    clips = {c["id"]: c for c in json.load(open(os.path.join(replay.HUMAN, "clips", "ta-IN.json")))["clips"]}
    for name, at in (("tag_04140_01400664631", 6), ("tag_09720_00747403932", 3)):
        yield "right", name[:9], "ta-IN", clips[name]["text"], at, replay.sound(clips[name])


def main():
    os.environ.pop("BENCH_OFFLINE", None)
    for truth, who, lang, line, i, x in cases():
        r, heard, _, _ = measure.the_ear(x, line, lang)
        w = r["words"][i]
        if w["verdict"] != "slip":
            continue
        by = {h["id"]: h["text"] for h in heard}
        same = lambda t: bool((ear.hear(w["meant"], t, lang) or {}).get("same"))
        beside = [by[k] for k in (i, i + 1) if k and k in by]
        if not all(map(same, beside)):
            continue
        lone = [by[k + i] for k in (101, 201, 301) if k + i in by]
        out = []
        for wide in WIDE:
            text = sarvam.listen(cut(x, max(0, w["start"] - wide), w["end"] + wide), lang, "verbatim", [], False)["text"]
            h = ear.hear(w["meant"], text, lang) or {}
            near = h.get("near") and ear.ask(op="compare", meant=w["heard"], heard=h["text"], lang=lang)["same"]
            out.append(f"{wide}: {text} = {'slip' if near else 'right' if h.get('same') else 'not sure'}")
        print(f"{truth:5} | {who} | {w['meant']} -> {w['heard']} | beside: {' / '.join(beside)} | alone: {' / '.join(lone)} | " + " | ".join(out), flush=True)
    print(sarvam.bill())


if __name__ == "__main__":
    main()
