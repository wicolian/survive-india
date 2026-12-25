"""Which listens does a word need that has a known near word? Tries plans on the slips of the scenes.

    python3 narrow.py                  Kannada, the voices of the bench
    python3 narrow.py --show           also print each clip that a plan gets wrong
    python3 narrow.py --ear            only the ear as it ships, on the whole line

The first pair listen can repair a slip: "namma halli" (our lizard) comes back as "namma haLLi" (our village), because
people say the second one. Each clip here is a line of a scene, said right or with the slip of the scene in it. The word
gets every listen that a plan could ask for. Then each plan is judged on the same answers.
"""
import argparse, concurrent.futures as cf, glob, json, os
import ear, measure, sarvam
from explore import cut
from voices import VOICES

PAD = 0.06
PLANS = {
    "one pair, more in doubt (82d0fa3)": lambda right: {"pair"} if right("whole") and right("pair") else {"pair", "alone", "plain"},
    "both pairs, more in doubt": lambda right: {"left", "right"} if right("whole") and right("left") and right("right") else {"left", "right", "alone", "plain"},
    "pair and alone, more in doubt": lambda right: {"pair", "alone"} if right("whole") and right("pair") and right("alone") else {"left", "right", "alone", "plain"},
    "everything, always": lambda right: {"left", "right", "alone", "plain"},
}


def clips(lang, scene, most):
    seen = set()
    for f in sorted(glob.glob(os.path.join(ear.REPO, "content", "scenes", f"{scene}.json"))):
        s = json.load(open(f))
        if s["lang"] != lang:
            continue
        for t in s["traps"]:
            lines = sorted({h["text"] for h in s["hints"] if "{" not in h["text"] and t["meant"] in [w.strip(".,?!।") for w in h["text"].split()]}, key=lambda l: (abs(len(l.split()) - 4), l))
            for line in lines[:most]:
                if (line, t["heard"]) not in seen:
                    seen.add((line, t["heard"]))
                    words = line.split()
                    at = [w.strip(".,?!।") for w in words].index(t["meant"])
                    said = " ".join(words[:at] + [words[at].replace(t["meant"], t["heard"])] + words[at + 1:])
                    for v in VOICES[lang]:
                        for slip in (False, True):
                            yield dict(lang=lang, line=line, text=said if slip else line, at=at, meant=t["meant"], said=t["heard"], voice=v, slip=slip)


def listens(c):
    x = sarvam.speak(c["text"], c["lang"], c["voice"])
    w = sarvam.listen(x, c["lang"], "transcribe", [], True)
    c["whole"] = ear.heard(0, w)
    plan = ear.plan(c["line"], c["lang"])
    at = [(q["start"], q["end"]) for q in ear.ask(op="report", plan=plan, heard=[c["whole"]])["words"]]
    i, n = c["at"], len(at)
    if len(plan["words"]) != len(c["line"].split()) or at[i][1] <= at[i][0]:
        return None
    ok = lambda j: 0 <= j < n and at[j][1] > at[j][0]
    say = lambda a, b, mode="verbatim": sarvam.listen(cut(x, max(0, a - PAD), b + PAD), c["lang"], mode, [], False)["text"]
    c["got"] = {"whole": c["whole"]["text"], "alone": say(*at[i]), "plain": say(*at[i], "transcribe")}
    if ok(i - 1):
        c["got"]["left"] = say(at[i - 1][0], at[i][1])
    if ok(i + 1):
        c["got"]["right"] = say(at[i][0], at[i + 1][1])
    # The pair that the ear picks: words 1 and 2, 3 and 4, and so on.
    first = "right" if i % 2 == 0 else "left"
    c["got"]["pair"] = c["got"].get(first) or c["got"].get("left") or c["got"].get("right") or c["got"]["alone"]
    return c


def verdict(c, plan):
    """The rule of the crate for one word: three listens that wrote the same near word, one against at most."""
    hear = lambda k: ear.hear(c["meant"], c["got"][k], c["lang"]) if k in c["got"] else {"same": True}
    use = plan(lambda k: bool((hear(k) or {}).get("same")))
    cuts = [h for k in use if k in c["got"] and (h := hear(k))]
    near = [h["text"] for h in cuts + [hear("whole") or {}] if h.get("near")]
    same = lambda a, b: ear.ask(op="compare", meant=a, heard=b, lang=c["lang"])["same"]
    best = max((sum(same(a, b) for b in near) for a in near), default=0)
    against = sum(h["same"] for h in cuts)
    short = ear.ask(op="plan", meant=c["meant"], lang=c["lang"]) and len(c["meant"]) <= 6
    n = 1 + sum(k in c["got"] for k in use)
    if best >= 3 and against <= (1 if short else 0):
        return "slip", n
    return ("ok" if not near and against else "unsure"), n


