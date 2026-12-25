"""Writes README-TABLE.md and one-slip.json from the results of ../human and ../compare. No key, no sound, no network.

    lab/human/build_ear.sh $(cat lab/human/EAR_VERSION) && python3 lab/proof/make.py
"""
import json, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(os.path.dirname(HERE), x) for x in ("human", "compare")]
import client, strict  # noqa: E402


def load(*path):
    with open(os.path.join(os.path.dirname(HERE), *path)) as f:
        return json.load(f)


def pc(k, n, digits=0):
    return f"{100 * k / n:.{digits}f}%"


def span(ci):
    return f"{100 * ci[0]:.1f}% to {100 * ci[1]:.1f}%"


def one_slip():
    """The first clip, in the order of the set, where plain Saaras wrote the right word and the ear named the planted one."""
    about = {s["id"]: s for s in load("strict-ear", "set.json")}
    with open(os.path.join(os.path.dirname(HERE), "compare", "answers", "day1-kn-IN.jsonl")) as f:
        rows = [json.loads(x) for x in f]
    found = []
    for r in rows:
        s, voice, kind = r["id"].split("_")
        if kind != "bad":
            continue
        s = about[s]
        plain, full = (strict.report(s["ok"], "kn-IN", h)["words"][s["word"]] for h in (r["heard"][:1], r["heard"]))
        said = strict.words(s["bad"], "kn-IN")[s["word"]]
        if plain["verdict"] == "ok" and full["verdict"] == "slip" and full["heard"] == said:
            found.append(dict(clip=r["id"], lang="kn-IN", meantLine=s["ok"], spokenLine=s["bad"], meantWord=full["meant"], spokenWord=said, words=s["note"],
                              plainSaaras=r["heard"][0]["text"], strictEarHeard=full["heard"], slipKind=full["slip"]["kind"],
                              everyListen=[dict(id=h["id"], text=h["text"]) for h in r["heard"]]))
    return found


def main():
    human, compare = load("human", "report.json"), load("compare", "report.json")
    assert human["ear"] == compare["ear"] == strict.VERSION, "make both reports with the same ear first"
    ear, clean = strict.VERSION, human["falseAlarms"]["kn-clean"]
    d, s = compare["total"]["day1"], human["plantedSlips"]["kn"]
    n1, fix1, got1 = d["ear"]["slips"], d["saaras"].get("fixed", 0), d["ear"].get("caught", 0)
    n2, fix2, got2, tell, vowel = s["all"]["splices"], s["all"]["plainFixed"], s["all"]["caught"], s["told"], s["oneWord"]["splices"]
    letters = round(clean["plainTextMismatch"] * clean["words"])
    out = f"""| Kannada, 25 December 2026 | Plain Saaras, whole line | Strict ear, commit `{ear}` |
|---|---|---|
| {n1} planted slips, computer voices | wrote the **correct** word for {fix1} ({pc(fix1, n1)}): the learner never hears about the slip | caught **{got1}** ({pc(got1, n1)}) |
| {n2} planted slips, spliced into real voices | wrote the **correct** word for {fix2} ({pc(fix2, n2)}) | caught **{got2}** ({pc(got2, n2)}). In {vowel} of the {n2} only the length of the last vowel is wrong, and the ear forgives that by rule. Of the other {tell['splices']} it caught {tell['caught']} |
| {clean['words']} words that real people said right | {letters} ({pc(letters, clean['words'], 1)}) differ from the line, letter by letter | called {clean['slip']} wrong: **{pc(clean['slip'], clean['words'], 1)}** (95% interval {span(clean['falseAlarm95'])}). Not sure: {pc(clean['unsure'], clean['words'], 1)}, and then it blames nobody |
| {clean['clips']} lines that real people said right | | {clean['clipsWithFalseAlarm']} lines with a false alarm: **{pc(clean['clipsWithFalseAlarm'], clean['clips'], 1)}** ({span(clean['clipsWithFalseAlarm95'])}) |

**The limit:** one language, Kannada, and {clean['speakers']} people who read {clean['words']} words aloud in a quiet room ([IISc-MILE, OpenSLR 126](https://www.openslr.org/126/), CC BY 2.0). Nobody tuned the ear on them.
The planted slips are computer voices and spliced clips, not learners. The 24 computer voice slips are the first set of the project. The builder of the ear knew them, and 5 of their 8 word pairs stand in the ear's own list of near words. No learner, phone or street was tested, and no native speaker has checked the words.

Repeat the table: `lab/human/build_ear.sh {ear} && python3 lab/proof/make.py`. Repeat the test from the sound: "Run it again" in `lab/human/REPORT.md`.
"""
    client.write(os.path.join(HERE, "README-TABLE.md"), out.encode())
    found = one_slip()
    v = dict(found[0], ear=ear, plain="saaras:v4, whole line, mode transcribe", voice="Computer voice (Sarvam Bulbul), not a learner. The slip was planted.", source="lab/strict-ear/set.json",
             choice=f"The first of {len(found)} such clips in the order of the set.", checkedByNativeSpeaker=False)
    client.write(os.path.join(HERE, "one-slip.json"), (json.dumps(v, ensure_ascii=False, indent=1) + "\n").encode())
    print(out)
    print(json.dumps(v, ensure_ascii=False))


if __name__ == "__main__":
    main()
