"""A small client for the lab: every answer is kept on disk, every rupee is counted.

The cache key is a hash of the request, so a second run costs nothing. The key is
read from SARVAM_API_KEY. The cache lives in lab/bench/cache, outside git.
"""
import fcntl, hashlib, io, json, os, threading, time, wave
import numpy as np
import requests

HERE = os.path.dirname(os.path.abspath(__file__))
CACHE = os.path.join(HERE, "cache")
LEDGER = os.path.join(CACHE, "ledger.jsonl")
BASE = "https://api.sarvam.ai"
RATE = 16000

# Prices of 25 Dec 2026, pay as you go, in rupees.
STT_PER_SECOND = 0.49 / 60
TTS_PER_CHAR = 2.0 / 1000
CAP = float(os.environ.get("BENCH_CAP_RUPEES", "260"))

_lock = threading.Lock()
_spent = None
# Calls a minute. The account allows 150 of each kind. The whole lab may use 60 of speech to text, 30 here and 30
# in lab/human: the product needs the rest, and a check that loses its listens gives a worse answer.
_PER_MIN = {"stt": float(os.environ.get("BENCH_STT_PER_MIN", "25")), "tts": float(os.environ.get("BENCH_TTS_PER_MIN", "90"))}


class OutOfMoney(Exception):
    pass


def spent():
    global _spent
    with _lock:
        if _spent is None:
            _spent = 0.0
            if os.path.exists(LEDGER):
                with open(LEDGER) as f:
                    _spent = sum(json.loads(line)["rupees"] for line in f if line.strip())
        return _spent


def _pay(kind, units, rupees):
    global _spent
    spent()
    with _lock:
        _spent += rupees
        with open(LEDGER, "a") as f:
            f.write(json.dumps({"kind": kind, "units": round(units, 3), "rupees": round(rupees, 6)}) + "\n")


def _turn(kind):
    """Waits for a free slot. The next slot is kept in a file, so all processes of the bench share one limit."""
    os.makedirs(CACHE, exist_ok=True)
    with _lock, open(os.path.join(CACHE, f"slot-bench-{kind}"), "a+") as f:
        fcntl.flock(f, fcntl.LOCK_EX)
        f.seek(0)
        now = time.time()
        at = max(now, min(float(f.read() or 0), now + 120))
        f.truncate(0)
        f.write(str(at + 60 / _PER_MIN[kind]))
    time.sleep(max(0, at - now))


def _path(kind, key, ext):
    h = hashlib.sha256(json.dumps(key, sort_keys=True, ensure_ascii=False).encode()).hexdigest()[:24]
    d = os.path.join(CACHE, kind, h[:2])
    os.makedirs(d, exist_ok=True)
    return os.path.join(d, f"{h}.{ext}")


def _post(kind, url, cost, **kw):
    if os.environ.get("BENCH_OFFLINE"):
        raise RuntimeError("not in the cache")
    if spent() + cost > CAP:
        raise OutOfMoney(f"{spent():.2f} rupees spent, the cap is {CAP}")
    wait = 2
    for attempt in range(7):
        _turn(kind)
        try:
            # A new connection each time: one that waited for its turn is often closed by then.
            r = requests.post(BASE + url, headers={"api-subscription-key": os.environ["SARVAM_API_KEY"]}, timeout=60, **kw)
        except requests.RequestException as e:
            with open(os.path.join(CACHE, "refused.log"), "a") as f:
                f.write(f"{time.time():.0f} {kind} {type(e).__name__}\n")
            time.sleep(wait)
            wait *= 2
            continue
        if r.status_code == 200:
            return r
        if r.status_code in (429, 500, 502, 503, 504):
            with open(os.path.join(CACHE, "refused.log"), "a") as f:
                f.write(f"{time.time():.0f} {kind} {r.status_code} {r.headers.get('retry-after')}\n")
            time.sleep(wait)
            wait = min(wait * 2, 40)
            continue
        raise RuntimeError(f"{url} gave {r.status_code}: {r.text[:200]}")
    raise RuntimeError(f"{url} did not answer")


def _write(path, data):
    tmp = f"{path}.{threading.get_ident()}.tmp"
    with open(tmp, "wb") as f:
        f.write(data)
    os.replace(tmp, path)


def wav_bytes(x):
    b = io.BytesIO()
    with wave.open(b, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(RATE)
        w.writeframes((np.clip(x, -1, 1) * 32767).astype("<i2").tobytes())
    return b.getvalue()


def samples(data):
    """WAV bytes (16 bit, mono, 16 kHz) to an array. Streamed files hold a wrong length, so the header is read by hand."""
    at = data.find(b"data")
    raw = data[at + 8:]
    return np.frombuffer(raw[: len(raw) // 2 * 2], "<i2").astype(np.float32) / 32768


def speak(text, lang, speaker, pace=1.0, model="bulbul:v4-flash", temperature=0.4):
    """Text to speech. Gives an array of 16 kHz samples."""
    key = dict(text=text, language_code=lang, speaker=speaker, pace=pace, model=model, temperature=temperature,
               output_audio_codec="wav", speech_sample_rate=RATE)
    p = _path("tts", key, "wav")
    if not os.path.exists(p):
        cost = len(text) * TTS_PER_CHAR
        r = _post("tts", "/text-to-speech/stream", cost, json=key)
        if r.content[:4] != b"RIFF":
            raise RuntimeError("text to speech did not give a wav file")
        _pay("tts", len(text), cost)
        with _lock:
            # Two threads can ask for the same line at once, and each answer sounds a little different. The first one stays.
            if not os.path.exists(p):
                _write(p, r.content)
    with open(p, "rb") as f:
        return samples(f.read())


def listen(x, lang, mode="transcribe", keyterms=(), times=False):
    """Speech to text. Gives {"text", "words"} with words as [text, start, end]."""
    data = wav_bytes(x)
    key = dict(audio=hashlib.sha256(data).hexdigest(), lang=lang, mode=mode, keyterms=list(keyterms), times=times)
    p = _path("stt", key, "json")
    if not os.path.exists(p):
        form = {"model": "saaras:v4", "mode": mode, "language_code": lang}
        if keyterms:
            form["keyterms"] = json.dumps(list(keyterms), ensure_ascii=False)
        if times:
            form["timestamp_granularity"] = "word"
        seconds = len(x) / RATE
        # Billed by the second: count each clip as rounded up.
        cost = max(1, int(np.ceil(seconds))) * STT_PER_SECOND
        r = _post("stt", "/speech-to-text", cost, data=form, files={"file": ("clip.wav", data, "audio/wav")})
        _pay("stt", seconds, cost)
        _write(p, r.content)
    with open(p, "rb") as f:
        v = json.loads(f.read())
    words = [[w["text"], w["start"] or 0.0, w["end"] or 0.0] for w in v.get("words") or []]
    return {"text": v.get("transcript") or "", "words": words, "lang": v.get("language_code")}


def bill():
    out = {}
    if os.path.exists(LEDGER):
        for line in open(LEDGER):
            e = json.loads(line)
            t = out.setdefault(e["kind"], {"calls": 0, "units": 0.0, "rupees": 0.0})
            t["calls"] += 1
            t["units"] += e["units"]
            t["rupees"] += e["rupees"]
    return out
