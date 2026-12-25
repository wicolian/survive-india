"""Writes REPORT.md and report.json from answers/ and from ../human. No key, no sound, no network.

    ../human/build_ear.sh $(cat ../human/EAR_VERSION) && python3 report.py
"""
import collections, json, os
import eleven
import client, corpora, learners, listen, sample, stats, strict

HERE = os.path.dirname(os.path.abspath(__file__))
LISTENERS = dict(saaras="Saaras, whole line", scribe="ElevenLabs Scribe, whole line", ear="Strict ear")
TERMS = "scribeWithTerms"


def rows_of(name, lang):
    path = listen.file_of(name, lang)
    if not os.path.exists(path):
        return []
    with open(path) as f:
        return [json.loads(x) for x in f]


def heard_by(r):
    """The listens of each listener, in the shape that the ear judges."""
    out = {k: [strict.result(0, r[k])] for k in ("scribe", TERMS) if k in r}
    if r.get("heard"):
        out.update(saaras=r["heard"][:1], ear=r["heard"])
    return out


def real(lang):
    """Real people: the correct recordings of the clean set, then the spliced slips. Joined with the Saaras listens of ../human."""
    good = lang + "-clean" if lang + "-clean" in corpora.SETS else lang
    mine = {r["id"]: r["heard"] for r in stats.answers(good)}
    clips = {c["id"]: c for c in sample.load(good)} if mine else {}
    right = [dict(r, heard=mine[r["id"]], line=clips[r["id"]]["text"], slip=False) for r in rows_of("right", good) if r["id"] in mine]
    path, cut = os.path.join(stats.CLEAN, "splices", corpora.CODES[lang] + ".jsonl"), {}
    if os.path.exists(path):
        with open(path) as f:
            cut = {r["id"]: r for r in map(json.loads, f) if "dropped" not in r and r["check"] != "broken"}
    slips = [dict(r, heard=cut[r["id"]]["heard"], alone=cut[r["id"]]["alone"], line=cut[r["id"]]["line"], word=cut[r["id"]]["word"], said=cut[r["id"]]["said"], slip=True)
             for r in rows_of("splices", lang) if r["id"] in cut]
    return right, slips


def recorded():
    """The counts on real people from the last run, for a reader without the private answers. Only for the same ear."""
    path = os.path.join(HERE, "report.json")
    if os.path.exists(path):
        with open(path) as f:
            v = json.load(f)
        if v["ear"] == strict.VERSION:
            return v["languages"].get("real", {})
    return {}


def computer(name, lang):
    if name == "learners":
        about = {c["id"]: c for c in learners.load()[lang]}
    else:
        with open(os.path.join(os.path.dirname(HERE), "strict-ear", "set.json")) as f:
            lines = {s["id"]: s for s in json.load(f)}
        about = {f"{i}_{v}_{k}": dict(line=s["ok"], word=s["word"], slip=k == "bad", said=strict.words(s[k], "kn-IN")[s["word"]], accent="Bulbul") for i, s in lines.items() for v in "ABC" for k in ("ok", "bad")}
    rows = [dict(about[r["id"]], **r) for r in rows_of(name, lang)]
    return [r for r in rows if not r["slip"]], [r for r in rows if r["slip"]]


