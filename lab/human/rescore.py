"""Scores every kept test again with another ear, on the same recordings. Used one time after a merge: it is the new state of the product, not a look for choosing.

    ./build_ear.sh <commit>            builds the ear and writes EAR_VERSION
    python3 rescore.py                 dry: how many listens the ear wants that are not on disk. No key, no cost, writes nothing
    ./run.sh rescore.py --most 200     buys these listens, at most 200, and writes the answers. Then make the reports

The recordings, the lines and the planted slips stay as they are: nothing is chosen again. Each file is written only when all of its rows are done.
"""
import collections, json, os, sys
import alone, client, corpora, known, measure, sample, stats, strict, tune


def rows_of():
    """(set, row, line, language code, places of the words or None for all, sound) of every kept recording."""
    for lang in [*corpora.SETS, *corpora.CODES]:
        clips = {c["id"]: c for c in sample.load(lang)}
        for r in stats.answers(lang):
            c = clips[r["id"]]
            yield lang, r, c["text"], corpora.code_of(lang), None, corpora.path_of(c)
    for lang, code in corpora.CODES.items():
        path = os.path.join(stats.CLEAN, "splices", code + ".jsonl")
        if os.path.exists(path):
            with open(path) as f:
                for r in map(json.loads, f):
                    yield lang + " slips", r, r.get("line"), code, r.get("word"), os.path.join(client.CACHE, "splices", lang, r["id"] + ".wav")
    for lang in ("kn", "ta"):
        with open(known.path(lang, "clips")) as f:
            for c in json.load(f):
                yield lang + " hard words", dict(id=c["id"], heard=[]), c["text"], corpora.CODES[lang], c["words"], corpora.path_of(c)
        with open(alone.FILES) as f:
            for c in json.load(f)[lang]:
                yield lang + " one word", dict(id=c["id"], heard=[]), c["word"], corpora.CODES[lang], None, corpora.path_of(c)


def main():
    most = int(sys.argv[sys.argv.index("--most") + 1]) if "--most" in sys.argv else 0
    client.cached_only, new, sets = not most, collections.Counter(), collections.defaultdict(list)
    for name, r, line, code, places, path in rows_of():
        sets[name].append(r)
        if line is None or "dropped" in r:
            continue
        x = client.read_wav(path)

        def buy(p):
            args = (x if p["span"] is None else measure.cut(x, *p["span"]), code, p["mode"], p["keyterms"], p["times"], "rescore")
            before = client.cached_only
            client.cached_only = True
            try:
                return strict.result(p["id"], client.listen(*args))
            except client.NotCached:
                new[name] += 1
                if not most:
                    return dict(id=p["id"], text="", words=[])
                if sum(new.values()) > most:
                    raise SystemExit(f"stopped before listen {most + 1}, in {name}. What was heard is on disk")
                client.cached_only = False
                return strict.result(p["id"], client.listen(*args))
            finally:
                client.cached_only = before
        r["heard"], _ = tune.replay(line, code, r["heard"], places, buy)
    print("ear", strict.VERSION if "EAR_BIN" not in os.environ else os.path.basename(strict.BIN), "| new listens", dict(new) or 0, f"| {client.spent():.2f} rupees in all", flush=True)
    if not most:
        return
    for name, rows in sets.items():
        lang, slips = name.split()[0], name.endswith(" slips")
        if name == lang or slips:
            path = os.path.join(stats.CLEAN, "splices", corpora.CODES[lang] + ".jsonl") if slips else stats.place(lang)
            client.write(path, "".join(json.dumps(r, ensure_ascii=False) + "\n" for r in rows).encode())
    client.cached_only = True  # all of it is on disk now
    for lang in ("kn", "ta"):
        known.run(lang)
        alone.run(lang)


if __name__ == "__main__":
    main()
