"""Counts, rates and intervals for the report. No network, no audio."""
import collections, json, math, os, random, re
import client, corpora, measure, sample, strict

HERE = os.path.dirname(os.path.abspath(__file__))


def wilson(k, n, z=1.96):
    if not n:
        return None
    p, d = k / n, 1 + z * z / n
    mid, half = p + z * z / (2 * n), z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n))
    return [round(max(0.0, (mid - half) / d), 5), round(min(1.0, (mid + half) / d), 5)]


def by_group(groups):
    """95% interval of a rate when the words of one speaker belong together: draws whole speakers again, 4000 times.

    `groups`: one (hits, words) for each speaker. With no hit at all, or when each speaker has the same rate (the range would have no width), the Wilson interval is used.
    """
    k, n = sum(g[0] for g in groups), sum(g[1] for g in groups)
    if not n:
        return None
    if k == 0 or k == n or len(groups) < 5:
        return wilson(k, n)
    rnd, got = random.Random(7), []
    for _ in range(4000):
        pick = rnd.choices(groups, k=len(groups))
        got.append(sum(g[0] for g in pick) / max(1, sum(g[1] for g in pick)))
    got.sort()
    return [round(got[100], 5), round(got[3899], 5)] if got[100] < got[3899] else wilson(k, n)


def rate(k, n):
    return round(k / n, 5) if n else None


CLEAN = client.CLEAN


def place(lang, folder="answers"):
    """The answers file of a set. What the ear was tuned on is in the repository. Clean sets are kept apart, in CLEAN,
    so that nobody tunes on them by accident. The repository gets their totals."""
    base = HERE if folder == "answers" and all_tuned(lang) else CLEAN
    return os.path.join(base, folder, f"{corpora.file_of(lang)}.jsonl")


def answers(lang, folder="answers"):
    path = place(lang, folder)
    if not os.path.exists(path):
        return []
    with open(path) as f:
        return [json.loads(x) for x in f]


def wrote(text, meant, said, code):
    """Which of two near words does a text hold: "meant", "said" or "other"? The letters decide first. The sound rules of the ear come in only
    when they can tell the two words apart, because the ear treats some pairs as one word."""
    if not text.strip():
        return "other"
    words = strict.words(text, code)
    a, b = meant in words, said in words
    if a == b:
        if strict.compare(meant, said, code)["same"]:
            return "other"
        a, b = (bool(v and v["same"]) for v in (strict.hear(meant, text, code), strict.hear(said, text, code)))
    return "other" if a == b else "meant" if a else "said"


def plain_verdict(text, meant, said, verdict, code):
    """What a plain transcript tells about a planted slip: "fixed" (it wrote the word that should be there), "shown", or "neither"."""
    w = wrote(text, meant, said, code)
    return "fixed" if w == "meant" else "shown" if w == "said" or verdict == "slip" else "neither"


def tuned_on(lang, source):
    """Did somebody choose rules of the ear with this set? See tuned.json."""
    with open(os.path.join(HERE, "tuned.json")) as f:
        return any(t["lang"] == lang.split("-")[0] and t["source"] == source for t in json.load(f)["tuned"])


def all_tuned(lang):
    return lang not in corpora.SETS and all(tuned_on(lang, s) for s in {c["source"] for c in sample.load(lang, texts=False)})


def blames(w):
    """Does the game blame the speaker for this word at once? Since ear 6fee564 a slip says its proof. "alone": only the listens to the word alone
    wrote the near word, so the game asks for the word once more and blames nobody. An older ear blames for every slip."""
    return w["verdict"] == "slip" and w.get("proof") != "alone"


def asks(w):
    return w["verdict"] == "slip" and w.get("proof") == "alone"


