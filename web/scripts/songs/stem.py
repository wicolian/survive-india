"""stem.py NAME ...   The voice of a sung take without the band (sung/<name>-voice.mp3), and how much it really sings: range, notes, held notes, distance to the beat."""
import concurrent.futures as cf, json, os, subprocess, sys, time, numpy as np, soundfile as sf, pyworld as pw
KEY = os.environ["ELEVENLABS_API_KEY"]
def stem(n):
    o = f"sung/{n}-voice.mp3"
    for again in range(6):
        if os.path.exists(o) and os.path.getsize(o) > 5000: return o
        r = subprocess.run(["curl", "-s", "-m", "120", "-w", "%{http_code}", "-K", "-", "-o", o, "https://api.elevenlabs.io/v1/audio-isolation", "-F", f"audio=@sung/{n}.mp3"], input=f'header = "xi-api-key: {KEY}"\n', capture_output=True, text=True).stdout
        if r != "200": os.path.exists(o) and os.remove(o); time.sleep(6)
    return None
def words(n): return [w for w in json.load(open(f"sung/{n}.json"))["words_timestamps"] if w["end_ms"] > w["start_ms"]]
def measure(n):
    f = stem(n)
    if not f: return n, "no stem"
    x, sr = sf.read(f); x = x.mean(1) if x.ndim > 1 else x; x = np.ascontiguousarray(x, dtype=np.float64); f0, t = pw.harvest(x, sr, f0_floor=80, f0_ceil=700, frame_period=10)
    e = np.array([np.sqrt((x[int(a * sr):int(a * sr) + sr // 50] ** 2).mean() + 1e-12) for a in t]); ok = (f0 > 0) & (e > .12 * np.percentile(e, 97)); st = np.where(ok, 12 * np.log2(np.maximum(f0, 1) / 146.83), np.nan)
    out = []
    for c in (0, 1):
        a, b = 3.84 + c * 7.68 - .3, 3.84 + (c + 1) * 7.68; s = st[(t >= a) & (t < b)]; v = s[~np.isnan(s)]
        if len(v) < 40: out.append("quiet"); continue
        d = np.abs(np.diff(s)); held = np.mean(d[~np.isnan(d)] < .25); notes = len([k for k in np.unique(np.round(v)) if np.mean(np.round(v) == k) > .05])
        out.append(f"range {np.percentile(v, 95) - np.percentile(v, 5):4.1f} notes {notes} held {held:.2f} voiced {len(v) / len(s):.2f} mid {146.83 * 2 ** (np.median(v) / 12):3.0f}Hz")
    w = words(n); lines = [round((w[i]["start_ms"] / 1000 - 3.84) / .48, 2) for i in (0, 2, 4, 6, 8, 10, 12, 14) if i < len(w)]
    return n, " | ".join(out), len(w), lines
if __name__ == "__main__":
    with cf.ThreadPoolExecutor(2) as p:
        for r in p.map(measure, sys.argv[1:]): print(*r, flush=True)
