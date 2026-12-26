#!/usr/bin/env python3
"""The links and the result of the rematch (docs/rematch.md). It costs nothing.

    crates/edge/rematch.py links friends          makes a code for up to 12 friends, and prints the link one time
    crates/edge/rematch.py links judges           the same for two judges, A and B. Send them after the second day
    crates/edge/rematch.py links result           the same for us: put it in REMATCH_RESULT
    REMATCH_RESULT=... crates/edge/rematch.py result [file.json]     prints the table, and saves everything as JSON
    REMATCH_RESULT=... crates/edge/rematch.py publish                 writes what the site shows: content/rematch/result.json,
                                               and the recordings of the people who said yes to that. Then build and deploy.

It works on the live site. With --next it is staging, and with --local PORT it is the server of crates/edge/dev.sh.
A code is only in its link: the database gets the SHA-256 of it. Nobody can print a lost link again, so make a new one.
"""
import base64, hashlib, json, os, pathlib, secrets, shutil, subprocess, sys, tempfile, time, urllib.request
from datetime import datetime, timedelta, timezone

REPO = pathlib.Path(__file__).resolve().parents[2]
WRANGLER = ["npx", "--yes", "wrangler@4.177.0"]
LINKS = {"friends": [("friend", "friends")], "judges": [("judge", "A"), ("judge", "B")], "result": [("result", "result")]}
LIVE = "https://survive.kelashik.in"
SIDES = {"meant": "+", "near": "-", "neither": "x", "unsure": "?", None: "."}


def place(args):
    """The address of the site, and how wrangler finds its database."""
    if "--local" in args:
        at = args.index("--local")
        port = args.pop(at + 1)
        args.pop(at)
        return f"http://localhost:{port}", ["survive-india", "--local", "--persist-to", os.environ.get("STATE", ".wrangler/mock")]
    if "--next" in args:
        args.remove("--next")
        return "https://survive-next.kelashik.in", ["survive-india-next", "--remote", "--env", "next"]
    return LIVE, ["survive-india", "--remote"]


def links(site, database, what):
    lost = [] if "localhost" in site else missing(site)
    if what == "friends" and lost:
        sys.exit("These sounds are not on the site yet, so nobody can start:\n  " + "\n  ".join(lost) + "\nMake them with web/scripts/rematch.py, and deploy.")
    rows, out = [], []
    for kind, name in LINKS[what]:
        code = secrets.token_urlsafe(18)
        rows.append(f"('{hashlib.sha256(code.encode()).hexdigest()}', '{kind}', '{name}', {int(time.time() * 1000)})")
        out.append({"friend": f"{site}/rematch/#c={code}", "judge": f"{name}: {site}/rematch/judge/#k={code}", "result": f"REMATCH_RESULT={code}"}[kind])
    sql = "INSERT INTO rematch_codes (hash, kind, name, made_at) VALUES " + ", ".join(rows)
    run = subprocess.run([*WRANGLER, "d1", "execute", *database, "--yes", "--command", sql], cwd=REPO, capture_output=True, text=True)
    if run.returncode:
        sys.exit(run.stdout + run.stderr)
    print("\n".join(out))


def missing(site):
    lines = json.loads((REPO / "content/rematch/lines.json").read_text())
    lost = []
    for audio in sorted({x["audio"] for x in [*lines["lines"].values(), *lines["samples"]]}):
        try:
            kind = urllib.request.urlopen(urllib.request.Request(site + audio, method="HEAD", headers={"user-agent": "rematch"}), timeout=20).headers["content-type"] or ""
        except OSError:
            kind = ""
        if not kind.startswith("audio/"):
            lost.append(audio)
    return lost


def sign(ear):
    if ear is None:
        return "."
    if ear["verdict"] == "slip":
        return "?" if ear.get("proof") == "alone" else "-"
    return {"ok": "+", "unsure": "?"}.get(ear["verdict"], "x")


def fetch(site):
    code = os.environ.get("REMATCH_RESULT") or sys.exit("REMATCH_RESULT is not set")
    ask = urllib.request.Request(site + "/v1/rematch/result", headers={"x-rematch": code, "user-agent": "rematch"})
    return json.load(urllib.request.urlopen(ask, timeout=30))


