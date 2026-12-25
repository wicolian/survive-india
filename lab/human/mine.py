"""Finds real near-word pairs in the corpus text: two words that people wrote, one slip apart.

    python3 mine.py            all languages
    python3 mine.py kn ta      some

Writes mined-pairs/<lang>-IN.json in the shape of content/pairs, the commonest pairs first.
Nobody has checked the words and the file gives no meanings: that is the work of the content owner.
"""
import collections, json, math, os, sys
import corpora, sample, strict

HERE = os.path.dirname(os.path.abspath(__file__))
MOST = 200


def counts(lang, rows=None):
    """How many different lines hold each word. One line read by many people counts once."""
    code = corpora.CODES[lang]
    n = collections.Counter()
    for text in {r["text"] for r in rows or corpora.lines(lang)}:
        n.update({w for w in strict.words(text, code) if len(w) > 1})
    return n


def pairs(lang, n):
    """(a, b, kind) for every two words of the text that are one slip apart, by the ear's own list of near words."""
    code, seen, out = corpora.CODES[lang], set(), []
    for a in n:
        for r in strict.ask(op="rivals", meant=a, lang=code):
            b = r["text"]
            if b in n and frozenset((a, b)) not in seen:
                seen.add(frozenset((a, b)))
                a1, b1 = (a, b) if n[a] >= n[b] else (b, a)
                out.append((a1, b1, r["kind"]))
    out.sort(key=lambda p: (-min(n[p[0]], n[p[1]]), -max(n[p[0]], n[p[1]]), p))
    return out


def main():
    for lang in sys.argv[1:] or corpora.CODES:
        code = corpora.CODES[lang]
        rows = corpora.lines(lang)
        n = counts(lang, rows)
        found = pairs(lang, n)
        carrier = {}
        for r in sorted(rows, key=lambda r: (len(r["text"].split()), r["text"])):
            ws = strict.words(r["text"], code)
            if len(ws) >= 3 and not sample.rude(r["text"]):
                for w in ws:
                    carrier.setdefault(w, r["text"].strip())
        # A word that stands in one line only can be a typing error of the corpus.
        good = [p for p in found if min(n[p[0]], n[p[1]]) >= 2 and p[0] in carrier and p[1] in carrier]
        out = dict(lang=code, source=sorted({r["source"] for r in rows}), note="Mined from corpus text by code. No meanings, not checked by a person.",
                   pairs=[dict(a=a, b=b, kind=k, aCarrier=carrier[a], bCarrier=carrier[b], aLines=n[a], bLines=n[b], checked="no") for a, b, k in good[:MOST]])
        path = os.path.join(HERE, "mined-pairs", f"{code}.json")
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, "w") as f:
            rows = ",\n".join(json.dumps(p, ensure_ascii=False) for p in out.pop("pairs"))
            f.write(json.dumps(out, ensure_ascii=False)[:-1] + f', "pairs": [\n{rows}\n]}}\n')
        print(lang, len(n), "words,", len(found), "pairs,", len(good), "with both words in 2 lines or more:", " ".join(f"{a}/{b}" for a, b, _ in good[:8]))


if __name__ == "__main__":
    main()
