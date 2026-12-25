"""False alarms on real, correct speech: runs the ear as it ships on every chosen clip.

    python3 measure.py kn            fetch the clips, listen, write answers/kn-IN.jsonl
    python3 measure.py kn --first 30 a part, for a quick look
    python3 measure.py kn --bare     cut the words with no silence around them, the way crates/edge does (answers-bare/)

An answers file holds what speech-to-text wrote for every listen, so report.py needs no key and no audio.
"""
import argparse, concurrent.futures as cf, json, os, sys, time
import numpy as np
import client, corpora, sample, strict

HERE = os.path.dirname(os.path.abspath(__file__))
SILENCE = 0.25  # seconds at both ends of a cut, as in crates/ear/examples/ear.rs
CALLS = cf.ThreadPoolExecutor(48)


def cut(x, start, end, silence=SILENCE):
    pad = np.zeros(int(silence * client.RATE), np.float32)
    return np.concatenate([pad, x[max(0, int(start * client.RATE)): int(end * client.RATE)], pad])


def listens_of(i):
    """The ids of the listens that hold word i, as crates/ear/src/listen.rs numbers them: the word with the next one,
    the one before with this word, and the word alone in two ways. Since ba11efc also the word alone, cut tight."""
    return [1 + i, 101 + i, 201 + i, 301 + i] + ([i] if i else [])


def the_ear(x, line, code, silence=SILENCE, purpose="", only=None):
    """The loop that the product runs: plan, listen, listen closer. Gives every answer.

    `only`: run the word listens of these words only. The report on a word uses the listens to that word
    and the whole line, so the verdict on these words is the same as in a full run.
    """
    plan = strict.plan(line, code)
    heard = []
    for _ in range(4):
        probes = strict.ask(op="next", plan=plan, heard=heard)
        if only is not None:
            probes = [p for p in probes if p["id"] == 0 or any(p["id"] in listens_of(i) for i in only)]
        if not probes:
            return heard

        def one(p):
            y = x if p["span"] is None else cut(x, *p["span"], silence)
            return strict.result(p["id"], client.listen(y, code, p["mode"], p["keyterms"], p["times"], purpose))
        heard += list(CALLS.map(one, probes))
    raise RuntimeError("the ear asked for a fourth round")


def main():
    import stats  # stats needs listens_of from here
    ap = argparse.ArgumentParser()
    ap.add_argument("langs", nargs="*")
    ap.add_argument("--first", type=int, default=9999)
    ap.add_argument("--bare", action="store_true")
    ap.add_argument("--cached", action="store_true", help="no calls: only the clips whose listens are all on disk")
    o = ap.parse_args()
    client.cached_only = o.cached
    for lang in o.langs or corpora.CODES:
        code, t = corpora.code_of(lang), time.time()
        clips = sample.load(lang)[: o.first]
        print(lang, corpora.fetch(clips), "clips fetched", flush=True)

        def run(c):
            x = client.read_wav(corpora.path_of(c))
            heard = the_ear(x, c["text"], code, 0.0 if o.bare else SILENCE, "bare" if o.bare else "clean" if lang in corpora.SETS else "right")
            return dict(id=c["id"], seconds=round(len(x) / client.RATE, 2), heard=heard)
        rows, lost = [], []
        with cf.ThreadPoolExecutor(int(os.environ.get("HUMAN_CLIPS", "12"))) as ex:
            for c, job in [(c, ex.submit(run, c)) for c in clips]:
                try:
                    rows.append(job.result())
                except (RuntimeError, client.OutOfMoney, client.NotCached) as e:
                    lost.append(f"{c['id']}: {str(e)[:150]}")
        out = stats.place(lang, "partial" if o.cached else "answers-bare" if o.bare else "answers")
        client.write(out, "".join(json.dumps(r, ensure_ascii=False) + "\n" for r in rows).encode())
        print(lang, len(rows), "clips,", len(lost), "lost,", f"{time.time() - t:.0f} s,", f"{client.spent():.2f} rupees in all", *lost[:3], flush=True)


if __name__ == "__main__":
    main()
