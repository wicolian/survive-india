"""What would other rules do? Tries them on the stored answers, for the owner of crates/ear. No calls, no money.

    python3 rules.py kn ta ...      false alarms on real correct words, and catches on the spliced slips, for each rule
"""
import json, os, sys
import corpora, measure, sample, stats, strict

SHORT = str.maketrans({"ೂ": "ು", "ೇ": "ೆ", "ೋ": "ೊ", "ೀ": "ಿ", "ூ": "ு", "ே": "ெ", "ோ": "ொ", "ீ": "ி", "ూ": "ు", "ే": "ె", "ో": "ొ", "ీ": "ి", "ൂ": "ു", "േ": "െ", "ോ": "ൊ", "ീ": "ി"})


def votes(line, code, heard, i):
    """Did the whole line, and how many of the neighbour listens, write the word as it should be?"""
    meant = strict.words(line, code)[i]
    has = lambda h: meant in strict.words(h["text"], code)
    pairs = [h for h in heard if h["id"] in (i, 1 + i) and h["id"] > 0]
    alone = [h for h in heard if h["id"] in (101 + i, 201 + i)]
    return has(heard[0]), sum(map(has, pairs)), sum(map(has, alone))


def tail(a, b):
    """Only the length of the last vowel differs."""
    return bool(a and b) and a != b and a[:-1] + a[-1].translate(SHORT) == b[:-1] + b[-1].translate(SHORT)


RULES = {
    "as it ships": lambda w, v: True,
    "no slip for the length of the last vowel": lambda w, v: not tail(w["meant"], w["heard"]),
    "no slip when the line and a neighbour listen wrote the right word": lambda w, v: not (v[0] and v[1]),
    "no slip when the line wrote the right word": lambda w, v: not v[0],
    "last vowel + line and neighbour": lambda w, v: not tail(w["meant"], w["heard"]) and not (v[0] and v[1]),
}


def main():
    langs = sys.argv[1:] or [l for l in corpora.CODES if stats.all_tuned(l) and stats.answers(l)]
    good, bad = [], []
    for l in langs:
        code, clips = corpora.CODES[l], {c["id"]: c for c in sample.load(l)}
        for r in stats.answers(l):
            line = clips[r["id"]]["text"]
            good += [(w, votes(line, code, r["heard"], i) if w["verdict"] == "slip" else None) for i, w in enumerate(strict.report(line, code, r["heard"])["words"])]
        path = os.path.join(stats.CLEAN, "splices", code + ".jsonl")
        if os.path.exists(path):
            with open(path) as f:
                for r in map(json.loads, f):
                    if "dropped" not in r and r["check"] != "broken":
                        w = strict.report(r["line"], code, r["heard"])["words"][r["word"]]
                        bad.append((w, votes(r["line"], code, r["heard"], r["word"])))
    print(f"{' '.join(langs)}: {len(good)} words said right, {len(bad)} spliced slips, ear {strict.VERSION}")
    for name, keep in RULES.items():
        f, c = (sum(w["verdict"] == "slip" and keep(w, v) for w, v in rows) for rows in (good, bad))
        print(f"{100 * f / len(good):5.1f}% false alarms  {100 * c / max(1, len(bad)):4.0f}% caught  {name}")


if __name__ == "__main__":
    main()
