"""The same clips through three listeners. Writes answers/<set>-<lang>.jsonl, so that report.py needs no key and no sound.

    ./run.sh listen.py right kn-clean te    Scribe on the real recordings that ../human tests (whole line)
    ./run.sh listen.py splices kn ta   Scribe on the spliced slips of ../human
    ./run.sh listen.py learners kn ta  Scribe, Saaras and the strict ear on the ElevenLabs voices
    ./run.sh listen.py day1            the same on the Kannada set of the first day (../strict-ear, Bulbul voices)

Saaras and the ear on the real recordings are already done by ../human. Answers on real people stay outside the repository
with the clean sets of ../human (stats.CLEAN), so that nobody tunes on them. The repository gets the totals.
--scribe-only leaves the Sarvam listens out.
"""
import argparse, concurrent.futures as cf, json, os, time
import eleven
import client, corpora, learners, measure, sample, stats, strict

HERE = os.path.dirname(os.path.abspath(__file__))


def human_right(lang):
    clips = sample.load(lang)
    done = {r["id"] for r in stats.answers(lang)} or {c["id"] for c in clips[:150 if lang in corpora.SETS else 40]}
    return [dict(id=c["id"], path=corpora.path_of(c)) for c in clips if c["id"] in done], corpora.code_of(lang)


def human_splices(lang):
    code = corpora.CODES[lang]
    with open(os.path.join(stats.CLEAN, "splices", code + ".jsonl")) as f:
        rows = [json.loads(x) for x in f]
    return [dict(id=r["id"], path=os.path.join(client.CACHE, "splices", lang, r["id"] + ".wav")) for r in rows if "dropped" not in r], code


def file_of(name, lang):
    """Where the answers of a set are."""
    if name in ("right", "splices"):
        return os.path.join(stats.CLEAN, "compare", f"{name}-{corpora.file_of(lang)}.jsonl")
    return os.path.join(HERE, "answers", f"{name}-{corpora.CODES[lang]}.jsonl")


def computer(lang):
    code = corpora.CODES[lang]
    return [dict(id=c["id"], path=eleven.speak(c["spoken"], code, c["voice"]), line=c["line"], word=c["word"], slip=c["slip"], terms=sorted({p["said"] for p in learners.load()[lang] if p["line"] == c["line"]}))
            for c in learners.load()[lang]], code


def day1(_):
    with open(os.path.join(os.path.dirname(HERE), "strict-ear", "set.json")) as f:
        lines = json.load(f)
    code = "kn-IN"
    return [dict(id=f"{s['id']}_{v}_{k}", path=os.path.join(HERE, "cache", "day1", f"{s['id']}_{v}_{k}.wav"), line=s["ok"], word=s["word"], slip=k == "bad",
                 terms=[strict.words(s[x], code)[s["word"]] for x in ("ok", "bad")]) for s in lines for v in "ABC" for k in ("ok", "bad")], code


SETS = dict(right=human_right, splices=human_splices, learners=computer, day1=day1)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("set", choices=SETS)
    ap.add_argument("langs", nargs="*")
    ap.add_argument("--scribe-only", action="store_true")
    o = ap.parse_args()
    for lang in o.langs or (["kn"] if o.set == "day1" else list(corpora.CODES)):
        t = time.time()
        rows, code = SETS[o.set](lang)

        def one(r):
            x = client.read_wav(r["path"])
            out = dict(id=r["id"], seconds=round(len(x) / client.RATE, 2), scribe=eleven.listen(x, code))
            if "line" in r:
                out.update(scribeWithTerms=eleven.listen(x, code, r["terms"]))
                if not o.scribe_only:
                    out.update(heard=measure.the_ear(x, r["line"], code, purpose="compare", only={r["word"]} if r["slip"] else None))
            return out
        good, lost = [], []
        with cf.ThreadPoolExecutor(6) as ex:
            for job in [ex.submit(one, r) for r in rows]:
                try:
                    good.append(job.result())
                except (RuntimeError, client.OutOfMoney, client.NotCached, FileNotFoundError) as e:
                    lost.append(str(e)[:150])
        client.write(file_of(o.set, lang), "".join(json.dumps(r, ensure_ascii=False) + "\n" for r in good).encode())
        print(o.set, lang, len(good), "clips,", len(lost), "lost,", f"{time.time() - t:.0f} s", eleven.used(), *lost[:2], flush=True)


if __name__ == "__main__":
    main()
