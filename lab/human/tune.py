"""Tuning sets: right lines and planted slips of people who are NOT in the test. The builder of the ear may read everything in tune/.

    python3 tune.py pick hi te           choose, write tune/<lang>/lines.json, slips.json and tune/README.md. No sound, no cost
    ./run.sh tune.py listen hi --first 50 --meetings 12     fetch the sound, listen, write tune/<lang>/answers.jsonl and slip-answers.jsonl (costs money)
    EAR_BIN=path/to/ear ./run.sh tune.py more hi            only the listens that this build wants and nobody has kept (costs money)
    EAR_BIN=path/to/ear python3 tune.py score hi            count with any build of the ear, and show every wrong word. No cost

How the two sets are kept apart, by rule:
  - a person of the test set is never in the tuning set: `test_people` below. Kannada is the exception: the ear was tuned on
    the people of OpenSLR 79 before, so they are the tuning people, and the clean Kannada test uses another set (OpenSLR 126);
  - a sentence of the test is never in the tuning set, no matter who reads it;
  - measure.py leaves out every person of the tuning set when a test gets more lines.
Where the test uses one collection of recordings and the tuning set another, the ids cannot be compared. Then we say so.
"""
import argparse, collections, concurrent.futures as cf, hashlib, json, os
import client, corpora, measure, plan_splices, sample, splice, stats, strict

HERE = os.path.dirname(os.path.abspath(__file__))
TUNE = os.path.join(HERE, "tune")
WANT, MEETINGS, FIRST = 100, 12, 40
WHOLE_LIST = ("hi", "bn")  # enough people are left when all 150 chosen test clips are kept away. Else: the people of the first 40, which are the ones measured
ORDER = "hi ta ml te od pa mr gu bn kn".split()
h = lambda *x: hashlib.sha256("|".join(x).encode()).hexdigest()


def path(lang, name):
    return os.path.join(TUNE, lang, name)


def read(lang, name):
    if name == "slip-answers.jsonl" and not os.path.exists(path(lang, name)):
        return []
    with open(path(lang, name)) as f:
        return [json.loads(x) for x in f] if name.endswith("l") else json.load(f)


def test_people(lang):
    plan = plan_splices.load(lang)
    lines = sample.load(lang)
    texts = {c["text"] for c in lines} | {m[k]["text"] for m in plan for k in ("one", "two")}
    if lang == "kn":
        return set(), {m[k]["text"] for m in plan for k in ("one", "two")}
    seen = lines if lang in WHOLE_LIST else lines[:FIRST]
    return ({c["speaker"] for c in seen} | {m["speaker"] for m in plan}) - {""}, texts


def pool(lang):
    """Every usable recording of a person who is not in the test."""
    people, texts = test_people(lang)
    # Only the sets with too few people take clips with one vote, and FLEURS has long lines.
    one = lambda r: 1 if lang in ("te", "pa", "od") else 2
    more = lambda r: dict(most=12, longest=10) if r["source"] == "fleurs" else {}
    rows = [r for r in [*corpora.lines(lang), *corpora.tune_lines(lang)] if sample.fits(r, lang, votes=one(r), **more(r))]
    rows = [r for r in rows if r["speaker"] not in people and r["text"] not in texts]
    rows = [r for r in rows if not sample.rude(r["text"])]
    # A test with FLEURS lines has people with no name in it. So no FLEURS line of that language comes here.
    return [r for r in rows if not (r["source"] == "fleurs" and lang in corpora.FLEURS)]


def pick(lang):
    rows, pw = pool(lang), sample.pair_words(lang)
    queues = collections.defaultdict(list)
    for r in sorted(rows, key=lambda r: sample.rank(r, pw, lang)):
        queues[r["speaker"] or f"line {r['sentence']}"].append(r)
    out, used = [], set()
    while len(out) < WANT and any(queues.values()):
        for who in sorted(queues, key=h):
            q = queues[who]
            while q and q[0]["text"] in used:
                q.pop(0)
            if q and len(out) < WANT:
                used.add(q[0]["text"])
                out.append(q.pop(0))
    slips = plan_splices.meetings(lang, MEETINGS, rows)[0]
    dump = lambda name, rs: client.write(path(lang, name), ("[\n" + ",\n".join(json.dumps(r, ensure_ascii=False) for r in rs) + "\n]\n").encode())
    dump("lines.json", out)
    dump("slips.json", slips)
    people, _ = test_people(lang)
    assert not people & {r["speaker"] for r in out + slips}, "a test person is in the tuning set"