def count(right, slips, code):
    """For each listener: slips caught, slips fixed, false alarms. `proved`: some listen of either engine wrote the planted word."""
    out = {}
    names = sorted({k for r in right + slips for k in heard_by(r)})
    for r in slips:
        said = [h["text"] for hs in heard_by(r).values() for h in hs] + [r.get("alone", "")]
        meant = strict.words(r["line"], code)[r["word"]]
        r["proved"] = any(stats.wrote(t, meant, r["said"], code) == "said" for t in said if t)
    for k in names:
        c = collections.Counter()
        for r in slips:
            if k in heard_by(r):
                w = strict.report(r["line"], code, heard_by(r)[k])["words"][r["word"]]
                if k == "ear":
                    v = {"slip": "caught", "ok": "fixed"}.get(w["verdict"], "neither")
                else:  # a whole-line listener is judged by the letters that it wrote
                    v = {"shown": "caught"}.get(x := stats.plain_verdict(heard_by(r)[k][0]["text"], w["meant"], r["said"], w["verdict"], code), x)
                one = strict.compare(w["meant"], r["said"], code)["same"]
                for p in ["", *(["proved "] if r["proved"] else []), *([] if one else ["told "])]:
                    c[p + "slips"] += 1
                    c[p + v] += 1
                    c[p + "caught by rules"] += w["verdict"] == "slip"
                    c[p + "asked once more"] += stats.asks(w)
        for r in right:
            if k in heard_by(r):
                ws = strict.report(r["line"], code, heard_by(r)[k])["words"]
                vs = [w["verdict"] for w in ws]
                if k != "ear":
                    has = set(strict.words(heard_by(r)[k][0]["text"], code)) if heard_by(r)[k][0]["text"].strip() else set()
                    c["false by letters"] += sum(w["meant"] not in has for w in ws)
                c["words"] += len(vs)
                c["false"] += vs.count("slip")
                c["false, asked once more"] += sum(map(stats.asks, ws))
                c["clips"] += 1
                c["clips blamed"] += "slip" in vs
        out[k] = dict(c)
    return out


def add(parts):
    out = {}
    for p in parts:
        for k, c in p.items():
            out[k] = dict(collections.Counter(out.get(k, {})) + collections.Counter(c))
    return out


def pc(k, n):
    return f"{100 * k / n:.0f}% ({k} of {n})" if n else "not tested"


def small(k, n):
    return f"{100 * k / n:.1f}% ({k} of {n})" if n else "not tested"


def table(head, rows):
    return "\n".join(["| " + " | ".join(head) + " |", "|" + "---|" * len(head)] + ["| " + " | ".join(map(str, r)) + " |" for r in rows])


def lines_for(title, c, order=("saaras", "scribe", "ear"), pre=""):
    g = lambda k, x: c[k].get(x, 0)
    return [[title, LISTENERS.get(k, "Scribe, given the two near words"), pc(g(k, pre + "caught"), g(k, pre + "slips")) if k != "ear" else "does not use letters", pc(g(k, pre + "fixed"), g(k, pre + "slips")), small(g(k, "false by letters"), g(k, "words")) if k != "ear" else "does not use letters", pc(g(k, pre + "caught by rules"), g(k, pre + "slips")), small(g(k, "false"), g(k, "words"))]
            for k in order if k in c]


HEAD = ["Clips", "Listener", "Slips caught, by letters", "Slips fixed by the listener", "False alarms, by letters", "Slips caught, by the sound rules", "False alarms, by the sound rules"]


