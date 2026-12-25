"""Planted slips in a real human voice: word B of a speaker is cut out of one line and put in the place of word A in another.

    ./run.sh splice.py kn ta        listen and write splices/<lang>-IN.jsonl

THESE ARE SPLICED CLIPS, NOT LEARNERS. The voice is real, the sentence with the slip was never said.
The two lines are read by the same person. Word times come from speech-to-text. Each cut is moved to the quietest
10 ms close by, then to a zero crossing, the joined word gets the loudness of the word it replaces, and both seams
get an 8 ms crossfade.

Every splice has a listen check: the joined word is cut out again, alone, and written down by speech-to-text (verbatim).
  "said"    it wrote the planted word        "meant"  it wrote the word that was replaced
  "other"   another word                     "broken" nothing, or a word far from both: the cut failed
"""
import argparse, concurrent.futures as cf, json, os, sys, time
import numpy as np
import client, corpora, measure, plan_splices, stats, strict

HERE = os.path.dirname(os.path.abspath(__file__))
RATE = client.RATE
FADE = int(0.008 * RATE)


def quiet(x, t, reach=0.04):
    """The quietest 10 ms close to t, then the closest zero crossing. In samples."""
    n = int(0.01 * RATE)
    lo, hi = max(0, int((t - reach) * RATE)), min(len(x) - n, int((t + reach) * RATE))
    if hi <= lo:
        return max(0, min(len(x), int(t * RATE)))
    at = min(range(lo, hi, 16), key=lambda i: float(np.square(x[i: i + n]).sum())) + n // 2
    near = range(max(1, at - 80), min(len(x), at + 80))
    return min((i for i in near if x[i - 1] <= 0 < x[i] or x[i - 1] >= 0 > x[i]), key=lambda i: abs(i - at), default=at)


def join(parts):
    out = parts[0]
    for p in parts[1:]:
        n = min(FADE, len(out), len(p))
        if n:
            up = np.linspace(0, 1, n, dtype=np.float32)
            out = np.concatenate([out[:-n], out[-n:] * (1 - up) + p[:n] * up, p[n:]])
        else:
            out = np.concatenate([out, p])
    return out


def loud(x):
    return float(np.sqrt(np.mean(np.square(x)))) if len(x) else 0.0


def words_of(c, code):
    """The clip and the time of each word, from the whole-line listen."""
    x = client.read_wav(corpora.path_of(c))
    first = strict.result(0, client.listen(x, code, "transcribe", (), True, "splice"))
    return x, strict.report(c["text"], code, [first])["words"]


def check_of(alone, meant, said, code):
    w = stats.wrote(alone, meant, said, code)
    if w != "other":
        return w
    near = [v["distance"] for v in (strict.hear(said, alone, code), strict.hear(meant, alone, code)) if v] if alone.strip() else []
    return "other" if near and min(near) <= 0.34 else "broken"


def one(m, turned, lang):
    code = corpora.CODES[lang]
    host, at, donor, d_at, meant, said = ((m["one"], m["one_at"], m["two"], m["two_at"], m["a"], m["b"]) if not turned
                                          else (m["two"], m["two_at"], m["one"], m["one_at"], m["b"], m["a"]))
    row = dict(id=f"{host['id']}+{donor['id']}+{at}", speaker=host["speaker"], host=host["id"], donor=donor["id"], word=at, donorWord=d_at,
               meant=meant, said=said, kind=m["kind"], list=m["list"], line=host["text"])
    (x, wx), (y, wy) = words_of(host, code), words_of(donor, code)
    a, b = wx[at], wy[d_at]
    # The times are good only when the first listen found the right word there.
    if a["end"] <= a["start"] or b["end"] <= b["start"] or a["verdict"] != "ok" or b["verdict"] != "ok":
        return dict(row, dropped="a word was not found in its own line")
    a0, a1, b0, b1 = quiet(x, a["start"]), quiet(x, a["end"]), quiet(y, b["start"]), quiet(y, b["end"])
    if a1 - a0 < 0.08 * RATE or b1 - b0 < 0.08 * RATE:
        return dict(row, dropped="a word is too short to cut")
    piece = y[b0:b1] * min(4.0, loud(x[a0:a1]) / max(1e-4, loud(y[b0:b1])))
    z = join([x[:a0], piece, x[a1:]])
    begin, end = a0 / RATE, (a0 + b1 - b0) / RATE
    os.makedirs(os.path.join(client.CACHE, "splices", lang), exist_ok=True)
    client.write(os.path.join(client.CACHE, "splices", lang, row["id"] + ".wav"), client.wav_bytes(z))
    alone = client.listen(measure.cut(z, begin - 0.03, end + 0.03), code, "verbatim", (), False, "check")["text"]
    check = check_of(alone, meant, said, code)
    heard = measure.the_ear(z, host["text"], code, purpose="splice", only={at})
    return dict(row, seconds=round(len(z) / RATE, 2), start=round(begin, 3), end=round(end, 3), alone=alone, check=check, heard=heard)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("langs", nargs="*")
    ap.add_argument("--meetings", type=int, default=plan_splices.WANT)
    ap.add_argument("--cached", action="store_true")
    o = ap.parse_args()
    client.cached_only = o.cached
    for lang in o.langs:
        t = time.time()
        found = plan_splices.load(lang)[: o.meetings]
        corpora.fetch([m[k] for m in found for k in ("one", "two")])
        rows, lost = [], []
        with cf.ThreadPoolExecutor(12) as ex:
            for job in [ex.submit(one, m, turned, lang) for m in found for turned in (False, True)]:
                try:
                    rows.append(job.result())
                except (RuntimeError, client.OutOfMoney, client.NotCached) as e:
                    lost.append(str(e)[:150])
        out = os.path.join(stats.CLEAN, "partial-splices" if o.cached else "splices", f"{corpora.CODES[lang]}.jsonl")
        client.write(out, "".join(json.dumps(r, ensure_ascii=False) + "\n" for r in rows).encode())
        n = lambda k: sum(r.get("check") == k for r in rows)
        print(lang, len(rows), "splices,", len(lost), "lost,", sum("dropped" in r for r in rows), "dropped before,",
              {k: n(k) for k in ("said", "meant", "other", "broken")}, f"{time.time() - t:.0f} s, {client.spent():.2f} rupees in all", *lost[:2], flush=True)


if __name__ == "__main__":
    main()
