"""One ride in each of the ten languages, two lines each: one is right, and one has a near word in it.

    python3 crates/edge/eval/languages.py --edge https://staging.example            # about 3 rupees
    python3 crates/edge/eval/languages.py --only gu-IN,pa-IN
    python3 crates/edge/eval/languages.py --edge http://127.0.0.1:8824 --mock       # clips that the mock can hear, costs nothing

The clips are files, spoken once by Bulbul, so a run is the same each time. They were picked because the ear catches them.
So this shows that each language works from the first request to the driver's answer. It does not measure the ear: lab/ does.
Gujarati: no clip was caught as a slip when they were picked. Its clip shows less: the ear must not call the near word right.
When the driver is puzzled and asks for the word, he waits, so the player carries on before the next line.
"""
import argparse, json, os, sys, time
from gentle import spoken
from play import bare, call, patient, read

# Ten rides at once fill the minute of listens, and then the ear asks less. A person is not that fast.
PAUSE = 9
CROWDED = "listens were lost: the street is full"
HERE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "languages")


def clip(row, part, mock):
    want = row[part]
    if mock:
        return spoken(want["line"].replace(want["meant"], want["heard"], 1) if part == "slip" else want["line"])
    with open(os.path.join(HERE, f"{row['lang']}-{part}.wav"), "rb") as f:
        return f.read()


def offered(out, text):
    return next((l["id"] for l in out["say"] if l["text"] == text), None)


def ride(edge, row, mock):
    """What is wrong, or None, and a few words about what happened."""
    s, body, _, _ = call(edge + "/api/start", body={"city": row["city"], "scene": row["scene"], "ui": "en-IN"})
    out = read(s, body)
    if s != 200:
        return f"no start: {s} {out}", ""
    seen = []
    for part in row["order"]:
        want = row[part]
        line = offered(out, want["line"])
        if not line and out.get("ask") and out.get("misheard"):
            s, body, _, _ = call(edge + "/api/carry-on", body={"session": out["session"]})
            out = read(s, body)
            if s != 200:
                return f"the player cannot carry on: {s} {out}", "; ".join(seen)
            seen.append("carries on")
            line = offered(out, want["line"])
        if not line:
            return f"the {part} line is not on offer any more: {want['line']}. Make its clip again", ""
        before = out["money"]
        s, body, _, ms = patient(edge + "/api/turn", {"session": out["session"], "line": line}, {"audio": clip(row, part, mock)})
        out = read(s, body)
        if s != 200:
            return f"the {part} line: {s} {out}", ""
        words = out["ear"]["words"]
        slips = [w for w in words if w["verdict"] == "slip"]
        ask = out.get("ask", {}).get("word")
        doubt = [f"{w['meantRoman']}: {w['verdict']} {w.get('heardRoman')} {w.get('proof', '')}".strip() for w in words if w["verdict"] != "ok"]
        seen.append(f"{part}: {', '.join(doubt) or 'all ok'}, lost {out['ear']['lost']}, {ms:.0f} ms")
        note = "; ".join(seen)
        if out["ear"]["lost"]:
            return CROWDED, note
        if not (out.get("npc") or {}).get("text"):
            return "the driver says nothing", note
        if part == "right" and (slips or ask):
            return "a right line got a slip", note
        if part == "slip" and want.get("only_unsure"):
            word = next(w for w in words if bare(w["meant"]) == want["meant"])
            if word["verdict"] == "ok":
                return f"{want['heard']} counts as {want['meant']}", note
        elif part == "slip":
            if [bare(w["meant"]) for w in slips] != [want["meant"]]:
                return f"no slip in {want['meant']}, the clip says {want['heard']}", note
            alone = slips[0]["proof"] == "alone"
            if out["ear"]["state"] == "gentle" and not alone:
                return "a gentle language blames at once", note
            if alone and bare(ask or "") != want["meant"]:
                return "a slip in the word alone must be a question", note
            # Without `misheard` the talk goes on next to the question, so the driver may name his price.
            if alone and out.get("misheard") and out["money"] != before:
                return "the driver is puzzled, so no price may move", note
    return None, "; ".join(seen)


def main():
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument("--edge", default="http://127.0.0.1:8820")
    a.add_argument("--mock", action="store_true")
    a.add_argument("--only", default="", help="language codes with a comma between them")
    a = a.parse_args()
    with open(os.path.join(HERE, "clips.json"), encoding="utf-8") as f:
        rows = [r for r in json.load(f) if not a.only or r["lang"] in a.only.split(",")]
    bad = 0
    for row in rows:
        for _ in range(3):
            wrong, note = ride(a.edge, row, a.mock)
            time.sleep(PAUSE)
            if wrong != CROWDED:
                break
        bad += wrong is not None
        print("ok  " if wrong is None else "FAIL", row["lang"], wrong or "", note, flush=True)
    print(f"{len(rows) - bad} of {len(rows)} languages, {call.rupees:.2f} rupees at Sarvam")
    return bad


if __name__ == "__main__":
    sys.exit(bool(main()))
