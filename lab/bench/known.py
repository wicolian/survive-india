"""Writes crates/ear/src/known.txt: pairs of real words that a learner mixes up, from the content of the game: all word
pairs of content/pairs and all slips of content/scenes.

    python3 known.py            write the file
    python3 known.py --check    say if it is old, and write nothing

A pair on the list can be called a slip also when the sounds are far apart. Only a pair that is one small change apart costs
a listen of its own: `hides` in crates/ear/src/listen.rs.

The field "ear" of the content plays no part here. It says what the ear can do with a pair, and the ear can do more with a
pair that is on this list. So a list made from that field would feed itself.
"""
import glob, json, os, sys

REPO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
# Left out by hand. The pairs stay in content/, where a player can learn them. Each row says why the ear may not blame them.
LEFT_OUT = {
    # In almost every Hindi line, and each would cost one more listen: "in" and "I".
    ("hi-IN", "में", "मैं"),
    # People who speak Kannada fast drop the h. It is in the kept answers of a real person who said the line right.
    ("kn-IN", "ಅಕ್ಕಿ", "ಹಕ್ಕಿ"), ("kn-IN", "ಆಡು", "ಹಾಡು"), ("kn-IN", "ಇಡಿ", "ಹಿಡಿ"), ("kn-IN", "ಏಳು", "ಹೇಳು"),
    # Two forms of one word, or one word for some speakers: house and at home, address and addresses, evening and a
    # name, hair, fish and month.
    ("gu-IN", "ઘર", "ઘેર"), ("mr-IN", "पत्ता", "पत्ते"), ("hi-IN", "शाम", "श्याम"), ("pa-IN", "ਬਾਲ", "ਵਾਲ"), ("bn-IN", "মাছ", "মাস"),
    # The word before gives the d of "curd" to "here".
    ("gu-IN", "અહીં", "દહીં"),
}
OUT = os.path.join(REPO, "crates", "ear", "src", "known.txt")


def pairs():
    out = {}
    for f in glob.glob(os.path.join(REPO, "content", "pairs", "*-IN.json")):
        d = json.load(open(f))
        out.setdefault(d["lang"], set()).update(tuple(sorted((p["a"], p["b"]))) for p in d["pairs"])
    for f in glob.glob(os.path.join(REPO, "content", "scenes", "*.json")):
        d = json.load(open(f))
        out[d["lang"]].update(tuple(sorted((t["meant"], t["heard"]))) for t in d["traps"])
    return out


def main():
    text = "".join(f"{lang} {a} {b}\n" for lang, ps in sorted(pairs().items()) for a, b in sorted(ps) if " " not in a + b and (lang, a, b) not in LEFT_OUT)
    old = open(OUT).read() if os.path.exists(OUT) else ""
    if "--check" in sys.argv:
        print("known.txt is old: run known.py" if old != text else "known.txt is right")
        sys.exit(old != text)
    open(OUT, "w").write(text)
    print(len(text.splitlines()), "pairs,", len(text.encode()), "bytes")


main()