def readme():
    with open(os.path.join(HERE, "sets.json")) as f:
        sets = json.load(f)
    rows = []
    for lang in ORDER:
        if not os.path.exists(path(lang, "lines.json")):
            continue
        lines, slips = read(lang, "lines.json"), read(lang, "slips.json")
        named = {r["speaker"] for r in lines + slips} - {""}
        src = collections.Counter(r["source"] for r in lines)
        rows.append(f"| {corpora.NAMES[lang]} | `tune/{lang}/` | {len(named) or 'not given'} | {len(lines)} | {sum(len(strict.words(r['text'], corpora.CODES[lang])) for r in lines)} | {2 * len(slips)} | "
                    + ", ".join(f"[{sets[s]['name']}]({sets[s]['link']}), {sets[s]['licence']} ({n})" for s, n in src.items()) + " |")
    client.write(os.path.join(TUNE, "README.md"), ("""# Tuning sets

Real people who read lines aloud. **Use these to choose the rules of the ear.** The people of the test are not here, and a result on these sets is not a clean test.
No sound is in this repository. The lists hold the id, the text and the address of each clip.

| Language | Folder | People | Right lines | Words | Planted slips, at most | Set, licence (lines) |
|---|---|---|---|---|---|---|
""" + "\n".join(rows) + """

- `lines.json`: right lines. Every word the ear calls a slip here is a false alarm, if the text of the set is right.
- `slips.json`: pairs of lines of one person, made into spliced slips by `splice.py`, two for each pair. They are not learners.
- Telugu, Punjabi and Odia: some clips have only one vote that the text is right. Look at a strange line before you trust it.
- Tamil, Telugu and Malayalam: the test uses other collections, so nobody can compare the ids. The same person in both is not likely, but we cannot prove it.
- Gujarati: FLEURS gives no names, and its lines are longer. We cannot count the people, and no slips can be spliced.
- Kannada: the ear was already tuned on these people. The clean Kannada test uses another set, OpenSLR 126.

How to use it: the top of `tune.py`. Do not open `~/.cache/survive-india/proof-clean`: it holds the answers of the test.
""").encode())
    print("\n".join(rows))


def listen(lang, first, meetings):
    lines, slips, code = read(lang, "lines.json")[:first], read(lang, "slips.json")[:meetings], corpora.CODES[lang]
    corpora.fetch(lines + [m[k] for m in slips for k in ("one", "two")])
    line = lambda c: dict(id=c["id"], heard=measure.the_ear(client.read_wav(corpora.path_of(c)), c["text"], code, purpose="tune"))
    with cf.ThreadPoolExecutor(6) as ex:
        for name, jobs in (("answers.jsonl", [ex.submit(line, c) for c in lines]), ("slip-answers.jsonl", [ex.submit(splice.one, m, t, lang) for m in slips for t in (False, True)])):
            rows = []
            for j in jobs:
                try:
                    rows.append(j.result())
                except (RuntimeError, client.OutOfMoney, client.NotCached) as e:
                    print("lost:", str(e)[:120])
            client.write(path(lang, name), "".join(json.dumps(r, ensure_ascii=False) + "\n" for r in rows).encode())
            print(lang, name, len(rows), f"{client.spent():.2f} rupees in all", flush=True)


def replay(line, code, kept, only=None, buy=None):
    """The loop of the ear from the whole line on, with the kept listens as the answers. Gives (heard, ids that nobody has kept).

    So each build hears what it asks for and nothing more, in its own order. `only`: the place of one word, or of some words. `buy`: gets a missing listen; without it the loop goes on without that answer.
    """
    kept, heard, missing = {h["id"]: h for h in kept}, [], set()
    of_words = None if only is None else {0, *(x for i in ([only] if isinstance(only, int) else only) for x in measure.listens_of(i))}
    for _ in range(5):
        want = [p for p in strict.ask(op="next", plan=strict.plan(line, code), heard=heard) if of_words is None or p["id"] in of_words]
        want = [p for p in want if p["id"] not in missing]
        if not want:
            return heard, missing
        for p in want:
            if p["id"] in kept:
                heard.append(kept[p["id"]])
            elif buy:
                heard.append(buy(p))
            else:
                missing.add(p["id"])
    raise RuntimeError("the ear asked for a sixth round")


