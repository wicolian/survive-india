"""cut.py NAME[:CHORUS] ...   A sung take becomes the song of the game: two beats of drums, one chorus, the last hit, and his own voice shouts. Gives cut/<scene>~<n><chorus>.wav and .json"""
import json, os, subprocess, sys, concurrent.futures as cf, numpy as np, soundfile as sf
from hooks import hooks
from stem import stem, words
SR = 48000; B = .48; START = 8 * B; LONG = 16 * B; END = START + 2 * LONG; HIT = 18 * B; H = hooks(); TAKE = json.load(open("take.json"))
def join(y, parts):
    """Pieces of the take in a row. Each seam is on a beat, with 12 ms of crossfade."""
    f = int(.012 * SR); out = np.zeros((0, 2))
    for a, b in parts:
        i, j = int(round(a * SR)), int(round(b * SR)); p = y[max(0, i - f):j].copy()
        if len(out): r = np.linspace(0, 1, f)[:, None]; out[-f:] = out[-f:] * (1 - r) + p[:f] * r; out = np.concatenate([out, p[f:]])
        else: out = y[i:j].copy()
    return out
def shout(scene):
    """His voice in the ride: 'okay, let us go'. A seller calls 'come, come'. Not moved, not tuned."""
    k = 0 if scene in ("bengaluru-fruit", "bengaluru-flowers") else 1; x, sr = sf.read(f"voice/{scene}-{k}-{TAKE.get(scene, 'a')}.wav"); e = np.convolve(np.abs(x), np.ones(sr // 50) / (sr // 50), "same"); on = np.where(e > .03 * e.max())[0]
    x = x[max(0, on[0] - sr // 50):on[-1] + sr // 12]; from scipy.signal import resample_poly
    x = resample_poly(x, SR, sr); x[-SR // 25:] *= np.linspace(1, 0, SR // 25); return x / np.abs(x).max()
def cut(arg):
    name, _, c = arg.partition(":"); c = int(c or 0); scene, n = name.rsplit("-", 1); h = H[scene]; a = START + c * LONG
    y, sr = sf.read(f"sung/{name}.mp3"); assert sr == SR; s, sr2 = sf.read(stem(name)); s = s if s.ndim > 1 else np.stack([s, s], 1)
    if sr2 != SR: from scipy.signal import resample_poly; s = resample_poly(s, SR, sr2, axis=0)
    parts = [(START - 2 * B, START), (a, a + LONG), (END, END + 1.6)]; song, voice = join(y, parts), join(s, parts)
    cry = shout(scene); total = HIT + .3 + len(cry) / SR + .25; song = np.pad(song, ((0, max(0, int(total * SR) - len(song))), (0, 0)))[:int(total * SR)]; i = int((HIT + .3) * SR)
    loud = np.sqrt((song[int(.96 * SR):int(HIT * SR)] ** 2).mean()); k = np.sqrt((cry ** 2).mean()); bed = np.ones(len(song)); bed[i:] = np.maximum(.25, 1 - np.arange(len(song) - i) / (.2 * SR)); song *= bed[:, None]; m = min(len(cry), len(song) - i); song[i:i + m] += (cry[:m] * loud / k * 1.0)[:, None]
    os.makedirs("cut", exist_ok=True); out = f"cut/{scene}~{n}{'ab'[c]}"; sf.write(out + "-raw.wav", song, SR)
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", out + "-raw.wav", "-af", "loudnorm=I=-15:TP=-1.5:LRA=9", "-ar", "44100", out + ".wav"], check=True); os.remove(out + "-raw.wav")
    v = np.pad(voice.mean(1), (0, max(0, len(song) - len(voice))))[:len(song)]; hop = SR // 25; r = np.sqrt([(v[j:j + hop] ** 2).mean() for j in range(0, len(v) - hop + 1, hop)]); r /= np.percentile(r[r > .1 * r.max()], 90)
    r[int(HIT * 25):] = 0; q = np.zeros(len(song)); q[i:i + m] = cry[:m]; q = np.sqrt([(q[j:j + hop] ** 2).mean() for j in range(0, len(q) - hop + 1, hop)]); r = np.maximum(r, q / np.percentile(q[q > 0], 88)); r[r < .12] = 0
    ws = [w for w in words(name) if "{" not in w["word"]]; count = sum(len(l["text"].split()) for l in h["lines"]); ws = [w for w in ws if a - .3 <= w["start_ms"] / 1000 < a + LONG - .1]; same = lambda x: x.strip(",!।. "); it = iter(ws)
    if [same(w["word"]) for w in ws] != [same(t) for l in h["lines"] for t in l["text"].split()]: os.remove(out + ".wav"); return name, "ab"[c], "OUT, other words:", " ".join(w["word"] for w in ws)
    lines = []
    for l in h["lines"]:
        g = [next(it) for _ in l["text"].split()]
        t = lambda ms: round(ms / 1000 - a + 2 * B, 3); lines.append({"words": [t(x["start_ms"]) for x in g], "end": t(g[-1]["end_ms"])})
    json.dump({"lines": lines, "level": "".join(str(int(min(9, round(z * 9)))) for z in r), "long": round(len(song) / SR, 3)}, open(out + ".json", "w")); return out, round(len(song) / SR, 2), [l["words"] for l in lines]
if __name__ == "__main__":
    with cf.ProcessPoolExecutor(2) as p:
        for r in p.map(cut, sys.argv[1:]): print(*r, flush=True)
