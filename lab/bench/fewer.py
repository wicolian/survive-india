"""How few listens are enough? Tries smaller plans on stored answers. No calls, no money.

    EAR_BIN=<ear_jsonl of commit b6e6950> python3 fewer.py

That commit still asks for all pairs. The ear after it asks for half of them, because of this trial.

The full plan asks for the whole line, each word with its neighbour, and two more listens to each word in doubt.
A smaller plan is the same store with some listens left out, so each plan is judged by the crate on the same sound.
Real people: Kannada OpenSLR 79, correct speech. Slips: the bench clips whose answers are all in the cache.
"""
import os
os.environ["BENCH_OFFLINE"] = "1"
import ear, measure, replay

ALONE, PLAIN = 101, 201


def first_round(plan, whole, half):
    """The listens to two words: id, and the words it holds. half: only as many as each word needs to be in one."""
    spans = {p["id"]: p["span"] for p in ear.ask(op="next", plan=plan, heard=[whole])}
    at = ear.ask(op="report", plan=plan, heard=[whole])["words"]
    holds = {k: [k - 1] + ([k] if k < len(at) and at[k]["end"] > at[k]["start"] and s[1] >= at[k]["end"] - 0.01 and s[0] < at[k]["start"] else [])
             for k, s in spans.items()}
    if not half:
        return holds
    keep, done = {}, set()
    for i in range(len(at)):
        if i not in done:
            k = i + 1 if i + 1 in holds else i
            if k in holds:
                keep[k] = holds[k]
                done.update(holds[k])
    return keep


def small(line, lang, heard, half, second):
    """The report of a smaller plan, how many listens it took, and how many it wanted that the store does not have."""
    plan, by = ear.plan(line, lang), {h["id"]: h for h in heard}
    holds = first_round(plan, by[0], half)
    got = [by[0]] + [by[k] for k in holds if k in by]
    wanted = [p["id"] for p in ear.ask(op="next", plan=plan, heard=got)] if len(got) > 1 else []
    if second != "both":
        words = ear.ask(op="report", plan=plan, heard=got)["words"]
        keep = []
        for i in (k - ALONE for k in wanted if k < PLAIN):
            meant = plan["words"][i]["meant"]
            right = sum(bool((ear.hear(meant, by[k]["text"], lang) or {}).get("same")) for k, ws in holds.items() if i in ws and k in by)
            settled = right > (1 if len(words[i]["aksharas"]) <= 3 else 0)
            keep += [] if settled and second == "open only" else [ALONE + i] if settled or second == "one" else [ALONE + i, PLAIN + i]
        wanted = keep
    got += [by[k] for k in wanted if k in by]
    return ear.ask(op="report", plan=plan, heard=got)["words"], len(holds) + 1 + len(wanted), sum(k not in by for k in wanted)


def main():
    people = [(c["text"], "kn-IN", heard) for _, c, heard, _ in replay.people("kn-IN")]
    slips = []
    for lang in measure.NAMES:
        for voices, pairs in ((2, 5), (0, 15)):
            for c in measure.clips(lang, pairs, voices):
                try:
                    measure.run(c)
                except RuntimeError:
                    continue
                slips.append(c)
    print(f"{len(people)} lines of real people, {sum(c['slip'] and c['spoken'] for c in slips)} spoken slips in {sorted({c['lang'] for c in slips})}")
    for half in (False, True):
        for second in ("both", "one if settled", "open only", "one"):
            words = [], []
            lines = calls = lost = five = fives = 0
            for text, lang, heard in people:
                r, n, miss = small(text, lang, heard, half, second)
                words[0].extend(w["verdict"] for w in r)
                lines += any(w["verdict"] == "slip" for w in r)
                calls, lost = calls + n, lost + miss
                if len(r) == 5:
                    five, fives = five + n, fives + 1
            caught = spoken = wrong = right = 0
            for c in slips:
                r, n, miss = small(c["line"], c["lang"], c["heard"], half, second)
                lost += miss
                for i, w in enumerate(r):
                    if c["slip"] and i == c["word"]:
                        spoken += c["spoken"]
                        caught += c["spoken"] and w["verdict"] == "slip"
                    else:
                        right += 1
                        wrong += w["verdict"] == "slip"
            v, t = words[0], len(words[0])
            print(f"{'half the pairs' if half else 'all pairs':14} {second:14} | people: false alarms {v.count('slip'):2} = {100 * v.count('slip') / t:.1f}% of words, "
                  f"{100 * lines / len(people):.1f}% of lines, unsure {100 * v.count('unsure') / t:.1f}% | slips caught {caught}/{spoken} = {100 * caught / max(1, spoken):.0f}%, "
                  f"false {wrong}/{right} | calls: {calls / t:.2f} a word, 5-word line {five / max(1, fives):.1f} ({fives}) | not in the store {lost}")


if __name__ == "__main__":
    main()
