"""One clip of a real person in each of the 12 languages that Sarvam hears and does not speak, through /v1/phrases.

    python3 crates/edge/eval/gentle.py --edge https://staging.example        # 12 listens, about 0.54 rupees
    python3 crates/edge/eval/gentle.py --edge http://127.0.0.1:8824 --mock   # sends what Saaras wrote before, costs nothing

Nobody in these clips says a phrase of ours, so most words must come back as "else". What is checked: Saaras writes what it
wrote on 25 and 26 Dec 2026, the answer shows it unchanged, a number in digits and a word in Latin letters are "notCompared",
the honest number is there, and no answer holds a verdict. It does not measure the ear: lab/languages does.
Whose voices these are: gentle/README.md.
"""
import argparse, array, json, os, sys
from play import call, patient, read
from check import wav

HERE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "gentle")
# Saaras does not always write the same text for the same clip. This part of the letters may differ.
DRIFT = 0.2
# These belong to the strict ear. Here they would blame a person for the ear's own mistake.
NEVER = ("verdict", "score", "slip", "tip", "money", "audio")


def changes(a, b):
    row = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        last, row[0] = row[0], i
        for j, y in enumerate(b, 1):
            last, row[j] = row[j], min(row[j] + 1, row[j - 1] + 1, last + (x != y))
    return row[-1]


def spoken(text):
    """A clip that the mock of crates/sarvam can hear: 40 ms for each letter, and silence between the words."""
    out = array.array("H", [0] * 2560)
    for word in text.split():
        for c in word:
            out.extend([ord(c) + 4096] * 640)
        out.extend([0] * 2560)
    return wav(out.tobytes())


def keys(x):
    if isinstance(x, dict):
        for k, v in x.items():
            yield k
            yield from keys(v)
    elif isinstance(x, list):
        for v in x:
            yield from keys(v)


def one(edge, row, known, mock):
    """What is wrong, or None, and what a person would see."""
    if mock:
        sound = spoken(row["heard"])
    else:
        with open(os.path.join(HERE, row["file"]), "rb") as f:
            sound = f.read()
    s, body, _, ms = patient(edge + "/v1/phrases", {"lang": row["lang"], "phrase": row["phrase"], "ui": "en-IN"}, {"audio": sound})
    out = read(s, body)
    if s != 200:
        return f"{s} {out}", ""
    mark = {"same": "=", "else": "~", "notCompared": "?"}
    see = " | ".join(f"{w['meant']} {mark[w['state']]} {w.get('heard', '(nothing)')}" for w in out["words"])
    note = f"{ms:.0f} ms, {out['sarvam']['rupees']:.3f} rupees, word error {out['measured'][0]['wordError']}\n       heard: {out['heard']}\n       {see}\n       added: {' '.join(out['added'])}"
    phrase = next(p for p in known["phrases"] if p["id"] == row["phrase"])
    far = changes(row["heard"], out["heard"]) / len(row["heard"])
    bad = sorted(set(keys(out)) & set(NEVER))
    reasons = {w.get("why") for w in out["words"]}
    calls = [(u["product"], u["calls"]) for u in out["sarvam"]["used"]]
    return next((why for wrong, why in [
        (far > DRIFT, f"Saaras wrote something else than before: {far:.0%} of the letters. It wrote {row['heard']}"),
        (out["meant"] != phrase["text"], "this is not the phrase that was asked for"),
        (bad, f"the answer holds {bad}"),
        (calls != [("Saaras", 1)], f"not one listen: {calls}"),
        (out["measured"] != known["measured"] or not out["measured"], "the honest number is not there"),
        (row.get("why") and row["why"] not in reasons, f"nothing is notCompared because of {row.get('why')}"),
    ] if wrong), None), note


def main():
    a = argparse.ArgumentParser()
    a.add_argument("--edge", default="http://127.0.0.1:8824")
    a.add_argument("--mock", action="store_true")
    a.add_argument("--only", help="some languages: ur-IN,sat-IN")
    a = a.parse_args()
    with open(os.path.join(HERE, "clips.json")) as f:
        rows = json.load(f)
    s, body, _, _ = call(a.edge + "/v1/phrases")
    all_ = {l["lang"]: l for l in read(s, body)} if s == 200 else {}
    bad = 0

    def tell(name, why, note=""):
        nonlocal bad
        bad += bool(why)
        print(f"{'FAIL' if why else 'ok  '} {name}{'   ' + why if why else ''}   {note}")

    tell("GET /v1/phrases", None if sorted(all_) == sorted(r["lang"] for r in rows) else f"{s}, languages: {sorted(all_)}", f"{len(all_)} languages")
    if not all_:
        sys.exit(1)
    for row in rows:
        if not a.only or row["lang"] in a.only.split(","):
            tell(f"{row['lang']} {all_[row['lang']]['name']}", *one(a.edge, row, all_[row["lang"]], a.mock))
    # These are refused before the first listen.
    for name, fields in [("a language that Sarvam speaks", {"lang": "kn-IN", "phrase": "thanks"}), ("a phrase that is not there", {"lang": "ur-IN", "phrase": "x"})]:
        s, body, _, _ = call(a.edge + "/v1/phrases", fields, {"audio": spoken("a")})
        out = read(s, body)
        tell(f"refused: {name}", None if s == 400 and out.get("error") == "input" else f"{s} {out}", out.get("detail", ""))
    print(f"{bad} wrong, about {call.rupees:.2f} rupees")
    sys.exit(bool(bad))


if __name__ == "__main__":
    main()
