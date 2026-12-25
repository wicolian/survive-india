"""Sends clips to Saaras v4 and keeps every answer on disk, so that a second run costs nothing.

At most 10 calls a minute, one line per paid call in cost.json, and a stop at CAP rupees. The key is read from
SARVAM_API_KEY. Audio and raw answers stay in cache/, outside git.

    python3 -I hear.py diarbench 1 mni-IN sd-IN ...     (the set, how many clips, the languages)
"""
import hashlib, json, math, os, sys, time, wave
import requests

HERE = os.path.dirname(os.path.abspath(__file__))
CACHE = os.path.join(HERE, "cache")
COST = os.path.join(HERE, "cost.json")
PER_SECOND, CAP, PER_MIN = 0.49 / 60, 12.0, 10


def load(path, other):
    return json.load(open(path)) if os.path.exists(path) else other


def save(path, x):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    lines = ",\n".join(json.dumps(i, ensure_ascii=False) for i in x) if isinstance(x, list) else None
    with open(path + ".tmp", "w") as f:
        f.write("[\n" + lines + "\n]\n" if lines is not None else json.dumps(x, ensure_ascii=False, indent=1) + "\n")
    os.replace(path + ".tmp", path)


def hear(clip, lang):
    """The answer of Saaras for one wav: {"text", "seconds", "status"}; seconds is the time of the call."""
    data = open(os.path.join(CACHE, clip), "rb").read()
    h = hashlib.sha256(data + b"saaras:v4 transcribe " + lang.encode()).hexdigest()[:24]
    path = os.path.join(CACHE, "answers", lang, h + ".json")
    if os.path.exists(path):
        return load(path, None)
    with wave.open(os.path.join(CACHE, clip)) as w:
        long = w.getnframes() / w.getframerate()
    ledger = load(COST, [])
    rupees = round(math.ceil(long) * PER_SECOND, 5)
    if sum(x["rupees"] for x in ledger) + rupees > CAP:
        raise SystemExit("the cap is reached")
    for wait in (5, 15, 40, 0):
        mark = os.path.join(CACHE, "last-call")
        last = os.path.getmtime(mark) if os.path.exists(mark) else 0
        time.sleep(max(0, last + 60 / PER_MIN - time.time()))
        open(mark, "w").close()
        t = time.time()
        r = requests.post("https://api.sarvam.ai/speech-to-text", headers={"api-subscription-key": os.environ["SARVAM_API_KEY"]},
                          data=dict(model="saaras:v4", mode="transcribe", language_code=lang), files={"file": ("clip.wav", data, "audio/wav")}, timeout=60)
        took = time.time() - t
        if r.status_code not in (429, 500, 502, 503, 504):
            break
        time.sleep(wait)
    ok = r.status_code == 200
    out = dict(text=r.json().get("transcript") if ok else None, seconds=round(took, 2), status=r.status_code)
    if not ok:
        out["error"] = r.text[:300]
        print(lang, clip, out)
        if r.status_code >= 429:
            return out
    ledger.append(dict(at=time.strftime("%Y-%m-%d %H:%M"), what="speech-to-text saaras:v4", lang=lang, clip=clip, audio_seconds=round(long, 2), rupees=rupees if ok else 0))
    save(COST, ledger)
    save(path, out)
    return out


if __name__ == "__main__":
    kind, n = sys.argv[1], int(sys.argv[2])
    for lang in sys.argv[3:]:
        for c in load(os.path.join(CACHE, "clips", lang, kind, "clips.json"), [])[:n]:
            a = hear(c["clip"], lang)
            print(f"{lang} {a['seconds']} s\n   meant {c['reference']}\n   heard {a['text']}", flush=True)
    print("rupees so far: %.2f" % sum(x["rupees"] for x in load(COST, [])))
