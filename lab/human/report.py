"""Writes REPORT.md, report.json, FINDINGS.md and charts/*.svg from answers/ and splices/. No key, no audio, no network.

    ./build_ear.sh $(cat EAR_VERSION) && python3 report.py
"""
import collections, hashlib, json, os
import client, corpora, languages, sample, splice, stats, strict

HERE = os.path.dirname(os.path.abspath(__file__))
BLUE, ORANGE, INK, SOFT, GRID, AXIS = "#257de0", "#f47230", "#191919", "#666666", "#e7e7e7", "#c2c2c2"
SPLICED = "These are spliced clips, not learners."


def pc(v, digits=1):
    return "" if v is None else f"{100 * v:.{digits}f}%"


def span(ci, digits=1):
    return "" if not ci else f"{100 * ci[0]:.{digits}f} to {100 * ci[1]:.{digits}f}"


def load(path):
    if not os.path.exists(path):
        return []
    with open(path) as f:
        return [json.loads(x) for x in f if x.strip()]


# ---- spliced slips

def splices(lang):
    """Counts for the planted slips of one language. Gives (numbers, rows with a verdict)."""
    code = corpora.CODES[lang]
    rows = load(os.path.join(stats.CLEAN, "splices", code + ".jsonl"))
    if not rows:
        return None, []
    good = [r for r in rows if "dropped" not in r]
    for r in good:
        w = strict.report(r["line"], code, r["heard"])["words"][r["word"]]
        first = strict.report(r["line"], code, r["heard"][:1])["words"][r["word"]]
        r.update(verdict=w["verdict"], asked=stats.asks(w), ear=w["heard"], plain=stats.plain_verdict(r["heard"][0]["text"], r["meant"], r["said"], first["verdict"], code),
                 check=splice.check_of(r["alone"], r["meant"], r["said"], code), oneWord=strict.compare(r["meant"], r["said"], code)["same"])
    used = [r for r in good if r["check"] != "broken"]

    def table(rs):
        n, ear, plain = len(rs), collections.Counter(r["verdict"] for r in rs), collections.Counter(r["plain"] for r in rs)
        by = collections.defaultdict(list)
        for r in rs:
            by[r["speaker"]].append(r)
        ci = lambda hit: stats.by_group([(sum(map(hit, v)), len(v)) for v in by.values()])
        return dict(splices=n, speakers=len(by), caught=ear["slip"], askedOnceMore=sum(r["asked"] for r in rs), unsure=ear["unsure"], missing=ear["missing"], passed=ear["ok"],
                    caughtRate=stats.rate(ear["slip"], n), caught95=ci(lambda r: r["verdict"] == "slip"),
                    passedRate=stats.rate(ear["ok"], n), plainFixed=plain["fixed"], plainFixedRate=stats.rate(plain["fixed"], n), plainShown=plain["shown"],
                    plainFixed95=ci(lambda r: r["plain"] == "fixed"))
    kinds = {k: table([r for r in used if r["kind"] == k]) for k in sorted({r["kind"] for r in used})}
    out = dict(made=len(rows), droppedBeforeListening=len(rows) - len(good), check=dict(collections.Counter(r["check"] for r in good)),
               all=table(used), heardAlone=table([r for r in used if r["check"] == "said"]),
               told=table([r for r in used if not r["oneWord"]]), oneWord=table([r for r in used if r["oneWord"]]),
               byKind={k: dict(splices=v["splices"], caught=v["caught"], plainFixed=v["plainFixed"]) for k, v in kinds.items()})
    return out, good


# ---- cost

def cost():
    """Seconds, calls and rupees from the ledger of this machine. cost.json keeps the sums, because the ledger is not in git."""
    path, rows = os.path.join(HERE, "cost.json"), client.ledger()
    if rows:
        by = collections.defaultdict(lambda: [0, 0.0, 0.0])
        for r in rows:
            for key in (r["lang"], r["lang"] + " " + (r["purpose"] or "other"), "all"):
                by[key][0] += 1
                by[key][1] += r["seconds"]
                by[key][2] += r["rupees"]
        v = {k: dict(calls=c, seconds=round(s, 1), rupees=round(r, 2)) for k, (c, s, r) in sorted(by.items())}
        client.write(path, (json.dumps(v, indent=1) + "\n").encode())
    with open(path) as f:
        return json.load(f)


# ---- charts: static SVG, light

def svg(name, title, sub, w, h, body):
    style = "<style>text{font-family:system-ui,-apple-system,'Segoe UI',sans-serif;font-size:13px;fill:%s}.s{fill:%s;font-size:12px}.t{font-size:16px;font-weight:600}</style>" % (INK, SOFT)
    out = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}" role="img" aria-label="{title}. {sub}">{style}'
           f'<rect width="{w}" height="{h}" fill="#ffffff"/><text class="t" x="20" y="30">{title}</text><text class="s" x="20" y="50">{sub}</text>{body}</svg>\n')
    client.write(os.path.join(HERE, "charts", name), out.encode())