def right(lang, folder="answers", ids=None):
    """The false-alarm test of one language: every word was said right by a person."""
    code, clips = corpora.code_of(lang), {c["id"]: c for c in sample.load(lang)}
    count, line_only = collections.Counter(), collections.Counter()
    kinds, wrong, speakers, seconds, plain = collections.Counter(), [], {}, 0.0, 0
    bad_clips = 0
    rows = [r for r in answers(lang, folder) if ids is None or r["id"] in ids]
    for r in rows:
        c = clips[r["id"]]
        full = strict.report(c["text"], code, r["heard"])["words"]
        first = strict.report(c["text"], code, r["heard"][:1])["words"]
        line_only.update(w["verdict"] for w in first)
        count.update(w["verdict"] for w in full)
        wrote = set(strict.words(r["heard"][0]["text"], code))
        plain += sum(w["meant"] not in wrote for w in full)
        seconds += r["seconds"]
        s = speakers.setdefault(c["speaker"] or c["id"], dict(sex=c["sex"], source=c["source"], tuned_on=tuned_on(lang, c["source"]), clips=0, words=0, slip=0, unsure=0, blamed=0, strong=0, asked=0, linesStrong=0))
        s["clips"] += 1
        s["words"] += len(full)
        slips = [(i, w) for i, w in enumerate(full) if w["verdict"] == "slip"]
        s["slip"] += len(slips)
        s["unsure"] += sum(w["verdict"] == "unsure" for w in full)
        s["blamed"] += bool(slips)
        s["strong"] += sum(map(blames, full))
        s["asked"] += sum(map(asks, full))
        s["linesStrong"] += any(map(blames, full))
        bad_clips += bool(slips)
        for i, w in slips:
            kinds[w["slip"]["kind"]] += 1
            wrong.append(dict(clip=c["id"], source=c["source"], speaker=c["speaker"], word=i, meant=w["meant"], heard=w["heard"],
                              kind=w["slip"]["kind"], rival=w["slip"]["rival"], line=c["text"], wholeLine=r["heard"][0]["text"],
                              closer=[h["text"] for h in r["heard"] if h["id"] in measure.listens_of(i)]))
    n = sum(count.values())
    groups = [(s["slip"], s["words"]) for s in speakers.values()]
    has_ids = any(clips[r["id"]]["speaker"] for r in rows)
    sexes = {x: rate(sum(s["slip"] for s in speakers.values() if s["sex"] == x), sum(s["words"] for s in speakers.values() if s["sex"] == x))
             for x in sorted({s["sex"] for s in speakers.values()})}
    proof = lambda key: dict(count=(k := sum(s[key] for s in speakers.values())), rate=rate(k, n), ci95=by_group([(s[key], s["words"]) for s in speakers.values()]))
    # Languages that mix two sets: the same counts for each set.
    by_set = {x: {k: sum(s[k] for s in speakers.values() if s["source"] == x) for k in ("clips", "words", "strong", "asked", "unsure", "linesStrong")} for x in sorted({s["source"] for s in speakers.values()})}
    out = dict(clips=len(rows), speakers=len({clips[r["id"]]["speaker"] for r in rows} - {""}) or None, noName=sum(not clips[r["id"]]["speaker"] for r in rows),
               clipsBySex=dict(collections.Counter(clips[r["id"]]["sex"] or "not given" for r in rows)),
               bySet={x: dict(lines=v["clips"], words=v["words"], blamed=v["strong"], blamed95=by_group([(s["strong"], s["words"]) for s in speakers.values() if s["source"] == x]),
                              askedOnceMore=v["asked"], unsure=v["unsure"], linesBlamed=v["linesStrong"]) for x, v in by_set.items()},
               sources=dict(collections.Counter(clips[r["id"]]["source"] for r in rows)), seconds=round(seconds, 1), words=n,
               slip=count["slip"], unsure=count["unsure"], missing=count["missing"],
               falseAlarm=rate(count["slip"], n), falseAlarm95=by_group(groups), falseAlarm95Wilson=wilson(count["slip"], n),
               blamed=proof("strong"), askedOnceMore=proof("asked"),
               linesBlamed=dict(count=(k := sum(s["linesStrong"] for s in speakers.values())), rate=rate(k, len(rows)), ci95=by_group([(s["linesStrong"], s["clips"]) for s in speakers.values()])),
               tunedOn=any(s["tuned_on"] for s in speakers.values()),
               unsureRate=rate(count["unsure"], n), unsure95=by_group([(s["unsure"], s["words"]) for s in speakers.values()]),
               clipsWithFalseAlarm95=by_group([(s["blamed"], s["clips"]) for s in speakers.values()]), missingRate=rate(count["missing"], n),
               clipsWithFalseAlarm=bad_clips, clipsWithFalseAlarmRate=rate(bad_clips, len(rows)),
               falseAlarmBySex={k or "not given": v for k, v in sexes.items()}, byKind=dict(kinds.most_common()),
               wholeLineOnly=dict(slip=line_only["slip"], unsure=line_only["unsure"], missing=line_only["missing"], falseAlarm=rate(line_only["slip"], n)),
               plainTextMismatch=rate(plain, n), listens=sum(len(r["heard"]) for r in rows),
               perSpeaker={k: v for k, v in sorted(speakers.items())} if has_ids else None)
    return out, wrong


if __name__ == "__main__":
    import sys
    for l in sys.argv[1:]:
        o, wrong = right(l)
        print(json.dumps({k: v for k, v in o.items() if k != "perSpeaker"}, ensure_ascii=False))
        for w in wrong:
            print(w["clip"], w["meant"], "->", w["heard"], w["kind"], "| line:", w["wholeLine"], "| closer:", w["closer"], "| meant:", w["line"])
