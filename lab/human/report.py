"""Writes REPORT.md, report.json, FINDINGS.md and charts/*.svg from answers/ and splices/. No key, no audio, no network.

    ./build_ear.sh $(cat EAR_VERSION) && python3 report.py
"""
import collections, json, os
import client, corpora, stats, strict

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
    rows = load(os.path.join(HERE, "splices", code + ".jsonl"))
    if not rows:
        return None, []
    good = [r for r in rows if "dropped" not in r]
    for r in good:
        w = strict.report(r["line"], code, r["heard"])["words"][r["word"]]
        first = strict.report(r["line"], code, r["heard"][:1])["words"][r["word"]]
        r.update(verdict=w["verdict"], ear=w["heard"], plain=first["verdict"], wholeLine=r["heard"][0]["text"])
    used = [r for r in good if r["check"] != "broken"]

    def table(rs):
        n, ear, plain = len(rs), collections.Counter(r["verdict"] for r in rs), collections.Counter(r["plain"] for r in rs)
        by = collections.defaultdict(list)
        for r in rs:
            by[r["speaker"]].append(r)
        ci = lambda hit: stats.by_group([(sum(map(hit, v)), len(v)) for v in by.values()])
        return dict(splices=n, speakers=len(by), caught=ear["slip"], unsure=ear["unsure"], missing=ear["missing"], passed=ear["ok"],
                    caughtRate=stats.rate(ear["slip"], n), caught95=ci(lambda r: r["verdict"] == "slip"),
                    passedRate=stats.rate(ear["ok"], n), plainForgave=plain["ok"], plainForgaveRate=stats.rate(plain["ok"], n),
                    plainForgave95=ci(lambda r: r["plain"] == "ok"))
    kinds = {k: table([r for r in used if r["kind"] == k]) for k in sorted({r["kind"] for r in used})}
    out = dict(made=len(rows), droppedBeforeListening=len(rows) - len(good), check=dict(collections.Counter(r["check"] for r in good)),
               all=table(used), heardAlone=table([r for r in used if r["check"] == "said"]),
               byKind={k: dict(splices=v["splices"], caught=v["caught"], plainForgave=v["plainForgave"]) for k, v in kinds.items()})
    return out, good


# ---- cost

def cost():
    """Seconds, calls and rupees from the ledger of this machine. cost.json keeps the sums, because the ledger is not in git."""
    path, rows = os.path.join(HERE, "cost.json"), client.ledger()
    if rows:
        by = collections.defaultdict(lambda: [0, 0.0, 0.0])
        for r in rows:
            for key in (r["lang"], "all"):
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
        body += (f'<text x="108" y="{y + 4.5}" text-anchor="end">{corpora.NAMES[l]}</text>'
                 f'<line x1="{at(ci[0]):.1f}" x2="{at(ci[1]):.1f}" y1="{y}" y2="{y}" stroke="{BLUE}" stroke-width="2" stroke-linecap="round"/>'
                 f'<circle cx="{at(r["falseAlarm"]):.1f}" cy="{y}" r="6" fill="{BLUE}" stroke="#ffffff" stroke-width="2"/>'
                 f'<text x="640" y="{y + 4.5}" text-anchor="end">{pc(r["falseAlarm"])}</text>')
    svg("false-alarms.svg", "Words said right that the ear called a slip", f"Real people reading aloud. Share of words, line = 95% interval. Ear {ear}.", 660, y0 + h * len(rows) + 36, body)