def scale(x0, x1, top, step):
    grid = lambda y0, y1: "".join(
        f'<line x1="{x0 + (x1 - x0) * v / top:.1f}" x2="{x0 + (x1 - x0) * v / top:.1f}" y1="{y0}" y2="{y1}" stroke="{AXIS if v == 0 else GRID}"/>'
        f'<text class="s" x="{x0 + (x1 - x0) * v / top:.1f}" y="{y1 + 18}" text-anchor="middle">{v}%</text>' for v in range(0, top + 1, step))
    return grid, lambda v: x0 + (x1 - x0) * 100 * v / top


def chart_false(rows, ear):
    top = max(10, 5 * (int(100 * max(r["falseAlarm95"][1] for _, r in rows) / 5) + 1))
    y0, h = 74, 32
    grid, at = scale(120, 560, top, 5 if top <= 30 else 10)
    body = grid(y0, y0 + h * len(rows))
    for i, (l, r) in enumerate(rows):
        y, ci = y0 + h * i + h / 2, r["falseAlarm95"]
        body += (f'<text x="108" y="{y + 4.5}" text-anchor="end">{name_of(l)}</text>'
                 f'<line x1="{at(ci[0]):.1f}" x2="{at(ci[1]):.1f}" y1="{y}" y2="{y}" stroke="{BLUE}" stroke-width="2" stroke-linecap="round"/>'
                 f'<circle cx="{at(r["falseAlarm"]):.1f}" cy="{y}" r="6" fill="{BLUE}" stroke="#ffffff" stroke-width="2"/>'
                 f'<text x="640" y="{y + 4.5}" text-anchor="end">{pc(r["falseAlarm"])}</text>')
    svg("false-alarms.svg", "Words said right that the ear called a slip", f"Real people, none of them used to tune the ear. Share of words, line = 95% interval. Ear {ear}.", 660, y0 + h * len(rows) + 36, body)


def chart_slips(rows, ear):
    y0, h = 96, 46
    grid, at = scale(120, 560, 100, 25)
    body = grid(y0, y0 + h * len(rows))
    for i, (x, color, name) in enumerate(((120, BLUE, "Caught by the ear"), (270, ORANGE, "Repaired by the plain transcript"))):
        body += f'<rect x="{x}" y="66" width="12" height="12" rx="3" fill="{color}"/><text class="s" x="{x + 18}" y="76">{name}</text>'
    for i, (l, s) in enumerate(rows):
        y, t = y0 + h * i, s["all"]
        body += f'<text x="108" y="{y + h / 2 + 4.5}" text-anchor="end">{corpora.NAMES[l]}</text>'
        for k, (v, color) in enumerate(((t["caughtRate"], BLUE), (t["plainFixedRate"], ORANGE))):
            x1, y1, b = at(v), y + 8 + 16 * k, 14
            r = min(4, (x1 - 120) / 2)
            if v:
                body += f'<path d="M120 {y1}H{x1 - r:.1f}Q{x1:.1f} {y1} {x1:.1f} {y1 + r}V{y1 + b - r}Q{x1:.1f} {y1 + b} {x1 - r:.1f} {y1 + b}H120Z" fill="{color}"/>'
            body += f'<text class="s" x="{x1 + 6:.1f}" y="{y1 + 11.5}">{pc(v, 0)}</text>'
    svg("planted-slips.svg", "Planted slips: caught by the ear, repaired by the plain transcript",
        f"{SPLICED} Share of splices. Ear {ear}.", 660, y0 + h * len(rows) + 36, body)


# ---- text

def table(head, rows):
    return "\n".join(["| " + " | ".join(head) + " |", "|" + "---|" * len(head)] + ["| " + " | ".join(str(c) for c in r) + " |" for r in rows])


def name_of(l):
    return corpora.NAMES[l.split("-")[0]]


def each_line(l, r, money):
    """Calls and rupees for one line, from the calls of this test."""
    m = money.get(f"{corpora.code_of(l)} {'clean' if l in corpora.SETS else 'right'}")
    calls = r["listens"] / r["clips"]
    return [f"{calls:.1f}", f"{calls * m['rupees'] / m['calls']:.2f}" if m else ""]


def false_table(rows, money):
    return table(["Language", "Lines", "People", "Women / men / not given", "Words", "Words called a slip", "95% interval", "Of these: blamed", "Of these: asked once more", "Not sure", "95% interval", "Lines with a false alarm", "95% interval", "Listens for a line", "Rupees for a line"],
                 [[name_of(l), r["clips"], (str(r["speakers"] or "not given") + (f" and {r['noName']} lines with no name" if r.get("noName") else "")), " / ".join(str(r["clipsBySex"].get(k, 0)) for k in ("female", "male", "not given")), r["words"],
                   f"**{pc(r['falseAlarm'])}** ({r['slip']})", span(r["falseAlarm95"]), r["blamed"]["count"], r["askedOnceMore"]["count"], pc(r["unsureRate"]), span(r["unsure95"]), f"{pc(r['clipsWithFalseAlarmRate'])} ({r['clipsWithFalseAlarm']})",
                   span(r["clipsWithFalseAlarm95"]), *each_line(l, r, money)] for l, r in rows])


