"""Chooses planted slips: two recordings of one speaker, one with word A and one with its near word B.

Each such meeting gives two splices: B in the place of A, and A in the place of B. No audio, no cost.
Rules: both lines fit sample.py; the word stands once in its line; at most 3 meetings for a pair and 4 for a speaker,
rare pairs first, so that one common pair does not fill the test.
"""
import collections, hashlib, sys
import corpora, pairs, sample, strict

WANT = 15  # meetings, so 30 splices


def meetings(lang, want=WANT):
    code = corpora.CODES[lang]
    where = collections.defaultdict(lambda: collections.defaultdict(list))
    for r in corpora.lines(lang):
        if r["speaker"] and sample.fits(r, lang):
            ws = strict.words(r["text"], code)
            for i, w in enumerate(ws):
                if ws.count(w) == 1:
                    where[r["speaker"]][w].append((r, i))
    h = lambda *x: hashlib.sha256("|".join(x).encode()).hexdigest()
    options = collections.defaultdict(list)
    for p in pairs.load(lang):
        if p["variant"] or strict.compare(p["a"], p["b"], code)["same"]:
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


if __name__ == "__main__":
    for l in sys.argv[1:]:
        m, options = meetings(l)
        print(l, len(m), "meetings,", len(options), "pairs possible:", " ".join(f"{a}/{b}:{len(v)}{v[0]['list'][0]}{v[0]['kind'][:3]}" for (a, b), v in sorted(options.items(), key=lambda x: -len(x[1]))))