def chart_slips(rows, ear):
    y0, h = 96, 46
    grid, at = scale(120, 560, 100, 25)
    body = grid(y0, y0 + h * len(rows))
    for i, (x, color, name) in enumerate(((120, BLUE, "Caught by the ear"), (270, ORANGE, "Forgiven by the plain transcript"))):
        body += f'<rect x="{x}" y="66" width="12" height="12" rx="3" fill="{color}"/><text class="s" x="{x + 18}" y="76">{name}</text>'
    for i, (l, s) in enumerate(rows):
        y, t = y0 + h * i, s["all"]
        body += f'<text x="108" y="{y + h / 2 + 4.5}" text-anchor="end">{corpora.NAMES[l]}</text>'
        for k, (v, color) in enumerate(((t["caughtRate"], BLUE), (t["plainForgaveRate"], ORANGE))):
            x1, y1, b = at(v), y + 8 + 16 * k, 14
            r = min(4, (x1 - 120) / 2)
            if v:
                body += f'<path d="M120 {y1}H{x1 - r:.1f}Q{x1:.1f} {y1} {x1:.1f} {y1 + r}V{y1 + b - r}Q{x1:.1f} {y1 + b} {x1 - r:.1f} {y1 + b}H120Z" fill="{color}"/>'
            body += f'<text class="s" x="{x1 + 6:.1f}" y="{y1 + 11.5}">{pc(v, 0)}</text>'
    svg("planted-slips.svg", "Planted slips: caught by the ear, forgiven by the plain transcript",
        f"{SPLICED} Share of splices. Ear {ear}.", 660, y0 + h * len(rows) + 36, body)


# ---- text

def table(head, rows):
    return "\n".join(["| " + " | ".join(head) + " |", "|" + "---|" * len(head)] + ["| " + " | ".join(str(c) for c in r) + " |" for r in rows])


