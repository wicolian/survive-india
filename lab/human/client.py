"""Speech-to-text for the human test: every answer is kept on disk, every second and rupee is counted.

The cache key is a hash of the request, so a second run costs nothing. The key is read from
SARVAM_API_KEY. The cache lives in lab/human/cache, outside git.
"""
import fcntl, hashlib, io, json, math, os, threading, time, wave
import numpy as np
import requests

HERE = os.path.dirname(os.path.abspath(__file__))
CACHE = os.path.join(HERE, "cache")
LEDGER = os.path.join(CACHE, "ledger.jsonl")
# All runs of lab/human and lab/compare share this queue: 25 calls a minute. Other labs have their own. The product uses the same account
# (150 a minute), and it loses listens when the labs take more.
SLOTS = os.path.join(CACHE, "slot-stt")
# Clean sets are kept apart, outside the repository, so that nobody tunes the ear on them by accident.
CLEAN = os.path.expanduser(os.environ.get("HUMAN_CLEAN_DIR", "~/.cache/survive-india/proof-clean"))
RATE = 16000
PER_SECOND = 0.49 / 60  # rupees, pay as you go, 25 Dec 2026. Billed by the second.
CAP = float(os.environ.get("HUMAN_CAP_RUPEES", "180"))
PER_MIN = float(os.environ.get("HUMAN_STT_PER_MIN", "25"))

_lock = threading.RLock()  # spent() takes it too, inside _reserve
_http = threading.local()
_spent, _read, _open = 0.0, 0, 0.0  # rupees in the ledger, how far it was read, rupees of calls that run now


class OutOfMoney(Exception):
    pass


class NotCached(Exception):
    pass


cached_only = False  # True: never call, raise NotCached when an answer is not on disk


def ledger():
    if not os.path.exists(LEDGER):
        return []
    with open(LEDGER) as f:
        return [json.loads(x) for x in f if x.strip()]


def spent():
    """Rupees in the ledger. Read again each time, because other runs write to it too."""
    global _spent, _read
    if os.path.exists(LEDGER):
        # With the lock: two threads that read together counted the same lines twice, and a run stopped too early.
        with _lock, open(LEDGER) as f:
            f.seek(_read)
            for line in iter(f.readline, ""):
                if not line.endswith("\n"):
                    break
                _spent += json.loads(line)["rupees"]
                _read = f.tell()
    return _spent


def _reserve(rupees):
    """Takes the money before the call, so that parallel calls cannot pass the cap together."""
    global _open
    with _lock:
        if spent() + _open + rupees > CAP:
            raise OutOfMoney(f"{_spent:.2f} rupees spent, the cap is {CAP}")
        _open += rupees


def _give_back(rupees):
    global _open
    with _lock:
        _open -= rupees


def _turn():
    os.makedirs(os.path.dirname(SLOTS), exist_ok=True)
    with _lock, open(SLOTS, "a+") as f:
        fcntl.flock(f, fcntl.LOCK_EX)
        f.seek(0)
        now = time.time()
        at = max(now, min(float(f.read() or 0), now + 900))
        f.truncate(0)
        f.write(str(at + 60 / PER_MIN))
    time.sleep(max(0, at - now))


def write(path, data):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = f"{path}.{os.getpid()}.{threading.get_ident()}.tmp"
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


def read_wav(path):
    with wave.open(path) as w:
        assert (w.getframerate(), w.getnchannels(), w.getsampwidth()) == (RATE, 1, 2), path
        return np.frombuffer(w.readframes(w.getnframes()), "<i2").astype(np.float32) / 32768


def _send(data, form):
    if not hasattr(_http, "s"):
        _http.s = requests.Session()
    wait, last = 2, ""
    for _ in range(8):
        _turn()
        try:
            r = _http.s.post("https://api.sarvam.ai/speech-to-text", data=form, timeout=60,
                             headers={"api-subscription-key": os.environ["SARVAM_API_KEY"]},
                             files={"file": ("clip.wav", data, "audio/wav")})
        except requests.RequestException as e:
            last = type(e).__name__
        else:
            if r.status_code == 200:
                return r.content
            last = str(r.status_code)
            with _lock, open(os.path.join(CACHE, "refused.log"), "a") as f:
                f.write(f"{time.strftime('%Y-%m-%d %H:%M:%S')} {last}\n")
            if r.status_code not in (429, 500, 502, 503, 504):
                raise RuntimeError(f"speech-to-text gave {r.status_code}: {r.text[:200]}")
        time.sleep(wait)
        wait = min(wait * 2, 40)
    raise RuntimeError(f"speech-to-text did not answer ({last})")


def listen(x, lang, mode="transcribe", keyterms=(), times=False, purpose=""):
    """Gives {"text", "words"} with words as [text, start, end]."""
    data = wav_bytes(x)
    key = dict(audio=hashlib.sha256(data).hexdigest(), lang=lang, mode=mode, keyterms=list(keyterms), times=times)
    h = hashlib.sha256(json.dumps(key, sort_keys=True, ensure_ascii=False).encode()).hexdigest()[:24]
    path = os.path.join(CACHE, "stt", h[:2], h + ".json")
    if not os.path.exists(path):
        if cached_only:
            raise NotCached(path)
        form = {"model": "saaras:v4", "mode": mode, "language_code": lang}
        if keyterms:
            form["keyterms"] = json.dumps(list(keyterms), ensure_ascii=False)
        if times:
            form["timestamp_granularity"] = "word"
        seconds = len(x) / RATE
        cost = max(1, math.ceil(seconds)) * PER_SECOND  # each call counted as rounded up
        _reserve(cost)
        try:
            answer = _send(data, form)
            write(path, answer)
            with _lock, open(LEDGER, "a") as f:
                f.write(json.dumps(dict(lang=lang, purpose=purpose, seconds=round(seconds, 3), rupees=round(cost, 6))) + "\n")
        finally:
            _give_back(cost)
    with open(path, "rb") as f:
        v = json.loads(f.read())
    return {"text": v.get("transcript") or "", "words": [[w["text"], w["start"] or 0.0, w["end"] or 0.0] for w in v.get("words") or []]}
