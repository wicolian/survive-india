"""Writes crates/ear/src/known.txt: pairs of real words that a learner mixes up, from the content of the game.

    python3 known.py            write the file
    python3 known.py --check    say if it is old, and write nothing

A pair is in when `content/tools/ask-ear.mjs` says that the ear can tell the two words apart ("ear": true).
"""
import glob, json, os, sys

REPO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(REPO, "crates", "ear", "src", "known.txt")


def pairs():
    out = {}
    for f in glob.glob(os.path.join(REPO, "content", "pairs", "*-IN.json")):
        d = json.load(open(f))
        out.setdefault(d["lang"], set()).update(tuple(sorted((p["a"], p["b"]))) for p in d["pairs"] if p.get("ear"))
    slips = json.load(open(os.path.join(REPO, "content", "tools", "ear.json")))
    for f in glob.glob(os.path.join(REPO, "content", "scenes", "*.json")):
        d = json.load(open(f))
        out[d["lang"]].update(tuple(sorted(k.split("/"))) for k, v in slips.get(d["id"], {}).items() if v["ear"])
    return out


def main():
    text = "".join(f"{lang} {a} {b}\n" for lang, ps in sorted(pairs().items()) for a, b in sorted(ps) if " " not in a + b)
    old = open(OUT).read() if os.path.exists(OUT) else ""
    if "--check" in sys.argv:
        print("known.txt is old: run known.py" if old != text else "known.txt is right")
        sys.exit(old != text)
    open(OUT, "w").write(text)
    print(len(text.splitlines()), "pairs,", len(text.encode()), "bytes")


main()