def report(right, planted, money, ear):
    done = [(l, r) for l, r in right.items() if r]
    words, slips = sum(r["words"] for _, r in done), sum(r["slip"] for _, r in done)
    groups = [(s["slip"], s["words"]) for _, r in done for s in (r["perSpeaker"] or {}).values()]
    p = [(l, s) for l, s in planted.items() if s]
    sp, ca, fo = (sum(s["all"][k] for _, s in p) for k in ("splices", "caught", "plainForgave")) if p else (0, 0, 0)
    lines = [f"""# The strict ear on real human voices

Measured on 25 December 2026 with the ear of commit `{ear}` and Sarvam speech-to-text `saaras:v4`.
All other numbers in this repository come from computer voices. These come from people.
No native speaker has checked a recording, a word pair or a verdict yet.

## Short answer

- **Words said right:** {words} words in {sum(r['clips'] for _, r in done)} recordings, {len(done)} language{"s" * (len(done) != 1)}. The ear called {slips} of them a slip: **{pc(slips / words)}**.
  Each one is a false alarm, unless the speaker or the text of the set was wrong. We did not remove any.""",
             f"- **Planted slips:** {sp} splices in {len(p)} languages. The ear caught {ca}: **{pc(ca / sp)}**. The plain transcript of the whole line wrote the right word\n  for {fo} of them, so it forgave **{pc(fo / sp)}**. {SPLICED}" if sp else "",
             f"""
## False alarms on real, correct speech (ear `{ear}`)

![False alarms for each language](charts/false-alarms.svg)
"""]
    lines.append(table(["Language", "Clips", "Speakers", "Female / male / not given", "Words", "False alarms", "Rate", "95% interval", "Not sure", "Not heard", "Clips with a false alarm"],
                       [[corpora.NAMES[l], r["clips"], r["speakers"] or "not given", " / ".join(str(r["clipsBySex"].get(k, 0)) for k in ("female", "male", "not given")), r["words"], r["slip"],
                         f"**{pc(r['falseAlarm'])}**", span(r["falseAlarm95"]), pc(r["unsureRate"]), pc(r["missingRate"]), pc(r["clipsWithFalseAlarmRate"], 0)] for l, r in done]))
    lines.append("""
"Not sure" is no accusation: the product asks the player to say the word again. The interval draws whole speakers again, because the words
of one speaker belong together. FLEURS gives no speaker names, so there each clip counts as one speaker.

What kind of slip the false alarms claim, and what each step does. "Whole line only" is the ear before it listens closer. "Plain text" is the
share of words that a simple text match calls wrong.
""")
    kinds = [k for k, _ in collections.Counter({k: sum(r["byKind"].get(k, 0) for _, r in done) for k in {k for _, r in done for k in r["byKind"]}}).most_common()]
    lines.append(table(["Language"] + kinds + ["Whole line only", "Plain text"],
                       [[corpora.NAMES[l]] + [r["byKind"].get(k, 0) for k in kinds] + [pc(r["wholeLineOnly"]["falseAlarm"]), pc(r["plainTextMismatch"])] for l, r in done]))
    sexes = [(l, r) for l, r in done if len([k for k in r["falseAlarmBySex"] if k != "not given"]) == 2]
    if sexes:
        lines += ["\nRate for each sex. The groups are small, so a difference here proves nothing.\n",
                  table(["Language", "Female", "Male"], [[corpora.NAMES[l], pc(r["falseAlarmBySex"]["female"]), pc(r["falseAlarmBySex"]["male"])] for l, r in sexes])]
    if p:
        lines += [f"""
## Planted slips in a real voice (ear `{ear}`)

**{SPLICED}** One person reads two lines. Word B is cut out of one line and put in the place of word A in the other line.

![Caught and forgiven for each language](charts/planted-slips.svg)
""",
                  table(["Language (spliced clips, not learners)", "Splices", "Speakers", "Caught", "95% interval", "Not sure", "Passed as right", "Forgiven by the plain transcript", "95% interval"],
                        [[corpora.NAMES[l], s["all"]["splices"], s["all"]["speakers"], f"**{pc(s['all']['caughtRate'], 0)}** ({s['all']['caught']})", span(s["all"]["caught95"], 0), s["all"]["unsure"],
                          s["all"]["passed"], f"{pc(s['all']['plainForgaveRate'], 0)} ({s['all']['plainForgave']})", span(s["all"]["plainForgave95"], 0)] for l, s in p]),
                  """
**Listen check.** After the cut, speech-to-text wrote down the joined word alone. A splice is dropped when that text is empty or far from both words
("broken"). The last two columns use only the splices where it wrote the planted word. That part is easier for the ear, because the ear uses the same
speech-to-text. Read it as an upper limit.
""",
                  table(["Language (spliced clips, not learners)", "Made", "Dropped, word not found", "Dropped, broken", "Wrote the planted word", "Wrote the replaced word", "Wrote another word", "Caught, planted word heard alone", "Forgiven, the same part"],
                        [[corpora.NAMES[l], s["made"], s["droppedBeforeListening"], s["check"].get("broken", 0), s["check"].get("said", 0), s["check"].get("meant", 0), s["check"].get("other", 0),
                          f"{pc(s['heardAlone']['caughtRate'], 0)} ({s['heardAlone']['caught']} of {s['heardAlone']['splices']})", f"{pc(s['heardAlone']['plainForgaveRate'], 0)}"] for l, s in p])]
        kk = collections.defaultdict(lambda: [0, 0, 0])
        for _, s in p:
            for k, v in s["byKind"].items():
                for i, f in enumerate(("splices", "caught", "plainForgave")):
                    kk[k][i] += v[f]
        lines += ["\nBy kind of slip, all languages together (spliced clips, not learners):\n",
                  table(["Kind", "Splices", "Caught", "Forgiven by the plain transcript"], [[k, n, pc(c / n, 0), pc(f / n, 0)] for k, (n, c, f) in sorted(kk.items(), key=lambda x: -x[1][0])])]
    lines += readnet_text()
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


def readnet_text():
    path = os.path.join(HERE, "readnet.json")
    if not os.path.exists(path):
        return []
    with open(path) as f:
        v = json.load(f)
    row = lambda l, name, r: [corpora.NAMES[l], name, r["clips"], f"**{pc(r['earSlip']['rate'], 0)}**", span(r["earSlip"]["ci95"], 0), r["ear"].get("unsure", 0), r["ear"].get("ok", 0),
                              pc(r["plainWroteTheCardWord"]["rate"], 0), span(r["plainWroteTheCardWord"]["ci95"], 0)]
    rows = [row(l, name, r[k]) for l, r in v["languages"].items() for k, name in (("nearSlips", "Real slip, a near word"), ("farSlips", "Real slip, a far or cut-off word"), ("right", "Read right")) if r[k]["clips"]]
    return [f"""
## Real slips by real people (ear `{v['ear']}`)

These are not spliced. Children who learn to read Hindi or Marathi read one word from a card, and a person at the Pratham foundation wrote what each child said (ReadNet).
A slip is a word that the person wrote down as another word. Each slip has a partner: the same card, read right by another child. One clip for each child.
They are children who read their school language, not adults who learn a new one, and one word has no sentence that could help speech-to-text to guess.
""", table(["Language", "What the person wrote", "Clips", "The ear calls it a slip", "95% interval", "Not sure", "Passed as right", "The plain transcript wrote the word on the card", "95% interval"], rows),
            """
In the "Read right" rows, "The ear calls it a slip" is a false alarm. The set is CC BY-NC 4.0 and holds children's voices, so this repository has only the counts
(`readnet.json`). `./run.sh readnet.py` measures them again from the source."""]


