"""Do two builds of the ear give the same answers? For a change that must not touch the languages that are measured.

    EAR_LOG=/tmp/asked.jsonl BENCH_OFFLINE=1 EAR_BIN=old python3 measure.py kn-IN --pairs 15     keeps each request
    python3 same.py /tmp/asked.jsonl old new

The result for the eight languages that came later is in SAME.md.

It sends every request to both builds and compares the whole answers, letter for letter. It adds requests for each word
and each line of the game's content: near words, sounds, the Roman spelling, the written syllables, the numbers and the
plan. It asks each kept `next` as `next_small` too. And it puts the letters that only Sindhi has into Hindi, Marathi and
English requests: no kept answer holds them, and they must change nothing there. It costs nothing.
"""
import collections, glob, json, os, subprocess, sys
import ear


SINDHI_ONLY = "ॻॼॾॿ"


def words_of_content():
    """The words and the lines of the word pairs, by language."""
    for path in sorted(glob.glob(os.path.join(ear.REPO, "content", "pairs", "*-IN.json"))):
        lang = os.path.basename(path)[:-5]
        for p in json.load(open(path))["pairs"]:
            yield lang, p["a"], p["b"], [x for x in (p.get("aCarrier"), p.get("bCarrier")) if x]


def requests():
    for lang, a, b, lines in words_of_content():
        yield dict(op="compare", meant=a, heard=b, lang=lang)
        for w in (a, b):
            yield dict(op="rivals", meant=w, lang=lang)
        for text in (a, b, *lines):
            for op in ("roman", "aksharas", "rupees"):
                yield dict(op=op, meant=text, lang=lang)
        for line in lines:
            yield dict(op="plan", meant=line, lang=lang)


def with_sindhi_letters():
    """The same words with a letter in front, inside and behind. English has the Hindi words."""
    for lang, a, b, lines in words_of_content():
        for own in {"hi-IN": ("hi-IN", "en-IN"), "mr-IN": ("mr-IN",)}.get(lang, ()):
            for k, x in enumerate(SINDHI_ONLY):
                for w in (x + a, a[:1] + x + a[1:], a + x, a + " " + x):
                    for op in ("roman", "aksharas", "rupees", "rivals"):
                        yield dict(op=op, meant=w, lang=own)
                    for op in ("compare", "hear_word"):
                        yield dict(op=op, meant=a, heard=w, lang=own)
                        yield dict(op=op, meant=w, heard=b, lang=own)
                for line in lines[:1]:
                    yield dict(op="plan", meant=line.replace(" ", x + " ", 1), lang=own)


def answers(binary, text):
    return subprocess.run([binary], input=text, capture_output=True, text=True, check=True).stdout.splitlines()


log, old, new = sys.argv[1:4]
asked = list(dict.fromkeys(open(log).read().splitlines()))
asked += [json.dumps({**json.loads(q), "op": "next_small"}, ensure_ascii=False) for q in asked if '"op": "next"' in q]
asked += [json.dumps(r, ensure_ascii=False) for r in requests()]
marked = [json.dumps(r, ensure_ascii=False) for r in with_sindhi_letters()]
asked = list(dict.fromkeys(asked + marked))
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
print(f"{len(asked)} requests, {len(set(marked))} of them with a Sindhi letter, {sum(verdicts.values())} word verdicts, {errors} errors in the old build, {other} answers differ")
sys.exit(other > 0)