def the_ear(jobs, show):
    """The ear as it ships: the planted word, and every other word of the same lines."""
    def run(c):
        r, _, n, _ = measure.the_ear(sarvam.speak(c["text"], c["lang"], c["voice"]), c["line"], c["lang"])
        return c, r["words"], n
    with cf.ThreadPoolExecutor(8) as ex:
        rows = [r for r in ex.map(run, jobs) if len(r[1]) == len(r[0]["line"].split())]
    planted = [(c, ws[c["at"]]) for c, ws, _ in rows if c["slip"]]
    right = [(c, w) for c, ws, _ in rows for i, w in enumerate(ws) if not (c["slip"] and i == c["at"])]
    n = lambda xs, v: sum(w["verdict"] == v for _, w in xs)
    print(f"the ear: {n(planted, 'slip')} of {len(planted)} planted slips caught, {n(planted, 'unsure')} unsure, {n(planted, 'ok')} missed | "
          f"{n(right, 'slip')} of {len(right)} right words called a slip, {n(right, 'unsure')} unsure")
    kinds = lambda xs: ", ".join(f"{sum(w['verdict'] == 'slip' and w.get('proof') == k for _, w in xs)} {k}" for k in ("together", "alone"))
    print(f"   proof of the slips caught: {kinds(planted)} | proof against right words: {kinds(right)}")
    for v in sorted({c["voice"] for c, _ in planted}):
        own = [x for x in planted if x[0]["voice"] == v]
        print(f"   {v:26} {n(own, 'slip')} of {len(own)}")
    for five in (False, True):
        ns = [k for c, ws, k in rows if len(ws) == 5 and c["slip"] == five]
        if ns:
            print(f"   a line of 5 words {'with one slip' if five else 'said right'}: {sum(ns) / len(ns):.1f} listens ({len(ns)} lines)")
    if show:
        for name, xs, bad in (("MISS", planted, lambda w: w["verdict"] != "slip"), ("FALSE", right, lambda w: w["verdict"] == "slip")):
            for c, w in xs:
                if bad(w):
                    print("  ", name, c["voice"][:8], w["meant"], w["verdict"], w["heard"], "|", c["text"])


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("langs", nargs="*", default=["kn-IN"])
    ap.add_argument("--scene", default="*", help="one scene, for example bengaluru-auto")
    ap.add_argument("--lines", type=int, default=2, help="lines for each slip")
    ap.add_argument("--ear", action="store_true")
    ap.add_argument("--show", action="store_true")
    o = ap.parse_args()
    if o.ear:
        return the_ear([c for l in o.langs for c in clips(l, o.scene, o.lines)], o.show)
    with cf.ThreadPoolExecutor(24) as ex:
        rows = [c for c in ex.map(listens, [c for l in o.langs for c in clips(l, o.scene, o.lines)]) if c]
    # A voice can fail to say the slip. One listen that writes it is enough.
    spoken = [c for c in rows if c["slip"] and any((ear.hear(c["said"], t, c["lang"]) or {}).get("same") for t in c["got"].values())]
    right = [c for c in rows if not c["slip"]]
    print(f"{len(spoken)} slips spoken, {sum(c['slip'] for c in rows) - len(spoken)} dropped, {len(right)} said right")
    for name, plan in PLANS.items():
        a, b = [verdict(c, plan) for c in spoken], [verdict(c, plan) for c in right]
        v = lambda xs, k: sum(x[0] == k for x in xs)
        print(f"{name:36} caught {v(a, 'slip')} unsure {v(a, 'unsure')} missed {v(a, 'ok')} | said right: false {v(b, 'slip')} unsure {v(b, 'unsure')} | listens {sum(x[1] for x in a) / len(a):.1f} and {sum(x[1] for x in b) / len(b):.1f}")
        if o.show:
            for c, (k, _) in list(zip(spoken, a)) + list(zip(right, b)):
                if (k == "slip") != c["slip"]:
                    print("   ", k, c["voice"][:8], c["text"], "|", c["got"])
    print({k: round(v["rupees"], 1) for k, v in sarvam.bill().items()})


if __name__ == "__main__":
    main()
