"""Buys the listens that a trial build wants for the test of one language and that nobody has kept, and gives the final count.

    EAR_BIN=path/to/ear_jsonl ./run.sh open_words.py bn --most 20

Only with the lead's yes: each new listen costs money. Nothing is written to the kept answers, so the published numbers do not move; the listens
stay in the cache on disk and are free the next time. Names only the words that were right or not sure and are blamed or asked now.
"""
import collections, json, sys
import client, corpora, measure, sample, stats, strict, trial, tune


def main():
    lang, most = sys.argv[1], int(sys.argv[sys.argv.index("--most") + 1])
    code, clips, bought, now, was_open = corpora.CODES[lang], {c["id"]: c for c in sample.load(lang)}, [], collections.Counter(), collections.Counter()
    for r in stats.answers(lang):
        c = clips[r["id"]]
        _, missing = tune.replay(c["text"], code, r["heard"])
        unheard, x = {i for m in missing for i in trial.listens(m)}, client.read_wav(corpora.path_of(c))

        def buy(p):
            if len(bought) >= most:
                raise SystemExit(f"stopped before listen {most + 1}")
            bought.append(p["id"])
            return strict.result(p["id"], client.listen(x if p["span"] is None else measure.cut(x, *p["span"]), code, p["mode"], p["keyterms"], p["times"], "right"))
        heard, _ = tune.replay(c["text"], code, r["heard"], None, buy)
        for i, w in enumerate(strict.report(c["text"], code, heard)["words"]):
            now[tune.what_of(w)] += 1
            if i in unheard:
                was_open[tune.what_of(w)] += 1
                if stats.blames(w) or stats.asks(w):
                    print("open word now", tune.what_of(w), json.dumps({k: w[k] for k in ("meant", "heard", "slip", "proof")}, ensure_ascii=False), [(h["id"], h["text"]) for h in heard if h["id"] in measure.listens_of(i)])
    print(lang, "all words", dict(now), "| the open words became", dict(was_open), "| listens bought", len(bought), f"| {client.spent():.2f} rupees in all", flush=True)


if __name__ == "__main__":
    main()
