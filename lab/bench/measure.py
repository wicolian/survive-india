"""The bench: runs the ear as it ships, on real speech-to-text, and writes the numbers down.

    python3 measure.py                 all languages with a pair file
    python3 measure.py kn-IN hi-IN     some of them
    python3 measure.py --write         also write report.json and the tables of REPORT.md

Every answer is cached, so a second run is free and takes seconds. See README.md for the method.
"""
import argparse, concurrent.futures as cf, datetime, glob, json, os, subprocess
import numpy as np
import ear, sarvam
from explore import cut, slow
from voices import VOICES

RATE = sarvam.RATE
CALLS = cf.ThreadPoolExecutor(48)
# The first pairs of these files were used by tune.py to choose the recipe.
TUNED = {"kn-IN": 14, "hi-IN": 5, "ta-IN": 5}
NAMES = {"kn-IN": "Kannada", "hi-IN": "Hindi", "ta-IN": "Tamil", "te-IN": "Telugu", "ml-IN": "Malayalam", "mr-IN": "Marathi",
         "bn-IN": "Bengali", "gu-IN": "Gujarati", "pa-IN": "Punjabi", "od-IN": "Odia"}


def the_ear(x, line, lang):
    """The loop that the edge runs: plan, listen, report. Gives the report, the answers and the number of listens."""
    plan = ear.plan(line, lang)
    heard, rounds = [], 0
    while True:
        probes = ear.ask(op="next", plan=plan, heard=heard)
        if not probes:
            return ear.ask(op="report", plan=plan, heard=heard), heard, len(heard), rounds
        rounds += 1
        assert rounds <= 3, "the ear asked for a fourth round"

        def one(p):
            y = x if p["span"] is None else cut(x, *p["span"])
            return ear.heard(p["id"], sarvam.listen(y, lang, p["mode"], p["keyterms"], p["times"]))
        heard += list(CALLS.map(one, probes))


