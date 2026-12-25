"""Tries many ways to listen to one word, on clips where the truth is known.

    python3 explore.py kn-IN --pairs 15 --voices 2

Each pair (a, b) gives, for each voice, two clips of one line: the word said right, and
the line with the near word in its place. Every listen below runs on both. The answers go
to cache/explore-<lang>.json; study.py reads them.
"""
import argparse, concurrent.futures as cf, json, os, re, subprocess
import numpy as np
import ear, sarvam
from voices import VOICES

RATE = sarvam.RATE
POOL = cf.ThreadPoolExecutor(24)
PAIRS = os.path.join(ear.REPO, "content", "pairs")


def cut(x, start, end, silence=0.25):
    piece = x[max(0, int(start * RATE)): int(end * RATE)]
    pad = np.zeros(int(silence * RATE), np.float32)
    return np.concatenate([pad, piece, pad])


def to_silence(x, t, reach=0.08):
    """Moves a cut to the quietest 10 ms within reach."""
    n = int(0.01 * RATE)
    lo, hi = max(0, int((t - reach) * RATE)), min(len(x) - n, int((t + reach) * RATE))
    if hi <= lo:
        return t
    at = min(range(lo, hi, n // 2), key=lambda i: float(np.square(x[i:i + n]).sum()))
    return (at + n / 2) / RATE


def slow(x, tempo):
    raw = subprocess.run(["sox", "-t", "f32", "-r", str(RATE), "-c", "1", "-", "-t", "f32", "-", "tempo", "-s", str(tempo)],
                         input=x.astype("<f4").tobytes(), capture_output=True, check=True).stdout
    return np.frombuffer(raw, "<f4")


def jobs_for(lang, limit, voices, both):
    with open(os.path.join(PAIRS, f"{lang}.json")) as f:
        pairs = json.load(f)["pairs"]
    out = []
    for p in pairs[:limit]:
        for meant, said, line in [(p["a"], p["b"], p.get("aCarrier")), (p["b"], p["a"], p.get("bCarrier"))][: 2 if both else 1]:
            toks = (line or "").split()
            at = [i for i, t in enumerate(toks) if t.strip(".,?!।") == meant]
            if not at:
                continue
            slip = list(toks)
            slip[at[0]] = said
            for v in VOICES[lang][:voices]:
                for truth, text in (("clean", line), ("slip", " ".join(slip))):
                    out.append(dict(lang=lang, meant=meant, said=said, kind=p["kind"], line=line, text=text, word=at[0], voice=v, truth=truth))
    return out


def run(job):
    lang, line, w = job["lang"], job["line"], job["word"]
    x = sarvam.speak(job["text"], lang, job["voice"])
    plan = ear.plan(line, lang)
    L = job["listens"] = {}
    L["line"] = sarvam.listen(x, lang, "transcribe", times=True)
    L["line_verbatim"] = sarvam.listen(x, lang, "verbatim", times=True)
    probes = {p["id"]: p for p in ear.ask(op="next", plan=plan, heard=[ear.heard(0, L["line"])])}
    if w + 1 not in probes:
        return job
    s, e = probes[w + 1]["span"]
    s, e = s + 0.06, e - 0.06
    rivals = [r["text"] for r in plan["words"][w]["rivals"]]
    meant = job["meant"]
    c60 = cut(x, s - 0.06, e + 0.06)
    near = cut(x, to_silence(x, s), to_silence(x, e))
    two = probes.get(w + 2) or probes.get(w)
    a, b = (s, two["span"][1]) if w + 2 in probes else (two["span"][0], e) if two else (s, e)
    waiting = {}
    ask = lambda name, y, mode="verbatim", keys=(), code=lang: waiting.__setitem__(name, POOL.submit(sarvam.listen, y, code, mode, keys))
    ask("cut0", cut(x, s, e))
    ask("cut60", c60)
    ask("cut120", cut(x, s - 0.12, e + 0.12))
    ask("cut60_bare", cut(x, s - 0.06, e + 0.06, 0.0))
    ask("cut_snap", near)
    ask("cut60_transcribe", c60, "transcribe")
    ask("cut60_translit", c60, "translit")
    ask("cut60_codemix", c60, "codemix")
    ask("key_meant", c60, keys=(meant,))
    ask("key_rivals", c60, keys=tuple(rivals[:20]))
    ask("key_all", c60, keys=tuple([meant] + rivals[:20]))
    ask("slow80", cut(slow(x[max(0, int((s - 0.06) * RATE)): int((e + 0.06) * RATE)], 0.8), 0, 99))
    ask("twice", np.concatenate([c60, c60]))
    ask("two_words", cut(x, a - 0.06, b + 0.06))
    ask("unknown", c60, code="unknown")
    ask("foreign", c60, code="hi-IN" if lang != "hi-IN" else "mr-IN")
    ask("line_key_rivals", x, keys=tuple(rivals[:20]))
    L.update((name, f.result()) for name, f in waiting.items())
    return job


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("lang")
    ap.add_argument("--pairs", type=int, default=15)
    ap.add_argument("--voices", type=int, default=2)
    ap.add_argument("--both", action="store_true", help="also plant a in the line of b")
    o = ap.parse_args()
    jobs = jobs_for(o.lang, o.pairs, o.voices, o.both)
    out = os.path.join(sarvam.HERE, "cache", f"explore-{o.lang}.json")
    done, failed = [], []
    with cf.ThreadPoolExecutor(8) as ex:
        for f in cf.as_completed([ex.submit(run, j) for j in jobs]):
            try:
                done.append(f.result())
            except Exception as e:
                failed.append(str(e)[:200])
            # Kept while it runs, so that a half-done set can be studied.
            if len(done) % 8 == 0 or len(done) + len(failed) == len(jobs):
                with open(out + ".tmp", "w") as g:
                    json.dump(done, g, ensure_ascii=False, indent=0)
                os.replace(out + ".tmp", out)
    print(len(done), "clips,", len(failed), "failed", failed[:3], sarvam.bill())