def set_text(right):
    """The languages whose test mixes two sets, set by set: the sets differ in the room, the microphone and how far the text was checked."""
    mixed = [(l, r) for l, r in right.items() if len(r.get("bySet") or {}) > 1]
    if not mixed:
        return ""
    with open(os.path.join(HERE, "sets.json")) as f:
        about = json.load(f)
    return "\n**Languages that mix two sets, set by set:**\n\n" + table(
        ["Language", "Set", "Lines", "Words", "Blamed at once", "95% interval", "Asked once more", "Not sure", "Lines with a blame"],
        [[name_of(l), about[x]["name"], v["lines"], v["words"], f"**{pc(v['blamed'] / v['words'])}** ({v['blamed']})", span(v["blamed95"]), v["askedOnceMore"], v["unsure"], v["linesBlamed"]]
         for l, r in mixed for x, v in r["bySet"].items()]) + "\n"


def who_table(right, extra):
    with open(os.path.join(HERE, "sets.json")) as f:
        about = json.load(f)
    rows = []
    for l, r in right.items():
        for s, n in r["sources"].items():
            who = [v for v in r["perSpeaker"].values() if v["source"] == s] if r["perSpeaker"] else []
            people = "not given" if s == "fleurs" or not who else len(who)
            rows.append([name_of(l), f"[{about[s]['name']}]({about[s]['link']})", about[s]["licence"], n, people, about[s]["who"], "yes" if stats.tuned_on(l, s) else "no"])
    return table(["Language", "Set", "Licence", "Lines used", "People used", "Who they are", "Was the ear tuned on them?"], rows + extra)


def both_table(right, planted, ear):
    """Caught and false alarms side by side, because one of them alone says nothing."""
    rows, people, words, langs = [], 0, 0, []
    for l in corpora.CODES:
        r, s = right.get(l + "-clean") or right.get(l), planted.get(l)
        if not r or not s:
            continue
        clean = not r["tunedOn"]
        langs.append(corpora.NAMES[l])
        words += r["words"]
        rows.append([corpora.NAMES[l], f"**{pc(s['all']['caughtRate'], 0)}** ({s['all']['caught']} of {s['all']['splices']})", f"{s['told']['caught']} of {s['told']['splices']}", f"{pc(s['all']['plainFixedRate'], 0)} ({s['all']['plainFixed']})",
                     f"**{pc(r['falseAlarm'])}** ({r['slip']} of {r['words']})", span(r["falseAlarm95"]), f"{pc(r['clipsWithFalseAlarmRate'])} ({r['clipsWithFalseAlarm']} of {r['clips']})", pc(r["unsureRate"]), "yes" if clean else "no, tuned on"])
    if not rows:
        return []
    return [f"\n## Caught and false alarms together (ear `{ear}`)\n",
            table(["Language", "Spliced slips caught", "Without the pairs that the ear treats as one word", "Slips that plain Saaras hid", "False alarms, words said right", "95% interval", "Lines with a false alarm", "Not sure", "Clean test for false alarms?"], rows),
            f"""
**The limit:** {len(langs)} language{'s' * (len(langs) != 1)}, {words} words that people read aloud from a page. The slips are spliced clips, not learners, about 20 to 30 for each language, so a difference between two languages
can be chance. No learner, phone or street was tested, and no native speaker has checked the words.
"""]