def result(site, file):
    r = fetch(site)
    pathlib.Path(file).write_text(json.dumps(r, ensure_ascii=False, indent=1))
    people = r["people"]
    judges = sorted({j for p in people for c in p["clips"] for j in c["judges"] or {}} | {j for s in r["samples"] for j in s["judges"] or {}})
    joined, gone = sum(x["joined"] for x in r["links"]), sum(x["deletedAll"] for x in r["links"])
    print(f"{joined} said yes. {gone} deleted everything. {sum(p['cameBack'] for p in people)} came back on the next day.")
    print("One sign for each recording:  + the word  - the near word  x neither  ? not sure  . nobody yet. The first answer of a judge counts.\n")

    def signs(p, word, day, who):
        clips = [c for c in p["clips"] if c["word"] == word and c["round"] == day]
        return "".join(sign(c["ear"]) if who == "ear" else SIDES[((c["judges"] or {}).get(who) or [None])[0]] for c in clips) or "did not"

    for title, word in [("haLLi, village: practised", "village"), ("maNe, low stool: not practised", "stool")]:
        for who in ["ear", *judges]:
            print(f"{title}. {'The ear' if who == 'ear' else 'Judge ' + who}\n  {'person':32}{'before':>9}{'after':>9}{'next day':>10}")
            for group in (False, True):
                mine = [p for p in people if p["speaksOneWithTheHardL"] == group]
                for p in mine:
                    name = f"{p['person']}{' speaks one with the hard L' if group else ''}"
                    print(f"  {name:32}" + "".join(f"{signs(p, word, d, who):>{w}}" for d, w in zip(ROUNDS, (9, 9, 10))))
                if mine:
                    def share(d):
                        got = "".join(s for p in mine if (s := signs(p, word, d, who)) != "did not")
                        return f"{got.count('+')} of {len(got) - got.count('.')}"
                    print(f"  {'all, with the hard L' if group else 'all, without it':32}" + "".join(f"{share(d):>{w}}" for d, w in zip(ROUNDS, (9, 9, 10))))
            print()
    for j in judges:
        heard = [(s["truth"], (s["judges"] or {}).get(j)) for s in r["samples"]]
        heard = [(t, a[0]) for t, a in heard if a]
        twice = [a for x in [*(c for p in people for c in p["clips"]), *r["samples"]] if (a := (x["judges"] or {}).get(j)) and len(a) > 1]
        print(f"Judge {j}: computer voices right {sum(t == a for t, a in heard)} of {len(heard)}. The same answer the second time {sum(a[0] == a[1] for a in twice)} of {len(twice)}.")
    money = sum((c["ear"] or {}).get("rupees") or 0 for p in people for c in p["clips"])
    print(f"The ear on the kept recordings: ₹{money:.2f}. The practice of the word is not in it.\nAll of it is in {file}")


# What the site shows. Everything below builds a new file from counts. It never passes on what the server sent.

ROUNDS = ["before", "after", "next_day"]
EACH_ROUND = 3
INDIA = timezone(timedelta(hours=5, minutes=30))


class Refused(Exception):
    """Nothing is written."""


def day(ms):
    return datetime.fromtimestamp(ms / 1000, INDIA).date().isoformat()


def firsts(clip):
    """The first answer of each judge who heard this clip."""
    return {judge: says[0] for judge, says in sorted((clip["judges"] or {}).items()) if says}


def finished(person):
    return sum(c["round"] == "next_day" for c in person["clips"]) >= EACH_ROUND


def counts(people, judges):
    """[right, heard] for each listener, word and round. A clip that a listener did not hear yet is not in it."""
    def by_all(c):
        heard = firsts(c).values()
        return all(x == "meant" for x in heard) if heard else None

    def by_one(judge):
        return lambda c: firsts(c)[judge] == "meant" if judge in firsts(c) else None

    def by_ear(c):
        return None if c["ear"] is None else sign(c["ear"]) == "+"

    def table(right):
        heard = lambda word, r: [x for p in people for c in p["clips"] if (c["word"], c["round"]) == (word, r) and (x := right(c)) is not None]
        return {word: {r: [sum(heard(word, r)), len(heard(word, r))] for r in ROUNDS} for word in ("village", "stool")}

    return {"people": len(people), "judges": table(by_all), "each": {j: table(by_one(j)) for j in judges}, "ear": table(by_ear)}


def split(r):
    """Those who finished the second day, apart: the sound is new to them, or their own language has it. And those who did not finish."""
    done = [p for p in r["people"] if finished(p)]
    return {
        "new": [p for p in done if not p["speaksOneWithTheHardL"]],
        "knew": [p for p in done if p["speaksOneWithTheHardL"]],
        "stopped": [p for p in r["people"] if not finished(p) and p["clips"]],
    }


def shown(r):
    """The clips for the page: both days of each person behind the first line of the page who said yes to the public site."""
    groups = split(r)
    people = [p for p in groups["new"] or groups["knew"] if p["public"] is True]
    return [[(p, c) for c in p["clips"] if c["word"] == "village" and c["round"] in ("before", "next_day")] for p in people]


def key(person, clip):
    return person["joinedAt"], clip["line"], clip["at"]


