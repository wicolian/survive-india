"""The hook of each scene: whole sentences that content/ already has. Prints the words and their meanings in all languages."""
import json, glob, os, re, sys
ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", ".."))
END = r"[.!?।]"
def parts(s): return [p.strip() for p in re.findall(rf"[^.!?।]+{END}?", s) if p.strip()]
def come(s, drop):
    p = next(p for p in parts(s) if p.endswith("!"))
    p = p.split(",", 1)[1].strip() if drop else p
    w = p.split()
    return " ".join(w[-2:]) if len(w) > 2 and w[-1].rstrip("!") == w[-2].rstrip(",") else p  # no "hello" before it
def after_price(s):
    p = parts(s); i = next(i for i, x in enumerate(p) if "{price}" in x)
    return " ".join(p[i + 1:])
def second(s): return parts(s)[1]
def hooks():
    out = {}
    for f in sorted(glob.glob(f"{ROOT}/content/scenes/*.json")):
        s = json.load(open(f)); L = s["lines"]; g = L["greet"][0]; a = L["agree"][0]; y = next(h for h in s["hints"] if h["id"] == "yes-1")
        both = lambda l, how: {"text": how(l["text"]), "meaning": {k: how(v) for k, v in l["meaning"].items()}}
        market = "auto" not in s["id"] and "taxi" not in s["id"]
        drop = "," in parts(g["text"])[0] and not market
        c = both(g, lambda x: come(x, drop and "," in next(p for p in parts(x) if p.endswith("!"))))
        mid = both(g, second) if market else {"text": y["text"], "meaning": y["meaning"]}
        out[s["id"]] = {"lang": s["lang"], "voice": s["npc"]["voice"], "lines": [c, mid, c, both(a, after_price)]}
    return out
if __name__ == "__main__":
    for k, h in hooks().items():
        print("==", k)
        for l in [h["lines"][i] for i in (0, 1, 3)]: print("  ", l["text"], "|", " / ".join(f"{a[:2]}: {b}" for a, b in l["meaning"].items()))
