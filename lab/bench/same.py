"""Do two builds of the ear give the same answers? For a change that must not touch the languages that are measured.

    EAR_LOG=/tmp/asked.jsonl BENCH_OFFLINE=1 EAR_BIN=old python3 measure.py kn-IN --pairs 15     keeps each request
    python3 same.py /tmp/asked.jsonl old new

The result for the eight languages that came later is in SAME.md.

It sends every request to both builds and compares the whole answers, letter for letter. It adds one request for each
word and each line of the game's content: the near words, the Roman spelling and the plan. It costs nothing.
"""
import collections, glob, json, os, subprocess, sys
import ear


def words_of_content():
    for path in sorted(glob.glob(os.path.join(ear.REPO, "content", "pairs", "*-IN.json"))):
        lang = os.path.basename(path)[:-5]
        for p in json.load(open(path))["pairs"]:
            yield dict(op="compare", meant=p["a"], heard=p["b"], lang=lang)
            for w in (p["a"], p["b"]):
                yield dict(op="rivals", meant=w, lang=lang)
            for line in (p.get("aCarrier"), p.get("bCarrier")):
                if line:
                    yield dict(op="plan", meant=line, lang=lang)


def answers(binary, text):
    return subprocess.run([binary], input=text, capture_output=True, text=True, check=True).stdout.splitlines()


log, old, new = sys.argv[1:4]
asked = list(dict.fromkeys(open(log).read().splitlines()))
asked += [json.dumps(r, ensure_ascii=False) for r in words_of_content()]
a, b = (answers(x, "\n".join(asked) + "\n") for x in (old, new))
assert len(a) == len(b) == len(asked), (len(a), len(b), len(asked))
count, verdicts, other, errors = collections.Counter(), collections.Counter(), 0, 0
for q, x, y in zip(asked, a, b):
    q, r = json.loads(q), json.loads(x)
    lang = q.get("lang") or (q.get("plan") or {}).get("lang")
    count[lang, q["op"]] += 1
    errors += isinstance(r, dict) and "error" in r
    if q["op"] == "report" and "words" in r:
        verdicts.update((lang, w["verdict"]) for w in r["words"])
    if x != y:
        other += 1
        if other <= 20:
            print("OTHER", json.dumps(q, ensure_ascii=False)[:300], "\n  old", x[:300], "\n  new", y[:300])
for lang in sorted({l for l, _ in count}, key=str):
    print(lang, {o: n for (l, o), n in sorted(count.items(), key=str) if l == lang}, {v: n for (l, v), n in sorted(verdicts.items()) if l == lang})
print(f"{len(asked)} requests, {sum(verdicts.values())} word verdicts, {errors} errors in the old build, {other} answers differ")
sys.exit(other > 0)
