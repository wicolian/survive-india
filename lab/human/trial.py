"""Would a trial build of the ear judge the kept listens of the tests in another way? Counts only. No call, no key, no cost.

    python3 trial.py path/to/ear_jsonl                      all sets, against the ear of EAR_VERSION
    python3 trial.py path/to/ear_jsonl te ml                some sets
    python3 trial.py base/ear_jsonl,path/to/ear_jsonl       step by step: the ear of EAR_VERSION, then the base of the branch, then the branch

Each build goes through its own loop from the whole line on, with the kept listens as the answers. A word whose verdict needs a listen that
nobody has kept is "open": its verdict is not known. `kn-known` and `ta-known` are the hard-word sets of known.py: the same recordings as before, and
only the words that the set was made for. Prints no word and no line of a test, and writes nothing. With `--blamed` it names each right word that a
build blames and the build before it did not: only for the lead, never for the builder of the ear.
"""
import collections, concurrent.futures as cf, json, os, subprocess, sys
import corpora, known, sample, stats, strict, tune

HERE = os.path.dirname(os.path.abspath(__file__))
KNOWN = ["kn-known", "ta-known"]
RUPEES = 0.021  # for one listen: all rupees by all calls in cost.json
ROUNDS = 3  # a bought listen can make the ear ask for more


def listens(id):
    """The words that a listen speaks about."""
    return [] if id == 0 else [id - 1, id] if id < 100 else [id % 100 - 1]


def people(lang):
    """(id, line, kept listens, places of the words or None for all) of each recording of a set."""
    if lang not in KNOWN:
        texts = {c["id"]: c["text"] for c in sample.load(lang)}
        return [(r["id"], texts[r["id"]], r["heard"], None) for r in stats.answers(lang)]
    lang = lang[:2]
    with open(known.path(lang, "clips")) as f:
        clips = {c["id"]: c for c in json.load(f)}
    with open(known.path(lang, "answers").replace(".json", f"-{strict.VERSION}.json")) as f:
        return [(r["id"], clips[r["id"]]["text"], r["heard"], clips[r["id"]]["words"]) for r in json.load(f)]


def verdicts():
    """Runs in its own process, one for each build and set."""
    lang, words, slips, wanted = sys.argv[2], {}, {}, 0
    code = known.corpora.CODES[lang[:2]] if lang in KNOWN else corpora.code_of(lang)
    for id, text, kept, places in people(lang):
        heard, missing = tune.replay(text, code, kept, places)
        wanted += len(missing)
        unheard = {i for m in missing for i in listens(m)}
        for i, w in enumerate(strict.report(text, code, heard)["words"]):
            if places is None or i in places:
                words[f"{id} {i}"] = ["open" if i in unheard else tune.what_of(w), f"{w['meant']} heard as {w['heard']}"]
    path, wanted_slips = os.path.join(stats.CLEAN, "splices", code + ".jsonl"), 0
    if lang in corpora.CODES and os.path.exists(path):
        with open(path) as f:
            for r in map(json.loads, f):
                if "dropped" not in r and r["check"] != "broken":
                    heard, missing = tune.replay(r["line"], code, r["heard"], r["word"])
                    wanted_slips += len(missing)
                    slips[r["id"]] = ["open" if missing else tune.what_of(strict.report(r["line"], code, heard)["words"][r["word"]]), ""]
    print(json.dumps(dict(words=words, slips=slips, wanted=wanted, wantedSlips=wanted_slips)))


def main():
    name_words, args = "--blamed" in sys.argv, [a for a in sys.argv[1:] if a != "--blamed"]
    builds = [os.path.join(HERE, "cache", "bin", "ear-" + strict.VERSION), *map(os.path.abspath, args[0].split(","))]
    langs = args[1:] or [l for l in [*corpora.SETS, *corpora.CODES] if stats.answers(l)] + KNOWN

    def run(job):
        got = subprocess.run([sys.executable, __file__, "--verdicts", job[0]], env=dict(os.environ, EAR_BIN=job[1]), stdout=subprocess.PIPE, text=True, check=True)
        return json.loads(got.stdout)
    jobs = [(l, b) for l in langs for b in builds]
    with cf.ThreadPoolExecutor(4) as ex:
        got = dict(zip(jobs, ex.map(run, jobs)))
    total = 0
    for l in langs:
        rows = [got[l, b] for b in builds]
        for what in ("words", "slips"):
            if not rows[0][what]:
                continue
            print(f"{l}, {len(rows[0][what])} {'right words' if what == 'words' else 'planted slips'}")
            for n, r in enumerate(rows):
                count, moved = collections.Counter(v[0] for v in r[what].values()), []
                if n:
                    before = rows[n - 1][what]
                    moved = sorted(collections.Counter(f"{before[k][0]} to {v[0]}" for k, v in r[what].items() if v[0] != before[k][0]).items())
                print(f"    {os.path.basename(builds[n])}: " + ", ".join(f"{k} {count[k]}" for k in ("blamed", "asked", "unsure", "missing", "ok", "open")) + f" | listens wanted {r['wanted' if what == 'words' else 'wantedSlips']}" + (f" | moved: {dict(moved) or 0}" if n else ""), flush=True)
                if n and name_words and what == "words":
                    print(*(f"        now blamed: {v[1]}" for k, v in r[what].items() if v[0] == "blamed" != before[k][0]), sep="\n")
        total += rows[-1]["wanted"] + rows[-1]["wantedSlips"]
    print(f"Listens that the last build wants and nobody has kept: {total}. With {ROUNDS} times as many in the end: {total * ROUNDS * RUPEES:.2f} rupees")


if __name__ == "__main__":
    verdicts() if sys.argv[1] == "--verdicts" else main()