def change_text(right, planted, ear):
    """What the last changes of the ear gave and what they cost: the same recordings with the versions before it and with this one."""
    try:
        old = []
        for v in ("34b6deb", "ba11efc", "1e2964f"):
            with open(os.path.join(HERE, "before", v + ".json")) as f:
                old.append(json.load(f))
        with open(os.path.join(HERE, "..", "compare", "report.json")) as g:
            now = json.load(g)
    except FileNotFoundError:
        return []
    old = [v for v in old if v["ear"] != ear]
    if now["ear"] != ear:
        return []
    share = lambda k, n, d=0: f"{k} of {n} (**{pc(k / n, d)}**)"
    vs = old + [dict(ear=ear, day1=now["total"]["day1"], plantedSlips=planted, falseAlarms=right)]
    row = lambda name, f: [name] + [f(v) for v in vs]
    # An ear before 6fee564 blamed for every slip. Since then a slip that only the word alone shows is a question, not blame.
    lines_blamed = lambda f: f["linesBlamed"]["count"] if "linesBlamed" in f else f["clipsWithFalseAlarm"]
    blamed = lambda f: f["blamed"]["count"] if "blamed" in f else f["slip"]
    asked = lambda f: f["askedOnceMore"]["count"] if "askedOnceMore" in f else 0
    slips = lambda k: lambda v: share(v["plantedSlips"]["kn"][k]["caught"], v["plantedSlips"]["kn"][k]["splices"])
    rows = [row("Planted slips caught, computer voices", lambda v: share(v["day1"]["ear"]["caught"], v["day1"]["ear"]["slips"])),
            row("Of these: the game asks once more", lambda v: v["day1"]["ear"].get("asked once more", 0)),
            row("Planted slips caught, Kannada, spliced into real voices", slips("all")), row("Of these: the game asks once more", lambda v: v["plantedSlips"]["kn"]["all"].get("askedOnceMore", 0)),
            row("Caught, without the pairs that the ear treats as one word", slips("told"))]
    for l in old[0]["falseAlarms"]:
        if l in right:
            of = lambda k, n: lambda v: share(v["falseAlarms"][l][k], v["falseAlarms"][l][n], 1)
            name = f"{name_of(l)}, {'clean test' if l in corpora.SETS else 'voices the ear was tuned on'}"
            rows += [row(f"Right words blamed, {name}", lambda v: share(blamed(v["falseAlarms"][l]), v["falseAlarms"][l]["words"], 1)),
                     row("The same set, right words asked once more", lambda v: share(asked(v["falseAlarms"][l]), v["falseAlarms"][l]["words"], 1)),
                     row("The same set, lines with blame", lambda v: share(lines_blamed(v["falseAlarms"][l]), v["falseAlarms"][l]["clips"], 1)), row("The same set, not sure, words", of("unsure", "words"))]
            if l in corpora.SETS:
                rows.append(row("The same set, listens", lambda v: v["falseAlarms"][l]["listens"]))
    names = ", ".join(f"`{v['ear']}`" for v in vs)
    out = [f"\n## Before and after the last changes of the ear ({names})\n\nThe change in `ba11efc`: a word with a known near word (village and lizard) is also heard alone from the start, and a neighbour cannot clear it any more. "
           "The change in `84f7cf2`: the book form that speech-to-text writes for a spoken Kannada word is the same word. "
           "The change in `6fee564`: each slip says its proof. \"Together\": also a listen with a neighbour, or the line, wrote the wrong word. Then the game blames. \"Alone\": only the listens to the word alone did. "
           "Then the game blames nobody and asks for that one word once more. "
           "The change in `abdb92c`: when only two listens wrote the right word, and as many wrote one and the same likely slip, the word is \"not sure\". Before, it passed as right. Same recordings for all.\n",
           table(["Test"] + [f"Ear `{v['ear']}`" for v in vs], rows),
           """
**Read this before you quote it.** The slips with computer voices are the first set of the project. 5 of their 8 word pairs stand in the ear's own list of known pairs since `ba11efc`, so the higher number there is no
clean proof. And in the clean Kannada set only 11 of 1200 words have a known near word (Tamil: 4 of 972). So these sets show that nothing else broke. They cannot show what the change costs.
No rule on these listens can tell a hidden slip from a right word that was cut out of fast speech: the neighbour listen writes the right word in both, and the listens alone write the near word in both.
That is why the game asks and does not blame there. "Asked once more" is not free: a speaker who was right must say the word again and sees one wrong picture.
"Together" is not "certain" either: most false alarms on real people are of that kind.
"""]
    path = os.path.join(HERE, "known.json")
    if os.path.exists(path):
        with open(path) as f:
            k = json.load(f)
        planted_ask = now["total"]["day1"]["ear"].get("asked once more", 0) + planted["kn"]["all"]["askedOnceMore"]
        fair_ask = sum(r["askedOnceMore"]["count"] for r in right.values()) + sum(v[ear]["askedOnceMore"]["count"] for v in k.values() if ear in v)
        out.append(f"In all sets of this page together, the proof \"alone\" stood under {planted_ask} planted slips and under {fair_ask} right words. That is why the game asks and does not blame.\n")
        cell = lambda r: f"**{pc(r['rate'])}** ({r['count']}; {span(r['ci95'])})"
        rows = [[corpora.NAMES[l], f"`{e}`", r["clips"], f"{r['words']} ({r['differentWords']} different)", cell(r["blamed"]), cell(r["askedOnceMore"]), cell(r["unsure"]), r["listens"]]
                for l, v in k.items() for e, r in v.items()]
        out += ["\n**The cost, on the words that the change is about.** For this we took new lines from the same clean archives. Each one holds a word from the list of known pairs, and a real person said it right. "
                "The rule for the choice stands in `known.py` and was fixed before the first listen. Only these words are counted.\n",
                table(["Language", "Ear", "Lines", "Words with a known near word, said right", "Blamed (count; 95% interval)", "Asked once more (count; 95% interval)", "Not sure (count; 95% interval)", "Listens"], rows),
                "\nTamil: 75 people of OpenSLR 127. Kannada: 30 people of OpenSLR 126, and 21 lines of [FLEURS](https://huggingface.co/datasets/google/fleurs) (Google, CC BY 4.0), which gives no speaker ids. Nobody tuned the ear on them.\n"]
    return out