def main():
    sets = {"real": {}, "day1": {}, "learners": {}}
    accents = collections.defaultdict(list)
    old = recorded()
    for l, code in corpora.CODES.items():
        right, slips = real(l)
        if right or slips:
            sets["real"][l] = count(right, slips, code)
        elif l in old:
            print(l, "has no answers of real people on this machine: the recorded counts are used again")
            sets["real"][l] = old[l]
        for name in ("day1", "learners"):
            right, slips = computer(name, l)
            if right or slips:
                sets[name][l] = count(right, slips, code)
                if name == "learners":
                    for a in sorted({r["accent"] for r in right}):
                        accents[a].append(count([r for r in right if r["accent"] == a], [r for r in slips if r["accent"] == a], code))
    total = {k: add(v.values()) for k, v in sets.items() if v}
    use = eleven.used()
    if use["listens"]:
        client.write(os.path.join(HERE, "cost.json"), (json.dumps(dict(use, seconds=round(use["seconds"], 1))) + "\n").encode())
    else:
        with open(os.path.join(HERE, "cost.json")) as f:
            use = json.load(f)
    client.write(os.path.join(HERE, "report.json"), (json.dumps(dict(ear=strict.VERSION, saaras="saaras:v4", scribe=eleven.LISTENS, voices=eleven.SPEAKS, total=total, languages=sets,
                 accents={a: add(v) for a, v in accents.items()}), indent=1) + "\n").encode())
    name = dict(real="Real people. Slips are spliced clips, not learners", day1="Kannada, day 1. Bulbul voices, not learners", learners="ElevenLabs voices, not learners")
    out = [f"""# Three listeners, the same clips

Measured on 25 December 2026. Strict ear of commit `{strict.VERSION}`, Sarvam `saaras:v4`, ElevenLabs `{eleven.LISTENS}` (its newest model for recorded sound).
Nobody in these clips is a learner, and no native speaker has checked them.

- **Caught:** the listener shows that the wrong word was said. For a whole-line listener: its text does not hold the right word, but the planted word or a third word.
- **Fixed:** the listener writes the word that should be there, so the learner never knows. For the strict ear: it calls the word right.
- **False alarm:** a word that was said right is called a slip.
- What is left over: the listener wrote something far from both words, or the ear said "not sure".

**Two ways to judge, so compare inside one way.** *By letters*: does the text hold the exact word? This is what an app does that grades the written text. It catches more,
and it blames many people who said the word right, because one word has many good spellings. *By the sound rules* of `crates/ear`: spelling and the length of a last vowel are
forgiven. The strict ear works with these rules only, and it listens closer to each word.
"""]
    out.append(table(HEAD, [r for k in sets if k in total for r in lines_for(name[k], total[k])]))
    out.append("\nThe same, only the slips where at least one listen of either company wrote the planted word. This drops clips where the voice or the cut did not carry the slip.\nIt also drops slips that no listener could hear, so the numbers are higher.\n")
    out.append(table(HEAD[:4] + HEAD[5:6], [r[:4] + r[5:6] for k in sets if k in total for r in lines_for(name[k], total[k], pre="proved ")]))
    for k, title in (("real", "Real people, for each language (slips are spliced clips, not learners)"), ("learners", "ElevenLabs voices, for each language (computer voices, not learners)")):
        if sets[k]:
            out.append(f"\n## {title}\n")
            out.append(table(["Language"] + HEAD[1:], [r for l, c in sets[k].items() for r in lines_for(corpora.NAMES[l], c)]))
    if any("ear" in c for v in accents.values() for c in v):
        out.append("\n## Does the ear depend on the voice?\n\nThe accent is the one that ElevenLabs gives for the voice in English. Few clips for each, so read only large differences.\n")
        out.append(table(["Accent"] + HEAD[2:], [r[:1] + r[2:] for a in sorted(accents) for r in lines_for(a, add(accents[a]), ("ear",))]))
    if any(TERMS in total.get(k, {}) for k in ("day1", "learners")):
        out.append("""\n## Scribe with key terms

Scribe takes a list of words to listen for. We gave it both words of the near pair, without saying which one is right. This needs a list of the slips that can
happen, and it was not tested on the real recordings.\n""")
        out.append(table(HEAD, [r for k in ("day1", "learners") if k in total for r in lines_for(name[k], total[k], ("scribe", TERMS))]))
    with open(os.path.join(HERE, "notes.md")) as f:
        out.append("\n" + f.read().strip())
    out.append(f"\n## Cost\n\nElevenLabs: {use['listens']} listens, {use['seconds'] / 60:.0f} minutes of sound, {use['chars']} characters of speech. The Sarvam cost is in `../human/cost.json`, this test included.")
    client.write(os.path.join(HERE, "REPORT.md"), ("\n".join(out) + "\n").encode())
    print(table(HEAD, [r for k in sets if k in total for r in lines_for(k, total[k])]))


if __name__ == "__main__":
    main()
