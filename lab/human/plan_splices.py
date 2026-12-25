"""Chooses planted slips: two recordings of one speaker, one with word A and one with its near word B.

Each such meeting gives two splices: B in the place of A, and A in the place of B. No audio, no cost.
Rules: both lines fit sample.py; the word stands once in its line; at most 3 meetings for a pair and 4 for a speaker,
rare pairs first, so that one common pair does not fill the test. The ear has no say here: a pair that the ear treats as
one word stays in the test and counts as a miss. The plan is kept in splice-plan/, so every version of the ear gets the same test.

    python3 plan_splices.py kn ta    write splice-plan/<lang>-IN.json
"""
import collections, hashlib, json, os, sys
import corpora, pairs, sample, strict

HERE = os.path.dirname(os.path.abspath(__file__))
WANT = 15  # meetings, so 30 splices


def meetings(lang, want=WANT, rows=None):
    """`rows`: use these recordings only, already checked (tune.py)."""
    code = corpora.CODES[lang]
    where = collections.defaultdict(lambda: collections.defaultdict(list))
    for r in corpora.lines(lang) if rows is None else rows:
        if r["speaker"] and (rows is not None or sample.fits(r, lang)):
            ws = strict.words(r["text"], code)
            for i, w in enumerate(ws):
                if ws.count(w) == 1:
                    where[r["speaker"]][w].append((r, i))
    h = lambda *x: hashlib.sha256("|".join(x).encode()).hexdigest()
    options = collections.defaultdict(list)
    for p in pairs.load(lang):
        if p["variant"]:
            continue
        for s, ws in where.items():
            if p["a"] in ws and p["b"] in ws:
                a = min(ws[p["a"]], key=lambda x: h(x[0]["id"]))
                b = min((x for x in ws[p["b"]] if x[0]["id"] != a[0]["id"]), key=lambda x: h(x[0]["id"]), default=None)
                if b:
                    options[(p["a"], p["b"])].append(dict(p, speaker=s, one=a[0], one_at=a[1], two=b[0], two_at=b[1]))
    for o in options.values():
        o.sort(key=lambda m: h(m["speaker"], m["a"]))
    out, people = [], collections.Counter()
    for turn in range(3):
        for key in sorted(options, key=lambda k: (len(options[k]), h(*k))):
            left = [m for m in options[key] if m not in out and people[m["speaker"]] < 4]
            if left and len(out) < want:
                out.append(left[0])
                people[left[0]["speaker"]] += 1
    return out, options


def load(lang):
    with open(os.path.join(HERE, "splice-plan", f"{corpora.CODES[lang]}.json")) as f:
        return json.load(f)


if __name__ == "__main__":
    os.makedirs(os.path.join(HERE, "splice-plan"), exist_ok=True)
    for l in sys.argv[1:]:
        m, options = meetings(l)
        with open(os.path.join(HERE, "splice-plan", f"{corpora.CODES[l]}.json"), "w") as f:
            f.write("[\n" + ",\n".join(json.dumps(x, ensure_ascii=False) for x in m) + "\n]\n")
        print(l, len(m), "meetings of", len(options), "possible pairs:", " ".join(f"{x['a']}/{x['b']}:{x['kind'][:3]}{'=' if strict.compare(x['a'], x['b'], corpora.CODES[l])['same'] else ''}" for x in m))
