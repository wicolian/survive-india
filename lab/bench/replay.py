"""Tries the crate on stored answers of real people (lab/human) and of planted slips (this bench). No calls, no money.

    python3 replay.py                 both numbers, side by side
    python3 replay.py --fill          first ask for the listens that a new plan needs and the store lacks (this costs money)
    python3 replay.py --wrong         also print the false alarms of the half that rules are tuned on

Rules are tuned on one set of real people only: Kannada OpenSLR 79 (lab/human/answers/kn-IN.jsonl). Tamil OpenSLR 65 was
looked at too before that was the rule, so it is no clean test either: `--tamil` counts it. The other sets of lab/human are
clean tests, so this program does not open them. The split in two halves by speaker is a check against
rules that fit one voice. It is not a clean test: the totals of both halves were seen while the rules were made.
"""
import argparse, concurrent.futures as cf, hashlib, json, os, sys
os.environ["BENCH_OFFLINE"] = "1"
import ear, measure, sarvam
from explore import cut

TUNED_ON = ["kn-IN"]
HUMAN = os.path.join(ear.REPO, "lab", "human")


def held_out(name):
    return hashlib.sha256(name.encode()).digest()[0] % 2 == 1


def sound(clip):
    """The recording. lab/human knows where it is and how to fetch it."""
    if HUMAN not in sys.path:
        sys.path.append(HUMAN)
    import client, corpora
    return client.read_wav(corpora.path_of(clip))


def listen_again(clip, by, lang):
    """Only the listens that the ear asks for today. The store can hold more, from an older plan. A listen that the
    store lacks comes from the cache of the bench."""
    plan, heard = ear.plan(clip["text"], lang), []
    while probes := ear.ask(op="next", plan=plan, heard=heard):
        for p in probes:
            if p["id"] not in by:
                by[p["id"]] = ear.heard(p["id"], sarvam.listen(cut(sound(clip), *p["span"]), lang, p["mode"], p["keyterms"], p["times"]))
        heard += [by[p["id"]] for p in probes]
    return heard, ear.ask(op="report", plan=plan, heard=heard)["words"]


def people(lang):
    clips = {c["id"]: c for c in json.load(open(os.path.join(HUMAN, "clips", f"{lang}.json")))["clips"]}
    stored = [json.loads(line) for line in open(os.path.join(HUMAN, "answers", f"{lang}.jsonl"))]
    with cf.ThreadPoolExecutor(12) as ex:
        done = ex.map(lambda a: listen_again(clips[a["id"]], {h["id"]: h for h in a["heard"]}, lang), stored)
        for a, (heard, words) in zip(stored, done):
            c = clips[a["id"]]
            yield held_out(c.get("speaker") or c["id"]), c, heard, words


def count(name, rows):
    ws = [w for _, _, _, r in rows for w in r]
    lines = sum(any(w["verdict"] == "slip" for w in r) for _, _, _, r in rows)
    n = lambda v: sum(w["verdict"] == v for w in ws)
    kind = lambda k: sum(w["verdict"] == "slip" and w.get("proof") == k for w in ws)
    print(f"  {name:10} {len(rows):4} lines {len(ws):5} words | false alarms {n('slip'):3} = {100 * n('slip') / max(1, len(ws)):4.1f}% of words ({kind('together')} together, {kind('alone')} alone), "
          f"{100 * lines / max(1, len(rows)):4.1f}% of lines | {sum(len(h) for _, _, h, _ in rows) / max(1, len(rows)):.1f} listens a line | unsure {100 * n('unsure') / max(1, len(ws)):4.1f}%  missing {100 * n('missing') / max(1, len(ws)):4.1f}%")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--wrong", action="store_true")
    ap.add_argument("--misses", action="store_true")
    ap.add_argument("--fill", action="store_true")
    ap.add_argument("--tamil", action="store_true")
    o = ap.parse_args()
    for lang in TUNED_ON + ["ta-IN"] * o.tamil:
        if o.fill:
            del os.environ["BENCH_OFFLINE"]
        rows = list(people(lang))
        os.environ["BENCH_OFFLINE"] = "1"
        print(lang, "real people, correct speech")
        count("tune", [r for r in rows if not r[0]])
        count("other half", [r for r in rows if r[0]])
        if o.wrong:
            for out, c, heard, r in rows:
                for i, w in enumerate(r):
                    if w["verdict"] == "slip" and not out:
                        own = [h["text"] for h in heard if h["id"] in (i, i + 1, 101 + i, 201 + i, 301 + i) and h["id"]]
                        print("   ", w["meant"], "->", w["heard"], w["slip"]["kind"], w.get("proof"), "| rival" if w["slip"]["rival"] else "|", " / ".join(own), "| line:", heard[0]["text"])
    # Planted slips of the bench whose listens are all in the cache.
    print("planted slips in computer voices, from the cache")
    for lang in measure.NAMES:
        rows = []
        for voices, pairs in ((2, 5), (0, 15)):
            for c in measure.clips(lang, pairs, voices):
                try:
                    rows.append(measure.run(c))
                except RuntimeError:
                    pass
        if rows:
            s = measure.summary(rows)
            print(f"  {lang} {s['spoken']:3} spoken | caught {100 * (s['caughtByEar'] or 0):3.0f}%  unsure {100 * (s['unsureOnSlips'] or 0):3.0f}%  line alone {100 * (s['caughtByLine'] or 0):3.0f}% "
                  f"| {s['wordsSaidRight']} right words, false alarms {100 * (s['falseAlarmsByEar'] or 0):.1f}%")
            if o.misses:
                for c in rows:
                    if c["slip"] and c["spoken"] and c["report"][c["word"]]["verdict"] != "slip":
                        print("    miss", c["voice"][:12], c["meant"], "said", c["said"], c["report"][c["word"]]["verdict"], c["report"][c["word"]]["heard"])


if __name__ == "__main__":
    main()
