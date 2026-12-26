#!/usr/bin/env python3
"""The links and the result of the rematch (docs/rematch.md). It costs nothing.

    crates/edge/rematch.py links friends          makes a code for up to 12 friends, and prints the link one time
    crates/edge/rematch.py links judges           the same for two judges, A and B. Send them after the second day
    crates/edge/rematch.py links result           the same for us: put it in REMATCH_RESULT
    REMATCH_RESULT=... crates/edge/rematch.py result [file.json]     prints the table, and saves everything as JSON

It works on the live site. With --next it is staging, and with --local PORT it is the server of crates/edge/dev.sh.
A code is only in its link: the database gets the SHA-256 of it. Nobody can print a lost link again, so make a new one.
"""
import hashlib, json, os, pathlib, secrets, subprocess, sys, time, urllib.request

REPO = pathlib.Path(__file__).resolve().parents[2]
WRANGLER = ["npx", "--yes", "wrangler@4.177.0"]
LINKS = {"friends": [("friend", "friends")], "judges": [("judge", "A"), ("judge", "B")], "result": [("result", "result")]}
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
    return "https://survive.kelashik.in", ["survive-india", "--remote"]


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


def result(site, file):
    code = os.environ.get("REMATCH_RESULT") or sys.exit("REMATCH_RESULT is not set")
    ask = urllib.request.Request(site + "/v1/rematch/result", headers={"x-rematch": code, "user-agent": "rematch"})
    r = json.load(urllib.request.urlopen(ask, timeout=30))
    pathlib.Path(file).write_text(json.dumps(r, ensure_ascii=False, indent=1))
    people = r["people"]
    judges = sorted({j for p in people for c in p["clips"] for j in c["judges"] or {}} | {j for s in r["samples"] for j in s["judges"] or {}})
    rounds = ["before", "after", "next_day"]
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
                    print(f"  {name:32}" + "".join(f"{signs(p, word, d, who):>{w}}" for d, w in zip(rounds, (9, 9, 10))))
                if mine:
                    def share(d):
                        got = "".join(s for p in mine if (s := signs(p, word, d, who)) != "did not")
                        return f"{got.count('+')} of {len(got) - got.count('.')}"
                    print(f"  {'all, with the hard L' if group else 'all, without it':32}" + "".join(f"{share(d):>{w}}" for d, w in zip(rounds, (9, 9, 10))))
            print()
    for j in judges:
        heard = [(s["truth"], (s["judges"] or {}).get(j)) for s in r["samples"]]
        heard = [(t, a[0]) for t, a in heard if a]
        twice = [a for x in [*(c for p in people for c in p["clips"]), *r["samples"]] if (a := (x["judges"] or {}).get(j)) and len(a) > 1]
        print(f"Judge {j}: computer voices right {sum(t == a for t, a in heard)} of {len(heard)}. The same answer the second time {sum(a[0] == a[1] for a in twice)} of {len(twice)}.")
    money = sum((c["ear"] or {}).get("rupees") or 0 for p in people for c in p["clips"])
    print(f"The ear on the kept recordings: ₹{money:.2f}. The practice of the word is not in it.\nAll of it is in {file}")


def main():
    args = sys.argv[1:]
    site, database = place(args)
    if args[:1] == ["links"] and len(args) == 2 and args[1] in LINKS:
        return links(site, database, args[1])
    if args[:1] == ["result"]:
        return result(site, args[1] if len(args) > 1 else "rematch-result.json")
    sys.exit(__doc__)


if __name__ == "__main__":
    main()
