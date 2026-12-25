"""The near-word pairs that the human test uses: content/pairs (made by a model) and mined-pairs (from corpus text)."""
import json, os
import corpora, strict

HERE = os.path.dirname(os.path.abspath(__file__))
# Mined pairs that are two spellings or two forms of one word, said the same or nearly so. Not a slip, so not used for splices.
# Chosen by reading the list, not by looking at results. No native speaker has checked this list.
VARIANTS = {}
_path = os.path.join(HERE, "variants.json")
if os.path.exists(_path):
    with open(_path) as f:
        VARIANTS = {l: {frozenset(p.split("/")) for p in v} for l, v in json.load(f).items() if l != "note"}


def load(lang):
    out, seen = [], set()
    for where, name in ((os.path.join(strict.REPO, "content", "pairs"), "content"), (os.path.join(HERE, "mined-pairs"), "mined")):
        path = os.path.join(where, f"{corpora.CODES[lang]}.json")
        if not os.path.exists(path):
            continue
        with open(path) as f:
            for p in json.load(f)["pairs"]:
                key = frozenset((p["a"], p["b"]))
                if key not in seen and " " not in p["a"] + p["b"]:
                    seen.add(key)
                    out.append(dict(a=p["a"], b=p["b"], kind=p["kind"], list=name, variant=key in VARIANTS.get(lang, ())))
    return out
