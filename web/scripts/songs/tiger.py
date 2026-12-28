"""tiger.py SONG.mp3 WORDS.json   Chennai: the refrain of our own Tamil song, its first and its last round, after his own "vaanga vaanga!". Another take of the song needs its own numbers in the line that starts with SR."""
import json, os, subprocess, sys, numpy as np, soundfile as sf
from scipy.signal import resample_poly
from stem import KEY
import cut as C
SRC, WORDS = sys.argv[1:3]
SR = 48000; BPM, FIRST, HIT = 95.8, .27, 14; A = (.08, 5.06); B = (17.88, 22.36); PRE = .96      # seconds in the take; FIRST: its first beat
y, sr = sf.read(SRC); assert sr == SR
stem = "sung/chennai-auto-voice.mp3"
if not os.path.exists(stem): subprocess.run(["curl", "-s", "-f", "-m", "120", "-K", "-", "-o", stem, "https://api.elevenlabs.io/v1/audio-isolation", "-F", f"audio=@{SRC}"], input=f'header = "xi-api-key: {KEY}"\n', text=True, check=True)
s, q = sf.read(stem); s = s if s.ndim > 1 else np.stack([s, s], 1); s = resample_poly(s, SR, q, axis=0) if q != SR else s
pick = y[int(17.3 * SR):int(17.86 * SR)] * np.linspace(.2, 1, int(17.86 * SR) - int(17.3 * SR))[:, None]     # the drums that lead into the last round
cry, r = sf.read("voice/chennai-auto-0-a.wav"); e = np.convolve(np.abs(cry), np.ones(r // 50) / (r // 50), "same"); on = np.where(e > .03 * e.max())[0]; cry = resample_poly(cry[max(0, on[0] - r // 50):on[-1] + r // 16], SR, r); cry /= np.abs(cry).max()
lead = max(PRE, len(cry) / SR + .02); head = np.zeros((int(lead * SR), 2)); head[-len(pick):] = pick
body = C.join(y, [A, B]); song = np.concatenate([head, body]); voice = np.concatenate([np.zeros_like(head), C.join(s, [A, B])]); loud = np.sqrt((body[: 4 * SR] ** 2).mean()); song[: len(cry)] += (cry * loud / np.sqrt((cry ** 2).mean()))[: len(head), None][: len(cry)]
song = np.pad(song, ((0, int(.75 * SR)), (0, 0))); voice = np.pad(voice, ((0, int(.75 * SR)), (0, 0)))
sf.write("cut/chennai-raw.wav", song, SR); subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", "cut/chennai-raw.wav", "-af", "loudnorm=I=-15:TP=-1.5:LRA=9", "-ar", "44100", "cut/chennai-auto.wav"], check=True)
hop = SR // 25; f = lambda v: np.sqrt([(v[j:j + hop] ** 2).mean() for j in range(0, len(v) - hop + 1, hop)]); a = f(voice.mean(1)); a /= np.percentile(a[a > .1 * a.max()], 90); c = np.zeros(len(song)); c[: len(cry)] = cry; c = f(c); lv = np.maximum(a, c / np.percentile(c[c > 0], 88)); lv[lv < .12] = 0
W = [w for w in json.load(open(WORDS))["words"] if w["type"] == "word"]; W = W[:6] + W[-6:]; lines = []
for k in range(4):
    g = W[3 * k:3 * k + 3]; at = lambda t: round(t - (A[0] if k < 2 else B[0] - (A[1] - A[0])) + lead, 3); lines.append({"words": [at(w["start"]) for w in g], "end": at(g[-1]["end"])})
json.dump({"lines": lines, "bpm": BPM, "first": round(lead + FIRST - A[0], 3), "hit": HIT, "level": "".join(str(int(min(9, round(v * 9)))) for v in lv), "long": round(len(song) / SR, 3)}, open("cut/chennai-auto.json", "w")); print(open("cut/chennai-auto.json").read(), len(cry) / SR)
