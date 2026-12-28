"""speak.py TAKE [scene...]   Each hook line once in the character's own Bulbul voice, as voice/<scene>-<line>-<take>.wav. Keeps what is there. Counts the rupees."""
import concurrent.futures as cf, json, os, re, sys, urllib.request
from hooks import hooks
KEY = os.environ["SARVAM_API_KEY"]; os.makedirs("voice", exist_ok=True)
take = sys.argv[1]; want = sys.argv[2:]
def say(scene, h, n):
    out = f"voice/{scene}-{n}-{take}.wav"
    if os.path.exists(out): return 0, out, "kept"
    v = h["voice"]; t = v.get("acting", {}).get("talk") or {}
    text = h["lines"][n]["text"].rstrip("!") + "!"
    body = {"text": text, "language_code": h["lang"], "model": v["model"], "speaker": v["speaker"], "pace": 0.85, "output_audio_codec": "wav", "speech_sample_rate": 24000,
            **{k: t[k] for k in ("pitch", "loudness", "temperature") if k in t}}
    ask = urllib.request.Request("https://api.sarvam.ai/text-to-speech/stream", json.dumps(body).encode(), {"api-subscription-key": KEY, "content-type": "application/json"})
    try: sound = urllib.request.urlopen(ask, timeout=60).read()
    except urllib.error.HTTPError as e: return 0, out, e.read()[:200].decode()
    open(out, "wb").write(sound); return len(text), out, text
H = hooks(); jobs = [(s, h, n) for s, h in H.items() if not want or s in want for n in (0, 1, 3)]
with cf.ThreadPoolExecutor(3) as p: got = list(p.map(lambda j: say(*j), jobs))
for g in got: print(*g)
c = sum(g[0] for g in got); print("characters", c, "about rupees", round(c * 0.002, 2))