def report(right, planted, money, ear):
    clean = [(l, r) for l, r in right.items() if not r["tunedOn"]]
    tuned = [(l, r) for l, r in right.items() if r["tunedOn"]]
    done = clean + tuned
    p = [(l, s) for l, s in planted.items() if s]
    sp, ca, fo = (sum(s["all"][k] for _, s in p) for k in ("splices", "caught", "plainFixed")) if p else (0, 0, 0)
    kids = kids_numbers()
    lines = [f"""# The strict ear on real human voices

Measured on 25 and 26 December 2026 with the ear of commit `{ear}` and Sarvam speech-to-text `saaras:v4`.
The recordings are of real people. No native speaker has checked a recording, a word pair or a verdict for us yet.

## Short answer
"""]
    for l in corpora.SETS:
        if l not in right:
            continue
        r = right[l]
        lines.append(f"""- **Fair to people, {name_of(l)}, clean test:** {r['speakers']} people whom nobody tuned the ear on read {r['clips']} lines, {r['words']} words. The ear called {r['slip']} words a slip that were
  said right: **{pc(r['falseAlarm'])} of words** (95% interval {span(r['falseAlarm95'])}). **{pc(r['clipsWithFalseAlarmRate'])} of lines** had a false alarm ({span(r['clipsWithFalseAlarm95'])}). "Not sure": {pc(r['unsureRate'])} of words ({span(r['unsure95'])}).
  Of these {r['slip']} words the game blames the speaker for **{r['blamed']['count']}** and asks for **{r['askedOnceMore']['count']}** once more, without blame.
  What this is: adults reading aloud in a quiet room. What it is not: learners, a street, or a phone.""")
    others = [(l, r) for l, r in clean if l not in corpora.SETS]
    if others:
        w, s, c, b = (sum(r[k] for _, r in others) for k in ("words", "slip", "clips", "clipsWithFalseAlarm"))
        lines.append(f"- **{len(others)} other language{'s' * (len(others) != 1)}, also not tuned on:** {s} of {w} words = **{pc(s / w)}**, and {b} of {c} lines = {pc(b / c)}.")
    if kids:
        lines.append(kids)
    if sp:
        tn, tc = (sum(s["told"][k] for _, s in p) for k in ("splices", "caught"))
        lines.append(f"""- **Planted slips in a real voice:** {sp} splices in {len(p)} language{'s' * (len(p) != 1)}. The ear caught {ca}: **{pc(ca / sp, 0)}** (for {sum(s["all"]["askedOnceMore"] for _, s in p)} of them the game asks once more, for the rest it says the slip at once). The plain transcript wrote the right word for {fo}, so it hid **{pc(fo / sp, 0)}** of the slips. {SPLICED}
  {sp - tn} of these splices are pairs that the ear treats as one word by rule, most of them with only the length of the last vowel changed. It cannot catch those. Of the other {tn} it caught {tc}: **{pc(tc / tn, 0)}**.""")
    lines += both_table(right, planted, ear) + change_text(right, planted, ear) + ["""
## Clean sets are kept apart

A test is clean only when nobody chose a rule of the ear with it. Twice on this day we read the answers and made the ear better with them
(Kannada OpenSLR 79, then Tamil OpenSLR 65). That is good for the ear, but those people are then no test any more. So we took new people for both languages, and we keep the
answers, the mistakes and the new line lists of all clean sets **outside this repository**, in a private folder. Here you find totals, tables and kinds of mistake.
`tuned.json` lists what was tuned on, `speakers.json` has the counts of each person with that mark, and `report.json` has a fingerprint of each line list.
""", "## Who was tested\n", who_table(right, [["Hindi, Marathi", "[ReadNet](https://huggingface.co/datasets/PrathamOrgAI/ReadNet), Pratham", "CC BY-NC 4.0", "see below", "one line each", "Children of 5 to 16 years who learn to read in school", "no"]] if kids else []),
              f"""
## False alarms on correct speech, clean test (ear `{ear}`)

![False alarms for each language](charts/false-alarms.svg)
""", false_table(clean, money), set_text(dict(clean)),
              """
A word counts as said right, because the text of the set is taken as the truth. "Not sure" is no accusation: the product asks for the word again. The interval draws
whole speakers again, because the words of one speaker belong together. FLEURS gives no speaker names, so there each clip counts as one speaker.
"""]
    if tuned:
        lines += [f"## False alarms on the people the ear was tuned on (ear `{ear}`)\n\n**Not a clean test. Do not quote it.** The rules of the ear were chosen with these recordings.\n", false_table(tuned, money)]
    kinds = [k for k, _ in collections.Counter({k: sum(r["byKind"].get(k, 0) for _, r in done) for k in {k for _, r in done for k in r["byKind"]}}).most_common()]
    lines += [f"\n## Which slips the false alarms claim (ear `{ear}`)\n\n\"Whole line only\" is the ear before it listens closer. \"Plain text\" is the share of words that a simple text match calls wrong.\n",
              table(["Language"] + kinds + ["Whole line only", "Plain text"],
                    [[name_of(l) + (" (clean)" if l in corpora.SETS else " (tuned on)" if r["tunedOn"] else "")] + [r["byKind"].get(k, 0) for k in kinds] + [pc(r["wholeLineOnly"]["falseAlarm"]), pc(r["plainTextMismatch"])] for l, r in done])]
    if p:
        lines += [f"""
## Planted slips in a real voice (ear `{ear}`)

**{SPLICED}** One person reads two lines. Word B is cut out of one line and put in the place of word A in the other line.

![Caught and repaired for each language](charts/planted-slips.svg)
""",
                  table(["Language (spliced clips, not learners)", "Splices", "Speakers", "Caught", "95% interval", "Of these: asked once more", "Not sure", "Called right", "The plain transcript wrote the right word", "95% interval", "It wrote the planted or a third word"],
                        [[corpora.NAMES[l] + (" (voices the ear was tuned on)" if stats.all_tuned(l) else ""), s["all"]["splices"], s["all"]["speakers"], f"**{pc(s['all']['caughtRate'], 0)}** ({s['all']['caught']})", span(s["all"]["caught95"], 0), s["all"]["askedOnceMore"], s["all"]["unsure"] + s["all"]["missing"],
                          s["all"]["passed"], f"{pc(s['all']['plainFixedRate'], 0)} ({s['all']['plainFixed']})", span(s["all"]["plainFixed95"], 0), s["all"]["plainShown"]] for l, s in p]),
                  """
**Two kinds of pair.** The ear treats some pairs as one word by rule, for example ಇದು and ಇದೂ, where only the length of the last vowel differs. Speech-to-text writes the
short vowel for both, so blame there would be unfair. These slips stay in the table above and count as misses. Here are the two kinds apart:
""",
                  table(["Language (spliced clips, not learners)", "Pairs that the ear can tell apart", "Caught", "95% interval", "The plain transcript wrote the right word", "Pairs that the ear treats as one word", "Caught", "The plain transcript wrote the right word"],
                        [[corpora.NAMES[l], s["told"]["splices"], f"**{pc(s['told']['caughtRate'], 0)}** ({s['told']['caught']})", span(s["told"]["caught95"], 0), f"{pc(s['told']['plainFixedRate'], 0)} ({s['told']['plainFixed']})",
                          s["oneWord"]["splices"], s["oneWord"]["caught"], s["oneWord"]["plainFixed"]] for l, s in p]),
                  """
**Listen check.** After the cut, speech-to-text wrote down the joined word alone. A splice is dropped when that text is empty or far from both words
("broken"). The last column uses only the splices where it wrote the planted word, letter for letter. That part is easier for the ear, because the ear uses the same
speech-to-text. Read it as an upper limit.
""",
                  table(["Language (spliced clips, not learners)", "Made", "Dropped, word not found", "Dropped, broken", "Wrote the planted word", "Wrote the replaced word", "Wrote another word", "Caught, planted word heard alone"],
                        [[corpora.NAMES[l], s["made"], s["droppedBeforeListening"], s["check"].get("broken", 0), s["check"].get("said", 0), s["check"].get("meant", 0), s["check"].get("other", 0),
                          f"{pc(s['heardAlone']['caughtRate'], 0)} ({s['heardAlone']['caught']} of {s['heardAlone']['splices']})"] for l, s in p])]
        kk = collections.defaultdict(lambda: [0, 0, 0])
        for _, s in p:
            for k, v in s["byKind"].items():
                for i, f in enumerate(("splices", "caught", "plainFixed")):
                    kk[k][i] += v[f]
        lines += ["\nBy kind of slip, all languages together (spliced clips, not learners):\n",
                  table(["Kind", "Splices", "Caught", "The plain transcript wrote the right word"], [[k, n, pc(c / n, 0), pc(f / n, 0)] for k, (n, c, f) in sorted(kk.items(), key=lambda x: -x[1][0])])]
    lines += alone_text() + readnet_text()
    with open(os.path.join(HERE, "method.md")) as f:
        lines.append("\n" + f.read().strip())
    m = money["all"]
    lines += [f"""
## Cost

{m['calls']} calls, {m['seconds']:.0f} seconds of sound, about **{m['rupees']:.0f} rupees** at 0.49 rupees a minute. Each call is counted as whole seconds, rounded up.
This holds every call of this folder, also the first Kannada clips that ran on an older recipe and are not in the tables.
""",
              table(["Language", "Calls", "Seconds", "Rupees"], [[corpora.NAMES[l], *(money[c][k] for k in ("calls", "seconds", "rupees"))] for l, c in corpora.CODES.items() if c in money])]
    client.write(os.path.join(HERE, "REPORT.md"), ("\n".join(x for x in lines if x) + "\n").encode())