def more(lang, most):
    """Only the listens that the ear in EAR_BIN asks for, from its first round on, and that are not kept yet. They are added to the kept ones. EAR_VERSION plays no part."""
    code, texts = corpora.CODES[lang], {c["id"]: c for c in read(lang, "lines.json")}
    rows, slips, n = read(lang, "answers.jsonl"), read(lang, "slip-answers.jsonl"), 0
    for r in rows + [r for r in slips if "dropped" not in r and r["check"] != "broken"]:
        planted = "line" in r
        path_ = os.path.join(client.CACHE, "splices", lang, r["id"] + ".wav") if planted else corpora.path_of(texts[r["id"]])
        new = []

        def buy(p):
            if n + len(new) >= most:
                raise SystemExit(f"{lang}: stopped before listen {most + 1}. Nothing is written; what was heard is on disk and is free the next time")
            x = client.read_wav(path_)
            new.append(strict.result(p["id"], client.listen(x if p["span"] is None else measure.cut(x, *p["span"]), code, p["mode"], p["keyterms"], p["times"], "tune")))
            return new[-1]
        replay(r["line"] if planted else texts[r["id"]]["text"], code, r["heard"], r["word"] if planted else None, buy)
        if new:
            print(r["id"], *([r["meant"], "said", r["said"]] if planted else []), "+", [(h["id"], h["text"]) for h in new], flush=True)
            n, r["heard"] = n + len(new), r["heard"] + new
    for name, rs in (("answers.jsonl", rows), ("slip-answers.jsonl", slips)):
        client.write(path(lang, name), "".join(json.dumps(r, ensure_ascii=False) + "\n" for r in rs).encode())
    print(lang, n, f"new listens kept, {client.spent():.2f} rupees in all")


def what_of(w):
    return "blamed" if stats.blames(w) else "asked" if stats.asks(w) else w["verdict"]


def score(lang):
    more = 0
    code, texts, n = corpora.CODES[lang], {c["id"]: c["text"] for c in read(lang, "lines.json")}, collections.Counter()
    for r in read(lang, "answers.jsonl"):
        heard, missing = replay(texts[r["id"]], code, r["heard"])
        more += len(missing)
        for i, w in enumerate(strict.report(texts[r["id"]], code, heard)["words"]):
            what = what_of(w)
            n[what] += 1
            if what in ("blamed", "asked"):
                print(what, w["meant"], "->", w["heard"], w["slip"]["kind"], "| line:", texts[r["id"]], "| closer:", [x["text"] for x in heard if x["id"] in measure.listens_of(i)])
    s = collections.Counter()
    for r in read(lang, "slip-answers.jsonl"):
        if "dropped" not in r and r["check"] != "broken":
            heard, missing = replay(r["line"], code, r["heard"], r["word"])
            more += len(missing)
            what = what_of(strict.report(r["line"], code, heard)["words"][r["word"]]).replace("blamed", "caught")
            s[what] += 1
            if what not in ("caught", "asked"):
                print("slip", what, "meant", r["meant"], "said", r["said"], r["kind"], "| closer:", [x["text"] for x in heard if x["id"] in [0, *measure.listens_of(r["word"])]])
    print(lang, "right words", sum(n.values()), dict(n), "| planted slips", sum(s.values()), dict(s), "| listens this ear still wants:", more)


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("what", choices=("pick", "listen", "more", "score"))
    ap.add_argument("langs", nargs="*")
    ap.add_argument("--first", type=int, default=WANT)
    ap.add_argument("--most", type=int, default=20, help="more: stop when a build wants more new listens than this")
    ap.add_argument("--meetings", type=int, default=MEETINGS)
    o = ap.parse_args()
    for l in o.langs or ORDER:
        pick(l) if o.what == "pick" else listen(l, o.first, o.meetings) if o.what == "listen" else more(l, o.most) if o.what == "more" else score(l)
    if o.what == "pick":
        readme()
