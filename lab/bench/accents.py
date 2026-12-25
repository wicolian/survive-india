"""Accented learners: what does the ear say to people who are not native speakers?

    python3 accents.py speak     make the clips (ElevenLabs, needs ELEVENLABS_API_KEY)
    python3 accents.py           run the ear on them

Two kinds of learner. "light": a foreign voice reads the line in its own script. "heavy": the same voice
reads the Roman spelling as if it were English, which is what a beginner with a phrase book does.

Nobody knows which words these voices really said wrong, so there is no catch rate here: only how often
the ear says ok, slip and unsure. The audio is used for listening only. It is never sent to a voice copy.
"""
import concurrent.futures as cf, collections, json, os, sys
import numpy as np
import requests
import ear, sarvam

VOICES = {
    "american": "EXAVITQu4vr4xnSDxMaL", "british": "JBFqnCBsd6RMkjVDRZzb", "french": "xNtG3W2oqJs0cJZuTyBc",
    "german": "qsRYNVpXhNJiGXSfSkQ2", "indian": "tSVwqkJGEKjLklhiN0Nx",
}
HEAVY = ("american", "french", "german")
MODEL = "eleven_v3"


def eleven(text, voice, code):
    key = dict(text=text, voice=VOICES[voice], model=MODEL, code=code)
    p = sarvam._path("eleven", key, "pcm")
    if not os.path.exists(p):
        r = requests.post(f"https://api.elevenlabs.io/v1/text-to-speech/{VOICES[voice]}?output_format=pcm_16000",
                          headers={"xi-api-key": os.environ["ELEVENLABS_API_KEY"]}, timeout=90,
                          json={"text": text, "model_id": MODEL, "language_code": code})
        if r.status_code != 200:
            raise RuntimeError(f"{r.status_code} {r.text[:200]}")
        sarvam._write(p, r.content)
        with open(os.path.join(sarvam.CACHE, "eleven.jsonl"), "a") as f:
            f.write(json.dumps({"chars": len(text)}) + "\n")
    raw = open(p, "rb").read()
    return np.frombuffer(raw[: len(raw) // 2 * 2], "<i2").astype(np.float32) / 32768


def clips(langs, lines=8):
    for lang in langs:
        pairs = json.load(open(os.path.join(ear.REPO, "content", "pairs", f"{lang}.json")))["pairs"]
        for p in pairs[:lines]:
            line = p["aCarrier"]
            for v in VOICES:
                yield dict(lang=lang, line=line, text=line, voice=v, accent="light", code=lang[:2])
            for v in HEAVY:
                yield dict(lang=lang, line=line, text=ear.ask(op="roman", meant=line, lang=lang).lower(), voice=v, accent="heavy", code="en")


def speak(c):
    return eleven(c["text"], c["voice"], c["code"])


if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if a != "speak"]
    todo = list(clips(args or ["kn-IN", "hi-IN", "ta-IN"]))
    if "speak" in sys.argv:
        with cf.ThreadPoolExecutor(5) as ex:
            secs = [len(x) / sarvam.RATE for x in ex.map(speak, todo)]
        print(len(secs), "clips,", round(sum(secs)), "seconds,", sum(json.loads(l)["chars"] for l in open(os.path.join(sarvam.CACHE, "eleven.jsonl"))), "characters so far")
        sys.exit()
    from measure import the_ear

    def run(c):
        r, _, listens, _ = the_ear(speak(c), c["line"], c["lang"])
        return c, r
    count = collections.defaultdict(collections.Counter)
    out = []
    with cf.ThreadPoolExecutor(8) as ex:
        for c, r in ex.map(run, todo):
            for w in r["words"]:
                for k in ((c["lang"], c["accent"], "all"), ("all", c["accent"], c["voice"]), ("all", c["accent"], "all")):
                    count[k][w["verdict"]] += 1
                if w["verdict"] == "slip":
                    out.append([c["accent"], c["voice"], w["meant"], w["heard"], w["slip"]["kind"]])
    for k in sorted(count):
        n = sum(count[k].values())
        print(*k, n, "words", {v: f"{count[k][v] / n:.0%}" for v in ("ok", "slip", "unsure", "missing")})
    json.dump(dict(count={"|".join(k): dict(v) for k, v in count.items()}, slips=out), open(os.path.join(sarvam.CACHE, "accents.json"), "w"), ensure_ascii=False, indent=0)