def alone_text():
    """One word alone, said right: the one-word try of the game."""
    try:
        with open(os.path.join(HERE, "alone.json")) as f, open(os.path.join(HERE, "alone-files.json")) as g:
            v, files = json.load(f), json.load(g)
    except FileNotFoundError:
        return []
    get = lambda c, k: c.get(k, 0)
    few = lambda r: " (few people)" if r["speakers"] < 10 else ""
    who = ", ".join(f"{corpora.NAMES[l]} {r['words']} words by **{r['speakers']} speakers**{few(r)}" for l, r in v.items())
    rows = [[corpora.NAMES[l] + few(r), name, sum(r[k].values()), *(get(r[k], x) for x in ("ok", "unsure", "slip, alone", "slip, together", "missing"))]
            for l, r in v.items() for k, name in (("all", "All"), ("wordsOfOurPairs", "Only words of our own pairs"), ("shownHalf", "Shown half"), ("hiddenHalf", "Hidden half"))]
    return [f"""
## One word alone, said right (ear `{next(iter(v.values()))['ear']}`)

{who}. People recorded single words of their own language for [Lingua Libre](https://lingualibre.org) on Wikimedia Commons. This is the closest free test that we found for the one-word try of the game.
It is the same path as in the game: a line of one word through the whole loop of the ear. The game takes the word as right only when the verdict is "ok".
""", table(["Language", "Which words", "Words", "Ok", "Not sure", "Slip, proof alone", "Slip, proof together", "Not heard"], rows),
            "\n" + " ".join(f"{corpora.NAMES[l]}: {r['notOk']['count']} of {r['words']} right words did not pass = **{pc(r['notOk']['count'] / r['words'])}** ({span(r['notOk']['ci95'])})." for l, r in v.items()) + """
The word in the file name is taken as the truth, and nobody of us checked it. These people speak slowly and clearly into a good microphone, and they know the language. No learner is in it.
Files, speakers, licences and addresses: `alone-files.json`. The rules for the choice stand in `alone.py` and were fixed before the first listen. No sound is in this repository.
"""]


