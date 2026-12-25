"""Scores a folder of your own recordings against the script in record.md.

    export SARVAM_API_KEY=...
    ./run.sh score_recordings.py path/to/folder

Files are named by line: kn01.m4a, kn02.m4a ... in any sound format that ffmpeg reads.
Prints the table of REPORT.md for these recordings, then each false alarm and each missed slip.
"""
import concurrent.futures as cf, glob, json, os, re, subprocess, sys
import numpy as np
import client, corpora, measure, stats, strict

HERE = os.path.dirname(os.path.abspath(__file__))


def sound(path):
    out = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-ac", "1", "-ar", str(client.RATE), "-f", "s16le", "pipe:1"], capture_output=True, check=True).stdout
    return np.frombuffer(out, "<i2").astype(np.float32) / 32768


def score(lang, line, x):
    code = corpora.CODES[lang]
    heard = measure.the_ear(x, line["line"], code, purpose="own voice")
    return dict(line, seconds=len(x) / client.RATE, words=strict.report(line["line"], code, heard)["words"],
                first=strict.report(line["line"], code, heard[:1])["words"], text=heard[0]["text"])


def main():
    if len(sys.argv) != 2 or not os.path.isdir(sys.argv[1]):
        sys.exit("use: ./run.sh score_recordings.py path/to/folder   (a full path is best)")
    scripts = {}
    for p in glob.glob(os.path.join(HERE, "script", "*.json")):
        with open(p) as f:
            for line in json.load(f)["lines"]:
                scripts[line["id"]] = line
    jobs = []
    for p in sorted(glob.glob(os.path.join(sys.argv[1], "*"))):
        name = re.sub(r"[^a-z0-9]", "", os.path.splitext(os.path.basename(p))[0].lower())
        if name in scripts:
            jobs.append((name[:2], scripts[name], p))
        else:
            print("skipped, the name is not a line of record.md:", os.path.basename(p))
    if not jobs:
        sys.exit("no recording found. Name the files kn01.m4a, kn02.m4a and so on.")
    with cf.ThreadPoolExecutor(4) as ex:
        rows = list(ex.map(lambda j: (j[0], score(j[0], j[1], sound(j[2]))), jobs))
    pc = lambda k, n: f"{100 * k / n:.0f}% ({k} of {n})" if n else "none"
    print("\n| Language | Recordings | Words said right | False alarms | Not sure | Planted slips | Caught by the ear | Forgiven by the plain transcript |")
    print("|---|---|---|---|---|---|---|---|")
    notes = []
    for lang in sorted({l for l, _ in rows}):
        mine = [r for l, r in rows if l == lang]
        right = [(r, w) for r in mine for i, w in enumerate(r["words"]) if i != r.get("word")]
        slips = [(r, r["words"][r["word"]], r["first"][r["word"]]) for r in mine if "word" in r]
        false = [(r, w) for r, w in right if w["verdict"] == "slip"]
        caught = [r for r, w, _ in slips if w["verdict"] == "slip"]
        forgiven = [r for r, _, f in slips if f["verdict"] == "ok"]
        print(f"| {corpora.NAMES[lang]} | {len(mine)} | {len(right)} | {pc(len(false), len(right))} | {pc(sum(w['verdict'] == 'unsure' for _, w in right), len(right))} "
              f"| {len(slips)} | {pc(len(caught), len(slips))} | {pc(len(forgiven), len(slips))} |")
        notes += [f"false alarm  {r['id']}  {w['meant']} heard as {w['heard']}" for r, w in false]
        notes += [f"missed slip  {r['id']}  {r['said']} said for {r['meant']}: the ear says {w['verdict']}. Transcript: {r['text']}" for r, w, _ in slips if w["verdict"] != "slip"]
    print("\n" + "\n".join(notes) if notes else "\nno false alarm and no missed slip")


if __name__ == "__main__":
    main()