def summary(r, sounds):
    """The public file, and the recordings that belong to it. `sounds` has, for each key, the yes in the database and the WAV."""
    clips = [c for p in r["people"] for c in p["clips"]]
    judges = sorted({j for c in clips for j in firsts(c)})
    if not judges:
        raise Refused("No judge has heard a recording yet.")
    groups = {name: counts(people, judges) for name, people in split(r).items() if people}
    first = groups.get("new") or groups.get("knew")
    if first and not all(first["judges"]["village"][x][1] for x in ("before", "next_day")):
        raise Refused("The judges have not heard both days yet.")
    pairs, files = [], {}
    for n, mine in enumerate(shown(r), 1):
        pair = {"before": [], "next_day": []}
        for person, clip in mine:
            sound = sounds.get(key(person, clip))
            if not sound or sound["public"] != 1:
                raise Refused("A recording has no yes for the public site. Perhaps somebody deleted theirs just now: run it again.")
            to = pair[clip["round"]]
            name = f"{n}-{clip['round'].replace('_', '-')}-{len(to) + 1}.mp3"
            files[name] = sound["wav"]
            to.append({"line": clip["line"], "audio": f"/rematch/result/{name}", "judges": firsts(clip)})
        pairs.append(pair)
    known = {j: [s["truth"] == s["judges"][j][0] for s in r["samples"] if (s["judges"] or {}).get(j)] for j in judges}
    times = [c["at"] for c in clips]
    return {
        "note": "Made by crates/edge/rematch.py publish. Counts are [right, heard]. docs/rematch.md says what was tested.",
        "from": day(min(times)), "to": day(max(times)), "made": day(r["madeAt"]),
        "people": {"started": sum(x["joined"] for x in r["links"]), "finished": sum(map(finished, r["people"])), "deleted": sum(x["deletedAll"] for x in r["links"])},
        "notJudged": sum(not firsts(c) for c in clips), "notChecked": sum(c["ear"] is None for c in clips),
        "computerVoices": {j: [sum(x), len(x)] for j, x in known.items() if x},
        "groups": groups, "pairs": pairs,
    }, files


def write(public, files, repo):
    """The recordings first and the file last, because the page exists as soon as the file does."""
    folder, file = repo / "web/public/rematch/result", repo / "content/rematch/result.json"
    with tempfile.TemporaryDirectory() as made:
        for name, wav in files.items():
            # A new file, so nothing that a phone wrote next to the sound comes along.
            run = ["ffmpeg", "-v", "error", "-i", "pipe:0", "-map_metadata", "-1", "-fflags", "+bitexact", "-flags:a", "+bitexact", "-ac", "1", "-b:a", "64k", f"{made}/{name}"]
            subprocess.run(run, input=wav, check=True)
        file.unlink(missing_ok=True)
        shutil.rmtree(folder, ignore_errors=True)
        if files:
            shutil.copytree(made, folder)
    file.parent.mkdir(parents=True, exist_ok=True)
    file.write_text(json.dumps(public, ensure_ascii=False, indent=1) + "\n")


def recordings(database, r):
    """Reads the recordings of the page from the database, one person at a time. The question itself asks only for people with a yes."""
    sounds = {}
    for mine in shown(r):
        joined = int(mine[0][0]["joinedAt"])
        sql = f"SELECT p.made_at, p.public, c.line, c.at, c.sound FROM rematch_clips c JOIN rematch_people p ON p.id = c.person WHERE p.public = 1 AND c.round IN (0, 2) AND p.made_at = {joined}"
        run = subprocess.run([*WRANGLER, "d1", "execute", *database, "--yes", "--json", "--command", sql], cwd=REPO, capture_output=True, text=True)
        if run.returncode:
            sys.exit("The recordings did not come. Nothing is written.\n" + run.stderr)
        for row in json.loads(run.stdout)[0]["results"]:
            sounds[row["made_at"], row["line"], row["at"]] = {"public": row["public"], "wav": base64.b64decode(row["sound"])}
    return sounds


def publish(site, database, repo):
    if not shutil.which("ffmpeg"):
        sys.exit("ffmpeg is not here. Nothing is written.")
    r = fetch(site)
    try:
        public, files = summary(r, recordings(database, r))
    except Refused as why:
        sys.exit(f"{why} Nothing is written.")
    write(public, files, repo)
    print(f"content/rematch/result.json and {len(files)} recordings are written. The next build has the page /rematch/result/.")
    for n, what in [(public["notJudged"], "have no judge yet"), (public["notChecked"], "are not checked by the ear yet")]:
        if n:
            print(f"{n} recordings {what}. The page says so. To count them, wait and run this again.")


def main():
    args = sys.argv[1:]
    site, database = place(args)
    if args[:1] == ["links"] and len(args) == 2 and args[1] in LINKS:
        return links(site, database, args[1])
    if args[:1] == ["result"]:
        return result(site, args[1] if len(args) > 1 else "rematch-result.json")
    if args[:1] == ["publish"] and len(args) < 3:
        if site != LIVE and len(args) == 1:
            sys.exit("Only the live test goes into the repo. Name another folder for a try: publish FOLDER")
        return publish(site, database, pathlib.Path(args[1]) if len(args) > 1 else REPO)
    sys.exit(__doc__)


if __name__ == "__main__":
    main()