def kids_file():
    path = os.path.join(HERE, "readnet.json")
    if not os.path.exists(path):
        return None
    with open(path) as f:
        return json.load(f)


def kids_numbers():
    v = kids_file()
    if not v:
        return ""
    s, g = ([r[k] for r in v["languages"].values()] for k in ("slips", "right"))
    n, hit, passed, m, bad = sum(r["clips"] for r in s), sum(r["ear"].get("slip", 0) for r in s), sum(r["plain"].get("ok", 0) for r in s), sum(r["clips"] for r in g), sum(r["ear"].get("slip", 0) for r in g)
    return (f"- **Real slips by real children, marked by people:** the ear caught {hit} of {n} = **{pc(hit / n, 0)}**. The plain transcript wrote the right word for {passed} of them = {pc(passed / n, 0)}. "
            f"On the same words read right, the ear gave {bad} false alarms in {m} = {pc(bad / m)}.")


def readnet_text():
    v = kids_file()
    if not v:
        return []
    row = lambda l, name, r: [corpora.NAMES[l], name, r["clips"], f"**{pc(r['earSlip']['rate'], 0)}** ({r['ear'].get('slip', 0)})", span(r["earSlip"]["ci95"], 0), r["ear"].get("ok", 0), r["ear"].get("unsure", 0) + r["ear"].get("missing", 0),
                              f"{pc(r['plainWroteTheCardWord']['rate'], 0)} ({r['plain'].get('ok', 0)})", span(r["plainWroteTheCardWord"]["ci95"], 0)]
    rows = [row(l, name, r[k]) for l, r in v["languages"].items() for k, name in (("nearSlips", "Real slip, one letter or vowel sign is off"), ("farSlips", "Real slip, more is off, or half a word")) if r[k]["clips"]]
    good = [[corpora.NAMES[l], r["right"]["clips"], f"**{pc(r['right']['earSlip']['rate'])}** ({r['right']['ear'].get('slip', 0)})", span(r["right"]["earSlip"]["ci95"]), r["right"]["ear"].get("ok", 0),
             r["right"]["ear"].get("unsure", 0) + r["right"]["ear"].get("missing", 0)] for l, r in v["languages"].items()]
    out = [f"""
## Real slips by real people (ear `{v['ear']}`)

This is the only test where the slip is real and a person says what the truth is. Nothing is spliced.
**Who:** children of 5 to 16 years who learn to read, in Hindi and Marathi. Each reads one word from a card. People at the Pratham foundation listened and wrote what the child said.
**Slip:** the person wrote another word than the one on the card. Each slip has a partner: the same card, read right by another child. Each child is in the test once.
**Not:** adults who learn a new language. And one word alone has no sentence that could lead speech-to-text to guess, so it may forgive less here than in a real line.
**Source and licence:** [ReadNet, Pratham Education Foundation](https://huggingface.co/datasets/PrathamOrgAI/ReadNet), [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/). The licence allows non-commercial use with credit.
We only measured, and we publish counts and a few single words. The sound is not in this repository and not in the product. A business that wants to use the set must ask Pratham.

Slips:
""", table(["Language", "Kind", "Clips", "Caught", "95% interval", "Missed, called right", "Not sure or not heard", "The plain transcript wrote the word on the card", "95% interval"], rows),
           "\nThe same words, read right:\n", table(["Language", "Clips", "False alarms", "95% interval", "Called right", "Not sure or not heard"], good)]
    for k, title in (("caught", "Caught"), ("missed", "Missed"), ("falseAlarms", "False alarms")):
        ex = v.get("examples", {}).get(k, [])
        if ex:
            out += [f"\n{title}, the first {len(ex)} in the order of the test:\n", table(["Language", "On the card", "What the person heard", "What the ear heard", "Plain transcript"], [[corpora.NAMES[e["lang"]], e["card"], e["person"], e["ear"], e["plain"]] for e in ex])]
    return out


