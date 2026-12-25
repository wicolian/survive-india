"""Hears every word of every clip in a few ways, so that recipes can be compared without new calls.

    python3 tune.py kn-IN hi-IN --pairs 12          collect (cached) and compare the recipes
    python3 tune.py kn-IN --wrong pair+slow          print the false alarms and misses of one recipe

The first pairs of each file tune the recipe. measure.py reports on all pairs, and on the unseen ones alone.
"""
import argparse, concurrent.futures as cf, json, os
import ear, sarvam
from explore import cut, slow
from measure import clips, CALLS, RATE

HERE = sarvam.HERE


def collect(c):
    lang, x = c["lang"], sarvam.speak(c["text"], c["lang"], c["voice"])
    plan = ear.plan(c["line"], lang)
    line = sarvam.listen(x, lang, "transcribe", times=True)
    located = ear.ask(op="report", plan=plan, heard=[ear.heard(0, line)])["words"]
    n, spans = len(located), [(w["start"], w["end"]) if w["end"] > w["start"] else None for w in located]
    waiting = {}

    def ask(name, i, a, b, pad=0.06, mode="verbatim", tempo=None):
        y = cut(x, max(0, a - pad), b + pad)
        if tempo:
            y = cut(slow(x[max(0, int((a - pad) * RATE)): int((b + pad) * RATE)], tempo), 0, 99)
        waiting[(name, i)] = CALLS.submit(sarvam.listen, y, lang, mode)
    for i, s in enumerate(spans):
        if s is None:
            continue
        ask("one", i, *s)
        ask("wide", i, *s, pad=0.12)
        ask("one_t", i, *s, mode="transcribe")
        ask("slow", i, *s, tempo=0.8)
        if i + 1 < n and spans[i + 1]:
            ask("pair", i, s[0], spans[i + 1][1])
            ask("pair_slow", i, s[0], spans[i + 1][1], tempo=0.8)
    c["words"] = [dict(meant=w["meant"], line=w["verdict"], heard_line=w["heard"], listens={}) for w in located]
    for (name, i), f in waiting.items():
        text = f.result()["text"]
        if name.startswith("pair"):
            c["words"][i]["listens"][name + ">"] = text
            c["words"][i + 1]["listens"]["<" + name] = text
        else:
            c["words"][i]["listens"][name] = text
    return c


def votes(word, lang, names):
    out = []
    for n in names:
        if n in word["listens"]:
            h = ear.hear(word["meant"], word["listens"][n], lang)
            out.append(("none", "") if h is None else ("same" if h["same"] else "near" if h["near"] else "far", h["text"]))
    return out


def agree(vs, lang, need):
    """slip when `need` listens hear a near word and tell the same story."""
    near = [t for k, t in vs if k == "near"]
    for t in near:
        if sum(ear.ask(op="compare", meant=t, heard=u, lang=lang)["same"] for u in near) >= need:
            return True
    return False


ONE, PAIR = ["one"], ["<pair", "pair>"]


def recipe(first, second, need, most_same):
    """Round 1 `first`; when any of them is not "same", round 2 `second`. Slip: `need` agree and at most `most_same` say same."""
    def judge(word, lang):
        a = votes(word, lang, first)
        if a and all(k == "same" for k, _ in a) or not a:
            return ("ok" if a or word["line"] == "ok" else word["line"]), len(a)
        vs = a + votes(word, lang, second)
        same = sum(k == "same" for k, _ in vs)
        if agree(vs, lang, need) and same <= most_same:
            return "slip", len(vs)
        if same >= 2 or same and not any(k == "near" for k, _ in vs):
            return "ok", len(vs)
        return "unsure", len(vs)
    return judge


RECIPES = {
    "line": lambda w, l: (w["line"], 0),
    "one": recipe(ONE, [], 1, 0),
    "one+slow,wide 2": recipe(ONE, ["slow", "wide"], 2, 1),
    "one+pairs 2": recipe(ONE, PAIR, 2, 1),
    "one+pairs 2/0": recipe(ONE, PAIR, 2, 0),
    "pairs 1": recipe(PAIR, [], 1, 1),
    "pairs 2": recipe(PAIR, [], 2, 0),
    "pairs+one 2": recipe(PAIR, ONE, 2, 1),
    "pairs+one 2/0": recipe(PAIR, ONE, 2, 0),
    "pairs+slow 2": recipe(PAIR, ["slow"], 2, 1),
    "pairs+one,slow 2": recipe(PAIR, ["one", "slow"], 2, 2),
    "pairs+one,slow 2/1": recipe(PAIR, ["one", "slow"], 2, 1),
    "pairs+one,slow 3": recipe(PAIR, ["one", "slow"], 3, 1),
    "pairs+slowpairs 2/1": recipe(PAIR, ["<pair_slow", "pair_slow>"], 2, 1),
    "pairs+slowpairs 3/1": recipe(PAIR, ["<pair_slow", "pair_slow>"], 3, 1),
    "pairs+all 3/2": recipe(PAIR, ["one", "slow", "<pair_slow", "pair_slow>"], 3, 2),
}
ALL = ["one", "wide", "one_t", "slow", "<pair", "pair>", "<pair_slow", "pair_slow>"]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("langs", nargs="+")
    ap.add_argument("--pairs", type=int, default=12)
    ap.add_argument("--voices", type=int, default=2)
    ap.add_argument("--wrong")
    o = ap.parse_args()
    for lang in o.langs:
        rows = []
        with cf.ThreadPoolExecutor(6) as ex:
            for f in cf.as_completed([ex.submit(collect, c) for c in clips(lang, o.pairs, o.voices)]):
                try:
                    rows.append(f.result())
                except (RuntimeError, sarvam.OutOfMoney) as e:
                    print("left out:", str(e)[:150])
        for c in rows:
            if c["slip"]:
                c["spoken"] = any(k == "same" for k, _ in votes(dict(c["words"][c["word"]], meant=c["said"]), lang, ALL))
        right = [(c, w) for c in rows for i, w in enumerate(c["words"]) if not (c["slip"] and i == c["word"])]
        slips = [(c, c["words"][c["word"]]) for c in rows if c["slip"] and c["spoken"]]
        print(f"\n{lang}: {len(rows)} clips, {len(slips)} slips really spoken of {sum(c['slip'] for c in rows)}, {len(right)} words said right")
        print(f"{'recipe':22} caught unsure | false  unsure | listens a word")
        for name, judge in RECIPES.items():
            a, b = [judge(w, lang) for _, w in slips], [judge(w, lang) for _, w in right]
            sh = lambda v, k: 100 * sum(x[0] == k for x in v) / max(1, len(v))
            print(f"{name:22} {sh(a, 'slip'):5.0f}% {sh(a, 'unsure'):5.0f}% | {sh(b, 'slip'):4.1f}% {sh(b, 'unsure'):5.1f}% | {sum(x[1] for x in b) / max(1, len(b)):.2f}")
            if name == o.wrong:
                for c, w in right:
                    if judge(w, lang)[0] == "slip":
                        print("  FALSE", c["voice"][:10], w["meant"], [f"{n}:{w['listens'][n]}" for n in ALL if n in w["listens"]], "|", c["text"])
                for c, w in slips:
                    if judge(w, lang)[0] != "slip":
                        print("  MISS", c["voice"][:10], w["meant"], "said", c["said"], [f"{n}:{w['listens'][n]}" for n in ALL if n in w["listens"]])
    print({k: (v["calls"], round(v["rupees"], 1)) for k, v in sarvam.bill().items()})


if __name__ == "__main__":
    main()
