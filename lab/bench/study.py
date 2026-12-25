"""Reads the clips of explore.py and prints, for each listen, what it catches and what it gets wrong.

    python3 study.py kn-IN [hi-IN ...]

"heard slip" counts a listen that wrote a near word of the meant word. On a clean clip that is a
false alarm. A slip counts as really spoken when at least one listen of any kind wrote the planted
word, or when the outside judge (judge.py) hears it. The denominators are printed.
"""
import collections, json, os, sys
import ear, sarvam


def load(langs):
    out = []
    for lang in langs:
        with open(os.path.join(sarvam.HERE, "cache", f"explore-{lang}.json")) as f:
            out += [r for r in json.load(f) if len(r["listens"]) > 2]
    return out


def reads(r):
    """Listen name to (label, exact). Whole-line listens are read at the place of the word."""
    out = {}
    for name, a in r["listens"].items():
        text = a["text"]
        if name.startswith("line"):
            text = " ".join(text.split()[max(0, r["word"] - 1): r["word"] + 2])
        if name in ("cut60_translit", "foreign"):
            continue
        h = ear.hear(r["meant"], text, r["lang"])
        if h is None:
            out[name] = ("", False)
            continue
        planted = ear.ask(op="compare", meant=r["said"], heard=h["text"], lang=r["lang"])["same"]
        out[name] = ("same" if h["same"] else "near" if h["near"] else "far", planted)
    return out


if __name__ == "__main__":
    rows = load(sys.argv[1:])
    for r in rows:
        r["reads"] = reads(r)
    clean = [r for r in rows if r["truth"] == "clean"]
    slips = [r for r in rows if r["truth"] == "slip"]
    spoken = [r for r in slips if any(p for _, p in r["reads"].values())]
    print(f"{len(clean)} clean clips, {len(slips)} planted slips, {len(spoken)} heard as planted by at least one listen")
    print(f"{'listen':18} {'caught':>7} {'exact':>7} | clean: {'same':>5} {'near':>5} {'far':>5} {'none':>5}")
    for name in rows[0]["reads"]:
        g = lambda rs, k: sum(r["reads"].get(name, ("", 0))[0] == k for r in rs) / max(1, len(rs))
        exact = sum(r["reads"].get(name, ("", 0))[1] for r in spoken) / max(1, len(spoken))
        print(f"{name:18} {g(spoken, 'near'):7.0%} {exact:7.0%} |        {g(clean, 'same'):5.0%} {g(clean, 'near'):5.0%} {g(clean, 'far'):5.0%} {g(clean, ''):5.0%}")
    by = collections.Counter((r["kind"], r in spoken) for r in slips)
    print({k: f"{by[k, True]}/{by[k, True] + by[k, False]}" for k in {k for k, _ in by}})
