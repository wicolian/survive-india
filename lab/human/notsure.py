"""What would it cost to ask once more for a word that ends "not sure" with its near word as the heard word? Counts only. No call, no key, no cost.

    python3 notsure.py            all languages, with the ear of EAR_VERSION

Two lists of near words: the ear's own (crates/ear/src/known.txt) and the pairs of the game (content/pairs). "Same letters": the heard word is the near
word, letter for letter. "Same sound": the ear hears the two as one word. Prints no word and no line of a test, and writes nothing.
"""
import collections, json, os
import corpora, known, sample, stats, strict

ROOT = os.path.join(known.HERE, "..", "..")


def near_words(code):
    ear, game = collections.defaultdict(set), collections.defaultdict(set)
    with open(os.path.join(ROOT, "crates", "ear", "src", "known.txt")) as f:
        pairs = [(ear, *x.split()[1:3]) for x in f if x.startswith(code)]
    with open(os.path.join(ROOT, "content", "pairs", code + ".json")) as f:
        pairs += [(game, p["a"], p["b"]) for p in json.load(f)["pairs"] if " " not in p["a"] + p["b"]]
    for at, a, b in pairs:
        at[a].add(b)
        at[b].add(a)
    return ear, game


def same(a, b, code):
    return stats.wrote(b, "", a, code) == "said" if b else False


def right_words(lang):
    """Every word that a person said right, once: the test of the language, and the clean and hard-word sets of Kannada and Tamil."""
    code, seen = corpora.CODES[lang], set()
    for l in (lang, lang + "-clean"):
        if l in corpora.SETS or l == lang:
            texts = {c["id"]: c["text"] for c in sample.load(l)}
            for r in stats.answers(l):
                for i, w in enumerate(strict.report(texts[r["id"]], code, r["heard"])["words"]):
                    if (r["id"], i) not in seen:
                        seen.add((r["id"], i))
                        yield w
    path = known.path(lang, "answers").replace(".json", f"-{known.EAR}.json")
    if os.path.exists(path):
        with open(known.path(lang, "clips")) as f:
            clips = {c["id"]: c for c in json.load(f)}
        with open(path) as f:
            for r in json.load(f):
                c = clips[r["id"]]
                got = strict.report(c["text"], code, r["heard"])["words"]
                for i in c["words"]:
                    if (r["id"], i) not in seen:
                        seen.add((r["id"], i))
                        yield got[i]


def count(words, near, code):
    of = [w for w in words if near.get(w["meant"])]
    unsure = [w for w in of if w["verdict"] == "unsure"]
    return len(of), len(unsure), sum(w["heard"] in near[w["meant"]] for w in unsure), sum(any(same(n, w["heard"], code) for n in near[w["meant"]]) for w in unsure)


def main():
    for lang, code in corpora.CODES.items():
        ear, game = near_words(code)
        words = list(right_words(lang))
        if not words:
            continue
        both = {w: ear.get(w, set()) | game.get(w, set()) for w in {*ear, *game}}
        print(f"{lang}: {len(words)} right words, {sum(w['verdict'] == 'unsure' for w in words)} not sure")
        for name, near in (("ear's list", ear), ("ear's list and game's pairs", both)):
            n, u, l, s = count(words, near, code)
            print(f"    {name}: {n} right words with a near word, {u} not sure, {l} with the near word as heard (same letters), {s} (same sound)")
        path = os.path.join(stats.CLEAN, "splices", code + ".jsonl")
        if not os.path.exists(path):
            continue
        with open(path) as f:
            rows = [r for r in map(json.loads, f) if "dropped" not in r and r["check"] != "broken"]
        got = [(r, strict.report(r["line"], code, r["heard"])["words"][r["word"]]) for r in rows]
        unsure = [(r, w) for r, w in got if w["verdict"] == "unsure"]
        hits = [(r, w) for r, w in unsure if same(r["said"], w["heard"], code)]
        print(f"    slips: {len(got)} planted, {len(unsure)} not sure, {sum(w['heard'] == r['said'] for r, w in unsure)} with the planted word as heard (same letters), {len(hits)} (same sound);"
              f" of these {sum(r['said'] in ear.get(r['meant'], ()) for r, _ in hits)} on the ear's list, {sum(r['said'] in both.get(r['meant'], ()) for r, _ in hits)} on either list. Planted pairs on the ear's list: {sum(r['said'] in ear.get(r['meant'], ()) for r, _ in got)}, on either: {sum(r['said'] in both.get(r['meant'], ()) for r, _ in got)}")


if __name__ == "__main__":
    main()
