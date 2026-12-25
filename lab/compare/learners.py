"""Extra test speakers: ElevenLabs voices read lines with and without a slip.

    ./run.sh learners.py            choose the lines, write learners.json, make the clips in cache/

The other lab voices are Sarvam's Bulbul. These voices come from another engine, and most of them have a foreign accent in English.
THEY ARE COMPUTER VOICES, NOT LEARNERS. For each language: 4 near-word pairs of content/pairs with 4 different kinds of slip, 2 voices for each
pair (one with an Indian accent, one with a foreign accent), each line once right and once with the slip.
The choice is made by hash order, before any listen.
"""
import concurrent.futures as cf, hashlib, json, os
import eleven
import corpora, strict

HERE = os.path.dirname(os.path.abspath(__file__))
INDIAN = [("F9ouWFOKQi80JiC8qo7i", "Kabir", "Indian"), ("Gv1ly7AlQBWOezsKocDy", "Rida", "Indian"), ("tSVwqkJGEKjLklhiN0Nx", "Viraj", "Indian"), ("8qPG2eSETnKl5ezq52Js", "Tara", "Indian")]
FOREIGN = [("xNtG3W2oqJs0cJZuTyBc", "Chloe", "French"), ("qsRYNVpXhNJiGXSfSkQ2", "Elias", "German"), ("63T2Z5X6a8FKjTpmpqjH", "Aoife", "Irish"), ("IKne3meq5aSn9XLyUdCD", "Charlie", "Australian"),
           ("Xb7hH8MSUJpSbSDYk0k2", "Alice", "British"), ("CwhRBWXzGAHq8TQ4Fs17", "Roger", "American")]
PAIRS = 4


def choose(lang):
    code = corpora.CODES[lang]
    with open(os.path.join(strict.REPO, "content", "pairs", code + ".json")) as f:
        pairs = json.load(f)["pairs"]
    pairs.sort(key=lambda p: hashlib.sha256((code + p["a"] + p["b"]).encode()).hexdigest())
    good, kinds, words = [], set(), set()
    for again in (False, True):  # first one pair for each kind, then any
        for p in pairs:
            line = strict.words(p["aCarrier"], code)
            if len(good) == PAIRS or not again and p["kind"] in kinds or {p["a"], p["b"]} & words or line.count(p["a"]) != 1 or p["aCarrier"].count(p["a"]) != 1 or not 3 <= len(line) <= 7:
                continue
            good.append((p, line.index(p["a"])))
            kinds.add(p["kind"])
            words |= {p["a"], p["b"]}
    at, out = list(corpora.CODES).index(lang), []
    for i, (p, w) in enumerate(good):
        for voice, name, accent in (INDIAN[(at + i) % len(INDIAN)], FOREIGN[(at + i) % len(FOREIGN)]):
            for slip in (False, True):
                out.append(dict(id=f"el-{lang}-{i}-{name}-{'slip' if slip else 'right'}", voice=voice, name=name, accent=accent, kind=p["kind"], meant=p["a"], said=p["b"] if slip else p["a"],
                                line=p["aCarrier"], spoken=p["aCarrier"].replace(p["a"], p["b"]) if slip else p["aCarrier"], word=w, slip=slip))
    return out


def load():
    with open(os.path.join(HERE, "learners.json")) as f:
        return json.load(f)["clips"]


def main():
    clips = {l: choose(l) for l in corpora.CODES}
    with open(os.path.join(HERE, "learners.json"), "w") as f:
        f.write('{"voicesFrom": "%s", "note": "Computer voices, not learners.", "clips": {\n' % eleven.SPEAKS
                + ",\n".join(f'"{l}": [\n' + ",\n".join(json.dumps(c, ensure_ascii=False) for c in v) + "]" for l, v in clips.items()) + "}}\n")
    with cf.ThreadPoolExecutor(4) as ex:
        list(ex.map(lambda j: eleven.speak(j[1]["spoken"], corpora.CODES[j[0]], j[1]["voice"]), [(l, c) for l, v in clips.items() for c in v]))
    print({l: len(v) for l, v in clips.items()}, eleven.used())


if __name__ == "__main__":
    main()
