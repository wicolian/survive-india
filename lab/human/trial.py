"""Would a trial build of the ear judge the kept listens of the tests in another way? Counts only. No call, no key, no cost.

    python3 trial.py path/to/ear_jsonl            all languages, against the ear of EAR_VERSION
    python3 trial.py path/to/ear_jsonl te ml

Both builds go through their own loop from the whole line on, with the kept listens as the answers. A word whose verdict needs a listen that
nobody has kept is counted apart: its verdict is not known. Prints no word and no line of a test, and writes nothing.
"""
import collections, json, os, subprocess, sys
import corpora, sample, stats, strict, tune

HERE = os.path.dirname(os.path.abspath(__file__))


def listens(id):
    """The words that a listen speaks about."""
    return [] if id == 0 else [id - 1, id] if id < 100 else [id % 100 - 1]


def verdicts():
    """Runs in its own process, one for each build."""
    out = {}
    for lang in sys.argv[2:]:
        code, texts, words, slips = corpora.code_of(lang), {c["id"]: c["text"] for c in sample.load(lang)}, {}, {}
        for r in stats.answers(lang):
            heard, missing = tune.replay(texts[r["id"]], code, r["heard"])
            unheard = {i for m in missing for i in listens(m)}
            for i, w in enumerate(strict.report(texts[r["id"]], code, heard)["words"]):
                words[f"{r['id']} {i}"] = [tune.what_of(w), i in unheard]
            words[f"{r['id']} listens"] = len(missing)
        path = os.path.join(stats.CLEAN, "splices", code + ".jsonl")
        if lang in corpora.CODES and os.path.exists(path):
            with open(path) as f:
                for r in map(json.loads, f):
                    if "dropped" not in r and r["check"] != "broken":
                        heard, missing = tune.replay(r["line"], code, r["heard"], r["word"])
                        slips[r["id"]] = [tune.what_of(strict.report(r["line"], code, heard)["words"][r["word"]]), bool(missing), len(missing)]
        out[lang] = dict(words=words, slips=slips)
    print(json.dumps(out))


def main():
    build, langs = os.path.abspath(sys.argv[1]), sys.argv[2:] or [l for l in [*corpora.SETS, *corpora.CODES] if stats.answers(l)]
    run = lambda b: subprocess.Popen([sys.executable, __file__, "--verdicts", *langs], env=dict(os.environ, EAR_BIN=b), stdout=subprocess.PIPE, text=True)
    jobs = [run(os.path.join(HERE, "cache", "bin", "ear-" + strict.VERSION)), run(build)]
    old, new = (json.loads(j.communicate()[0]) for j in jobs)
    for l in langs:
        a, b = old[l], new[l]
        want = sum(v for k, v in b["words"].items() if k.endswith("listens"))
        keys = [k for k in a["words"] if not k.endswith("listens")]
        known = [k for k in keys if not b["words"][k][1]]
        moved = collections.Counter(f"{a['words'][k][0]} to {b['words'][k][0]}" for k in known if a["words"][k][0] != b["words"][k][0])
        n = lambda t, ks: dict(collections.Counter(t["words"][k][0] for k in ks))
        print(f"{l}: {len(keys)} right words. Old: {n(a, keys)}. Changed: {dict(moved) or 0}. Not known without a new listen: {len(keys) - len(known)} (old verdicts of these: {n(a, [k for k in keys if k not in set(known)])}). New listens wanted: {want}")
        if a["slips"]:
            m = collections.Counter(f"{v[0]} to {b['slips'][k][0]}" for k, v in a["slips"].items() if not b["slips"][k][1] and v[0] != b["slips"][k][0])
            print(f"    {len(a['slips'])} slips. Old: {dict(collections.Counter(v[0] for v in a['slips'].values()))}. Changed: {dict(m) or 0}. Not known: {sum(v[1] for v in b['slips'].values())}. New listens wanted: {sum(v[2] for v in b['slips'].values())}")


if __name__ == "__main__":
    verdicts() if sys.argv[1] == "--verdicts" else main()
