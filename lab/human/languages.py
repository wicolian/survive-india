"""Writes languages.json from report.json: how good the ear is in each of the 10 languages, and how strict the game may be there.

    python3 languages.py        no key, no sound, no network. report.py runs it at the end too.

`state` is "strict" only when the clean test on real people has enough right words from enough people, and few of them were blamed
at once. All other languages are "gentle": there a slip is a question first. The product reads this file. Never change it by hand.
"""
import json, os
import client, corpora

HERE = os.path.dirname(os.path.abspath(__file__))
RULE = dict(rightWords=500, people=20, blamedAtOnce=0.02)
NOTE = ("Real people who read lines aloud. Nobody tuned the ear on them. The planted slips are spliced clips, not learners. "
        "No native speaker has checked the words. A rate is a part of 1, and ci95 is its 95% range. The rule looks at the rate only, not at the range.")


def entry(lang, report, sets):
    clean = next((report["falseAlarms"][k] for k in (f"{lang}-clean", lang) if k in report["falseAlarms"] and not report["falseAlarms"][k]["tunedOn"]), None)
    slips = report["plantedSlips"].get(lang)
    out = dict(name=corpora.NAMES[lang], state="gentle", measured=bool(clean), why="No test on real people yet", clean=None, slips=None)
    if clean:
        short = [w for w, bad in ((f"{clean['words']} right words, the rule asks for {RULE['rightWords']}", clean["words"] < RULE["rightWords"]),
                                  (f"{clean['speakers'] or 'no'} people with a name in the set, the rule asks for {RULE['people']}", (clean["speakers"] or 0) < RULE["people"]),
                                  (f"{100 * clean['blamed']['rate']:.1f}% of the right words blamed at once, the rule allows {100 * RULE['blamedAtOnce']:.1f}%",
                                   clean["blamed"]["count"] > RULE["blamedAtOnce"] * clean["words"])) if bad]
        out.update(state="gentle" if short else "strict", why="; ".join(short) or "The clean test passes the rule. The rule looks at the rate only: the top of its 95% range is "
                   + f"{100 * clean['blamed']['ci95'][1]:.1f}%")
        out["clean"] = dict(sets=[dict(id=s, name=sets[s]["name"], licence=sets[s]["licence"], link=sets[s]["link"], lines=n) for s, n in clean["sources"].items()],
                            people=clean["speakers"], linesWithNoName=clean.get("noName", 0), lines=clean["clips"], rightWords=clean["words"],
                            blamedAtOnce=clean["blamed"], askedOnceMore=clean["askedOnceMore"],
                            notSure=dict(count=clean["unsure"], rate=clean["unsureRate"]), linesBlamedAtOnce=clean["linesBlamed"])
    if slips:
        s = slips["all"]
        out["slips"] = dict(kind="spliced clips, not learners", planted=s["splices"], people=s["speakers"], caughtAtOnce=s["caught"] - s["askedOnceMore"],
                            askedOnceMore=s["askedOnceMore"], caughtOrAsked=dict(count=s["caught"], rate=s["caughtRate"], ci95=s["caught95"]),
                            notSure=s["unsure"], missed=s["passed"] + s["missing"], plainSaarasWroteTheRightWord=s["plainFixed"],
                            earWasTunedOnThesePeople=report["falseAlarms"].get(lang, {}).get("tunedOn", False))
    return out


def main():
    with open(os.path.join(HERE, "report.json")) as f:
        report = json.load(f)
    with open(os.path.join(HERE, "sets.json")) as f:
        sets = json.load(f)
    langs = {corpora.CODES[l]: entry(l, report, sets) for l in corpora.CODES}
    client.write(os.path.join(HERE, "languages.json"), (json.dumps(dict(ear=report["ear"], model=report["model"], date=report["date"], rule=RULE, note=NOTE, languages=langs),
                                                                   ensure_ascii=False, indent=1) + "\n").encode())
    for code, v in langs.items():
        print(code, v["state"], "|", v["why"])


if __name__ == "__main__":
    main()