def clips(lang, limit, voices, first=0):
    """Two clips for each word of a pair and each voice: the line said right, and with the near word in it.
    voices=0: one voice for each word, the four voices of the language in turn."""
    pairs = json.load(open(os.path.join(ear.REPO, "content", "pairs", f"{lang}.json")))["pairs"][first:limit]
    for k, p in enumerate(pairs, first):
        for d, (meant, said, line) in enumerate(((p["a"], p["b"], p.get("aCarrier")), (p["b"], p["a"], p.get("bCarrier")))):
            words = (line or "").split()
            at = next((i for i, w in enumerate(words) if w.strip(".,?!।") == meant), None)
            if at is None:
                continue
            planted = " ".join(words[:at] + [said] + words[at + 1:])
            for v in VOICES[lang][:voices] if voices else [VOICES[lang][(2 * k + d + k // 2) % 4]]:
                yield dict(pair=k, lang=lang, line=line, text=line, word=at, meant=meant, said=said, kind=p["kind"], ask=p.get("ear") is True, voice=v, slip=False)
                yield dict(pair=k, lang=lang, line=line, text=planted, word=at, meant=meant, said=said, kind=p["kind"], ask=p.get("ear") is True, voice=v, slip=True)


def really_spoken(x, c, w):
    """Did the voice say the planted word? Five separate listens to the word: one that writes it is enough."""
    if w["end"] <= w["start"]:
        return False
    s, e = w["start"], w["end"]
    part = lambda a, b: x[max(0, int(a * RATE)): int(b * RATE)]
    ways = [(cut(x, s - 0.06, e + 0.06), "verbatim"), (cut(x, s - 0.06, e + 0.06), "transcribe"), (cut(x, s - 0.12, e + 0.12), "verbatim"),
            (cut(x, s, e), "verbatim"), (cut(slow(part(s - 0.06, e + 0.06), 0.8), 0, 99), "verbatim")]
    for a in CALLS.map(lambda j: sarvam.listen(j[0], c["lang"], j[1]), ways):
        h = ear.hear(c["said"], a["text"], c["lang"])
        if h and h["same"]:
            return True
    return False


def run(c):
    x = sarvam.speak(c["text"], c["lang"], c["voice"])
    r, heard, listens, rounds = the_ear(x, c["line"], c["lang"])
    # What a tutor sees that reads the whole-line transcript: the same report, from the first listen only.
    line_only = ear.ask(op="report", plan=ear.plan(c["line"], c["lang"]), heard=heard[:1])
    c.update(report=r["words"], heard=heard, line_words=line_only["words"], listens=listens, rounds=rounds, seconds=len(x) / RATE)
    if c["slip"]:
        w = r["words"][c["word"]]
        spoken = w["verdict"] == "slip" and ear.ask(op="compare", meant=c["said"], heard=w["heard"], lang=c["lang"])["same"]
        c["spoken"] = spoken or really_spoken(x, c, w)
    return c


def ear_commit():
    """The last commit that changed the ear. Build EAR_BIN from it before you write the report."""
    return subprocess.run(["git", "log", "-1", "--format=%h", "--", "crates/ear/src"], cwd=ear.REPO, capture_output=True, text=True, check=True).stdout.strip()


def rate(part, whole):
    return round(part / whole, 4) if whole else None


def summary(rows, lang=None):
    slips = [c for c in rows if c["slip"]]
    spoken = [c for c in slips if c["spoken"]]
    at = lambda c, k="report": c[k][c["word"]]["verdict"]
    # Every word was said right, except the planted one.
    said_right = lambda k: [w for c in rows for i, w in enumerate(c[k]) if not (c["slip"] and i == c["word"])]
    right, right_line = said_right("report"), said_right("line_words")
    share = lambda ws, v: rate(sum(w["verdict"] == v for w in ws), len(ws))
    out = dict(lang=lang, name=NAMES.get(lang)) if lang else {}
    out.update(
        pairs=len({frozenset((c["meant"], c["said"])) for c in rows}), voices=len({(c["lang"], c["voice"]) for c in rows}),
        planted=len(slips), dropped=len(slips) - len(spoken), spoken=len(spoken),
        caughtByLine=rate(sum(at(c, "line_words") == "slip" for c in spoken), len(spoken)),
        caughtByEar=rate(sum(at(c) == "slip" for c in spoken), len(spoken)),
        unsureOnSlips=rate(sum(at(c) == "unsure" for c in spoken), len(spoken)),
        spokenInGame=sum(c["ask"] for c in spoken),
        caughtInGame=rate(sum(at(c) == "slip" for c in spoken if c["ask"]), sum(c["ask"] for c in spoken)),
        wordsSaidRight=len(right), falseAlarmsByLine=share(right_line, "slip"), falseAlarmsByEar=share(right, "slip"),
        unsureOnRight=share(right, "unsure"), missingOnRight=share(right, "missing"),
        listensPerLine=round(float(np.mean([c["listens"] for c in rows])), 1) if rows else None,
    )
    return out


def table(head, lines):
    return ["| " + " | ".join(head) + " |", "|" + "---|" * len(head)] + ["| " + " | ".join(map(str, l)) + " |" for l in lines]


def write_tables(rows, per, report):
    """Puts the numbers in REPORT.md, between the two marks. The words around them are written by hand."""
    pc = lambda x: "none" if x is None else f"{100 * x:.1f}%"
    of = lambda x, n: "none" if x is None else f"{round(x * n)} of {n} ({100 * x:.0f}%)"
    line = lambda p, name: [name, p["pairs"], p["spoken"], p["dropped"], of(p["caughtByLine"], p["spoken"]), of(p["caughtByEar"], p["spoken"]),
                            pc(p["unsureOnSlips"]), of(p["caughtInGame"], p["spokenInGame"]), p["wordsSaidRight"], pc(p["falseAlarmsByLine"]), pc(p["falseAlarmsByEar"]), pc(p["unsureOnRight"]), p["listensPerLine"]]
    head = ["Language", "Pairs", "Slips spoken", "Dropped", "Whole line shows it", "Strict ear catches it", "Not sure", "Caught, pairs in the game", "Words said right",
            "False alarms, line", "False alarms, ear", "Not sure", "Listens a line"]
    out = [f"Run on {report['made']}. Speech to text `{report['speechToText']}`, voices `{report['voicesFrom']}`, ear at commit `{report['ear']}`.", ""]
    out += table(head, [line(p, p["name"]) for p in per] + [line(report["all"], "**All**")])
    unseen = [c for c in rows if c["pair"] >= TUNED.get(c["lang"], 0)]
    u = summary(unseen)
    out += ["", f"On the pairs that were not used to choose the recipe: {of(u['caughtByEar'], u['spoken'])} caught, "
            f"{of(u['caughtByLine'], u['spoken'])} by the whole line, {pc(u['falseAlarmsByEar'])} false alarms on {u['wordsSaidRight']} words.", ""]
    kinds = {}
    for c in rows:
        if c["slip"] and c["spoken"]:
            kinds.setdefault(c["kind"], []).append(c)
    share = lambda cs, k: f"{sum(c[k][c['word']]['verdict'] == 'slip' for c in cs)} of {len(cs)}"
    out += table(["Kind of slip", "Whole line shows it", "Strict ear catches it"],
                 [[k, share(cs, "line_words"), share(cs, "report")] for k, cs in sorted(kinds.items(), key=lambda kv: -len(kv[1]))])
    path = os.path.join(sarvam.HERE, "REPORT.md")
    a, b = "<!-- numbers: made by measure.py -->", "<!-- end of numbers -->"
    text = open(path).read() if os.path.exists(path) else f"{a}\n{b}\n"
    before, rest = text.split(a, 1)
    with open(path, "w") as f:
        f.write(before + a + "\n" + "\n".join(out) + "\n" + b + rest.split(b, 1)[1])


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("langs", nargs="*")
    ap.add_argument("--pairs", type=int, default=99)
    ap.add_argument("--voices", type=int, default=0, help="0: one voice for each word, four voices in turn")
    ap.add_argument("--unseen", action="store_true", help="leave out the pairs that tuned the recipe")
    ap.add_argument("--write", action="store_true")
    ap.add_argument("--wrong", action="store_true", help="print each false alarm and each miss")
    o = ap.parse_args()
    have = [os.path.basename(p)[:-5] for p in glob.glob(os.path.join(ear.REPO, "content", "pairs", "*-IN.json"))]
    langs = o.langs or [l for l in NAMES if l in have]
    jobs = [c for l in langs for c in clips(l, o.pairs, o.voices, TUNED.get(l, 0) if o.unseen else 0)]
    rows = []
    with cf.ThreadPoolExecutor(16) as ex:
        for f in cf.as_completed([ex.submit(run, c) for c in jobs]):
            try:
                rows.append(f.result())
            except (RuntimeError, sarvam.OutOfMoney) as e:
                print("left out:", str(e)[:200])
    per = [summary([c for c in rows if c["lang"] == l], l) for l in langs]
    keys = ["planted", "dropped", "spoken", "caughtByLine", "caughtByEar", "unsureOnSlips", "wordsSaidRight", "falseAlarmsByLine", "falseAlarmsByEar", "unsureOnRight", "missingOnRight", "listensPerLine"]
    print("lang", *keys)
    for p in per + [dict(summary(rows), lang="all")]:
        print(p["lang"], *(p[k] for k in keys))
    if o.wrong:
        for c in sorted(rows, key=lambda c: (c["lang"], c["line"], c["voice"], c["slip"])):
            for i, w in enumerate(c["report"]):
                if w["verdict"] == "slip" and not (c["slip"] and i == c["word"]):
                    print("FALSE", c["lang"], c["voice"][:12], w["meant"], "->", w["heard"], w["slip"]["kind"], "|", c["text"])
            if c["slip"] and c["spoken"] and c["report"][c["word"]]["verdict"] != "slip":
                print("MISS", c["lang"], c["voice"][:12], c["meant"], "said as", c["said"], c["report"][c["word"]]["verdict"], "|", c["text"])
    if o.write:
        report = dict(shape=1, made=datetime.date.today().isoformat(), speechToText="saaras:v4", voicesFrom="bulbul:v4-flash",
                      ear=ear_commit(), checkedByNativeSpeaker=False, languages=per, all=summary(rows))
        with open(os.path.join(sarvam.HERE, "report.json"), "w") as f:
            json.dump(report, f, ensure_ascii=False, indent=1)
            f.write("\n")
        write_tables(rows, per, report)
    print({k: (v["calls"], round(v["rupees"], 2)) for k, v in sarvam.bill().items()})


if __name__ == "__main__":
    main()
