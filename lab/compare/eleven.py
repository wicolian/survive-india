"""ElevenLabs speech-to-text and text-to-speech for the side-by-side test. Every answer is kept on disk and counted.

For tests only: the product never calls ElevenLabs. The key is read from ELEVENLABS_API_KEY.
"""
import hashlib, json, os, sys, threading, time
import requests

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(os.path.dirname(HERE), "human"))
import client  # noqa: E402

CACHE, LEDGER = os.path.join(HERE, "cache"), os.path.join(HERE, "cache", "ledger.jsonl")
LISTENS, SPEAKS = "scribe_v3", "eleven_v4"
MAX_SECONDS, MAX_CHARS = 7200, 300_000
API = "https://api.elevenlabs.io/v1/"
_lock, _busy = threading.Lock(), threading.Semaphore(6)


def used():
    v = dict(seconds=0.0, chars=0, listens=0, spoken=0)
    if os.path.exists(LEDGER):
        with open(LEDGER) as f:
            for x in map(json.loads, f):
                v["seconds"] += x.get("seconds", 0)
                v["chars"] += x.get("chars", 0)
                v["listens"] += "seconds" in x
                v["spoken"] += "chars" in x
    return v


def _post(path, cost, **kw):
    with _lock:
        u = used()
        if u["seconds"] + cost.get("seconds", 0) > MAX_SECONDS or u["chars"] + cost.get("chars", 0) > MAX_CHARS:
            raise client.OutOfMoney("the ElevenLabs limit of this test is reached")
    if client.cached_only:
        raise client.NotCached(path)
    wait = 2
    for _ in range(7):
        with _busy:
            try:
                r = requests.post(API + path, headers={"xi-api-key": os.environ["ELEVENLABS_API_KEY"]}, timeout=90, **kw)
            except requests.RequestException as e:
                code, why = 0, type(e).__name__
            else:
                code, why = r.status_code, r.text[:200] if r.status_code != 200 else ""
        if code == 200:
            with _lock, open(LEDGER, "a") as f:
                f.write(json.dumps(dict(cost, path=path.split("/")[0])) + "\n")
            return r.content
        if code not in (0, 429, 500, 502, 503, 504):
            break
        time.sleep(wait)
        wait *= 2
    raise RuntimeError(f"ElevenLabs gave {code}: {why}")


def _key(**k):
    return hashlib.sha256(json.dumps(k, sort_keys=True, ensure_ascii=False).encode()).hexdigest()[:24]


def listen(x, lang, keyterms=()):
    """Scribe on one clip, with the language given. Gives {"text", "words"} in the shape of client.listen."""
    data = client.wav_bytes(x)
    path = os.path.join(CACHE, "scribe", _key(audio=hashlib.sha256(data).hexdigest(), lang=lang, model=LISTENS, keyterms=list(keyterms)) + ".json")
    if not os.path.exists(path):
        form = [("model_id", LISTENS), ("language_code", {"od": "or"}.get(lang[:2], lang[:2])), ("timestamps_granularity", "word"),
                ("tag_audio_events", "false"), ("temperature", "0"), ("seed", "7")] + [("keyterms", k) for k in keyterms]
        client.write(path, _post("speech-to-text", dict(seconds=round(len(x) / client.RATE, 3)), data=form, files={"file": ("clip.wav", data, "audio/wav")}))
    with open(path, "rb") as f:
        v = json.loads(f.read())
    return {"text": v["text"].strip(), "words": [[w["text"], w["start"], w["end"]] for w in v["words"] if w["type"] == "word"]}


def speak(text, lang, voice):
    """A sentence in one voice. Gives the path of a 16 kHz wav file."""
    import numpy as np
    path = os.path.join(CACHE, "voice", _key(text=text, lang=lang, voice=voice, model=SPEAKS) + ".wav")
    if not os.path.exists(path):
        raw = _post(f"text-to-speech/{voice}?output_format=pcm_16000", dict(chars=len(text)),
                    json=dict(text=text, model_id=SPEAKS, language_code={"od": "or"}.get(lang[:2], lang[:2]), seed=7))
        client.write(path, client.wav_bytes(np.frombuffer(raw, "<i2").astype(np.float32) / 32768))
    return path
