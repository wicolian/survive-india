"""Tries the crate on stored answers of real people (lab/human) and of planted slips (this bench). No calls, no money.

    python3 replay.py                 both numbers, side by side
    python3 replay.py --wrong         also print the false alarms of the half that rules are tuned on

Rules are tuned on one set of real people only: Kannada OpenSLR 79 (lab/human/answers/kn-IN.jsonl). The other sets of
lab/human are clean tests, so this program does not open them. The split in two halves by speaker is a check against
rules that fit one voice. It is not a clean test: the totals of both halves were seen while the rules were made.
"""
import argparse, hashlib, json, os
os.environ["BENCH_OFFLINE"] = "1"
import ear, measure, sarvam

TUNED_ON = ["kn-IN"]
HUMAN = os.path.join(ear.REPO, "lab", "human")


def held_out(name):
    return hashlib.sha256(name.encode()).digest()[0] % 2 == 1


def people(lang):
    clips = {c["id"]: c for c in json.load(open(os.path.join(HUMAN, "clips", f"{lang}.json")))["clips"]}
    for line in open(os.path.join(HUMAN, "answers", f"{lang}.jsonl")):
        a = json.loads(line)
        c = clips[a["id"]]
        # Only the listens that the ear asks for today. The store can hold more, from an older plan.
        plan, by, heard = ear.plan(c["text"], lang), {h["id"]: h for h in a["heard"]}, []
        while probes := ear.ask(op="next", plan=plan, heard=heard):
            if any(p["id"] not in by for p in probes):
                raise SystemExit(f"{c['id']}: the store does not have a listen that the ear asks for")
            heard += [by[p["id"]] for p in probes]
        yield held_out(c.get("speaker") or c["id"]), c, heard, ear.ask(op="report", plan=plan, heard=heard)["words"]


def count(name, rows):
    ws = [w for _, _, _, r in rows for w in r]
    lines = sum(any(w["verdict"] == "slip" for w in r) for _, _, _, r in rows)
    n = lambda v: sum(w["verdict"] == v for w in ws)
    print(f"  {name:10} {len(rows):4} lines {len(ws):5} words | false alarms {n('slip'):3} = {100 * n('slip') / max(1, len(ws)):4.1f}% of words, "
          f"{100 * lines / max(1, len(rows)):4.1f}% of lines | {sum(len(h) for _, _, h, _ in rows) / max(1, len(rows)):.1f} listens a line | unsure {100 * n('unsure') / max(1, len(ws)):4.1f}%  missing {100 * n('missing') / max(1, len(ws)):4.1f}%")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--wrong", action="store_true")
    ap.add_argument("--misses", action="store_true")
    o = ap.parse_args()
    for lang in TUNED_ON:
        rows = list(people(lang))
        print(lang, "real people, correct speech")
        count("tune", [r for r in rows if not r[0]])
        count("other half", [r for r in rows if r[0]])
        if o.wrong:
            for out, c, heard, r in rows:
                for i, w in enumerate(r):
                    if w["verdict"] == "slip" and not out:
                        own = [h["text"] for h in heard if h["id"] in (i, i + 1, 101 + i, 201 + i) and h["id"]]
                        print("   ", w["meant"], "->", w["heard"], w["slip"]["kind"], "| rival" if w["slip"]["rival"] else "|", " / ".join(own), "| line:", heard[0]["text"])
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