def findings(wrong, cuts, ear):
    out = [f"""# What the ear got wrong on real voices, with ear `{ear}`

For the owner of `crates/ear`. Each line gives the clip id, the word in the text, and what the ear heard. `whole line` is the first listen, `closer` holds the
listens to the word with a neighbour and alone. Clip ids are those of `clips/<lang>.json`. Sentences: see ATTRIBUTION.md for the licence.
No native speaker has checked these. Some may be real slips of the reader, or errors in the text of the set.
"""]
    notes = os.path.join(HERE, "findings-notes.md")
    if os.path.exists(notes):
        with open(notes) as f:
            out.append(f.read().strip() + "\n")
    for l, code in corpora.CODES.items():
        bad, miss = wrong.get(l) or [], [r for r in cuts.get(l) or [] if r["check"] != "broken" and r["verdict"] != "slip"]
        if not bad and not miss:
            continue
        out.append(f"## {corpora.NAMES[l]}\n")
        if bad:
            same = sum(w["heard"] in strict.words(w["wholeLine"], code) for w in bad)
            out.append(f"False alarms: {len(bad)}. In {same} of them the whole line already had the other word.\n")
            out.append(table(["Clip", "Text", "Heard", "Kind", "Whole line", "Closer"], [[f"`{w['clip']}`", w["meant"], w["heard"], w["kind"], w["wholeLine"], " / ".join(w["closer"])] for w in bad]) + "\n")
        if miss:
            out.append(f"Planted slips that the ear did not call a slip: {len(miss)}. {SPLICED}\n")
            out.append(table(["Host clip", "Donor clip", "Word replaced", "Word planted", "Verdict", "Alone", "Whole line", "Closer"],
                             [[f"`{r['host']}`", f"`{r['donor']}`", r["meant"], r["said"], r["verdict"], r["alone"], r["wholeLine"], " / ".join(h["text"] for h in r["heard"][1:])] for r in miss]) + "\n")
    client.write(os.path.join(HERE, "FINDINGS.md"), "\n".join(out).encode())


def main():
    ear, right, wrong, planted, cuts = strict.VERSION, {}, {}, {}, {}
    for l in corpora.CODES:
        if stats.answers(l):
            right[l], wrong[l] = stats.right(l)
        planted[l], cuts[l] = splices(l)
    money = cost()
    client.write(os.path.join(HERE, "report.json"), (json.dumps(dict(ear=ear, model="saaras:v4", date="2026-12-25", falseAlarms=right, falseAlarmList=wrong,
                 plantedSlips=dict(note=SPLICED, **{l: s for l, s in planted.items() if s}), cost=money), ensure_ascii=False, indent=1) + "\n").encode())
    if right:
        chart_false(list(right.items()), ear)
    if any(planted.values()):
        chart_slips([(l, s) for l, s in planted.items() if s], ear)
    report(right, planted, money, ear)
    findings(wrong, cuts, ear)
    for l, r in right.items():
        s = planted[l]
        print(corpora.NAMES[l], r["clips"], "clips", r["words"], "words", pc(r["falseAlarm"]), span(r["falseAlarm95"]), f"| caught {pc(s['all']['caughtRate'])} forgiven {pc(s['all']['plainForgaveRate'])} of {s['all']['splices']}" if s else "")


if __name__ == "__main__":
    main()