def findings(wrong, ear):
    out = [f"""# What the ear got wrong on real voices, with ear `{ear}`

For the owner of `crates/ear`. **Only sets that the ear was already tuned on are listed here.** What the ear got wrong on the clean sets is not in this repository:
who reads those lines and then changes a rule makes the test worthless. For the clean sets, `REPORT.md` has the kinds of mistake.

Each line gives the clip id, the word in the text, and what the ear heard. `whole line` is the first listen, `closer` holds the listens to the word with a neighbour
and alone. Clip ids are those of `clips/<lang>.json`. Sentences: see ATTRIBUTION.md for the licence.
No native speaker has checked these. Some may be real slips of the reader, or errors in the text of the set.
"""]
    with open(os.path.join(HERE, "findings-notes.md")) as f:
        out.append(f.read().strip() + "\n")
    for l, bad in wrong.items():
        if stats.all_tuned(l) and bad:
            same = sum(w["heard"] in strict.words(w["wholeLine"], corpora.code_of(l)) for w in bad)
            out.append(f"## {name_of(l)}\n\nFalse alarms: {len(bad)}. In {same} of them the whole line already had the other word.\n")
            out.append(table(["Clip", "Text", "Heard", "Kind", "Whole line", "Closer"], [[f"`{w['clip']}`", w["meant"], w["heard"], w["kind"], w["wholeLine"], " / ".join(w["closer"])] for w in bad]) + "\n")
    client.write(os.path.join(HERE, "FINDINGS.md"), "\n".join(out).encode())


def mark(lang):
    """A fingerprint of a line list: the ids and texts, in order. Make the list again with mile.py or sample.py and compare."""
    return hashlib.sha256("\n".join(c["id"] + "\t" + c["text"] for c in sample.load(lang)).encode()).hexdigest()[:16]


def recorded(ear):
    """The totals of the last run, for a reader who does not have the private answers. Only when they come from the same ear."""
    try:
        with open(os.path.join(HERE, "report.json")) as f, open(os.path.join(HERE, "speakers.json")) as g:
            v, people = json.load(f), json.load(g)["languages"]
    except FileNotFoundError:
        return {}, {}
    if v["ear"] != ear:
        return {}, {}
    return {l: dict(r, perSpeaker=people.get(l)) for l, r in v["falseAlarms"].items()}, v["plantedSlips"]


def main():
    ear, right, wrong, planted = strict.VERSION, {}, {}, {}
    old, old_planted = recorded(ear)
    for l in [*corpora.SETS, *corpora.CODES]:
        if stats.answers(l):
            right[l], wrong[l] = stats.right(l)
        elif l in old:
            print(l, "has no answers on this machine: the recorded totals are used again")
            right[l] = old[l]
        if l in corpora.CODES:
            planted[l] = splices(l)[0] or old_planted.get(l)
    money = cost()
    # Counts only. No line, word or clip id of a clean set goes into the repository.
    client.write(os.path.join(HERE, "speakers.json"), (json.dumps(dict(ear=ear, note="One line for each person: which set, was the ear tuned on them, and the counts. Common Voice ids are cut short.",
                 languages={l: r["perSpeaker"] for l, r in right.items() if r["perSpeaker"]}), indent=None).replace("}, ", "},\n ") + "\n").encode())
    client.write(os.path.join(HERE, "report.json"), (json.dumps(dict(ear=ear, model="saaras:v4", date="2026-12-26",
                 falseAlarms={l: dict({k: v for k, v in r.items() if k not in ("perSpeaker", "lineList")}, lineList=mark(l) if stats.answers(l) else r["lineList"]) for l, r in right.items()},
                 plantedSlips=dict(note=SPLICED, **{l: s for l, s in planted.items() if s}), cost=money), ensure_ascii=False, indent=1) + "\n").encode())
    clean = [(l, r) for l, r in right.items() if not r["tunedOn"]]
    if clean:
        chart_false(clean, ear)
    if any(planted.values()):
        chart_slips([(l, s) for l, s in planted.items() if s], ear)
    report(right, planted, money, ear)
    findings(wrong, ear)
    languages.main()
    for l, r in right.items():
        s = planted.get(l)
        print(l, r["clips"], "clips", r["words"], "words", pc(r["falseAlarm"]), span(r["falseAlarm95"]), "lines", pc(r["clipsWithFalseAlarmRate"]), "not sure", pc(r["unsureRate"]),
              f"| caught {pc(s['all']['caughtRate'])} repaired {pc(s['all']['plainFixedRate'])} of {s['all']['splices']}" if s else "")


if __name__ == "__main__":
    main()
