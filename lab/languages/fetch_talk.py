"""Cuts 10 short clips per language from Indic DiarBench (real people in online meetings, CC BY 4.0).

The rule was fixed before anybody heard a clip or saw an answer: take the turns in their order that are 3 to 8 seconds
long, have 5 words or more, have no noise tag, no digit and no English word, and have nobody else
talking within 0.15 seconds. The set has only one or two meetings per language, so the unit is the speaker: round one takes
one turn from each speaker, round two a second turn from each, and so on until there are 10. Where that gives fewer than
10, a wider rule fills the rest, and those clips carry "wide": true: 2 to 12 seconds, 4 words or more, and an English word
is allowed (the set writes it in the script of the language and again in Latin letters in brackets, which is removed).

    python3 -I lab/languages/fetch_talk.py as-IN ur-IN ...
"""
import concurrent.futures as cf, json, os, re, subprocess, sys, time, urllib.parse, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
CACHE = os.path.join(HERE, "cache")
SET = "sarvamai/indic-diarbench"
NAMES = {"as-IN": "Assamese", "ur-IN": "Urdu", "ne-IN": "Nepali", "kok-IN": "Konkani", "ks-IN": "Kashmiri", "sd-IN": "Sindhi",
         "sa-IN": "Sanskrit", "sat-IN": "Santali", "mni-IN": "Manipuri", "brx-IN": "Bodo", "mai-IN": "Maithili", "doi-IN": "Dogri"}
PAD, WANT = 0.15, 10


def rows(name):
    q = urllib.parse.urlencode(dict(dataset=SET, config=name, split="test", offset=0, length=100))
    for wait in (4, 8, 16, 32, 0):
        try:
            with urllib.request.urlopen("https://datasets-server.huggingface.co/rows?" + q, timeout=100) as r:
                return [x["row"] for x in json.load(r)["rows"]]
        except OSError as e:
            last = e
            time.sleep(wait)
    raise last


def turns(row, wide=False):
    """The turns of one recording that fit the rule, in time order."""
    low, high, words = (2, 12, 4) if wide else (3, 8, 5)
    t = row["annotated_transcript"]
    for a in sorted(t, key=lambda a: a["start_time"]):
        s, e, w = a["start_time"], a["end_time"], a["transcript"].strip()
        if wide:
            w = " ".join(re.sub(r"\([^()]*\)", " ", w).split())
        if not low <= e - s <= high or len(w.split()) < words or re.search(r"[<>()\[\]A-Za-z0-9]", w):
            continue
        if any(b is not a and b["start_time"] < e + PAD and b["end_time"] > s - PAD for b in t):
            continue
        yield s, e, w, a["speaker_id"]


def fetch(lang):
    data = rows(NAMES[lang])
    got = []
    for wide in (False, True):
        by, have = {}, {(g["part"], g["start"]) for g in got}
        for r in data:
            for s, e, w, who in turns(r, wide):
                g = dict(recording=r["recording_id"], part=r["sample_id"], speaker=who, start=round(max(0, s - PAD), 3),
                         end=round(e + PAD, 3), reference=w, url=r["audio"][0]["src"])
                if wide:
                    g["wide"] = True
                if (g["part"], g["start"]) not in have:
                    by.setdefault((r["recording_id"], who), []).append(g)
        got += [v[i] for i in range(WANT) for v in by.values() if i < len(v)][:WANT - len(got)]
    folder = os.path.join(CACHE, "clips", lang, "diarbench")
    os.makedirs(folder, exist_ok=True)

    def cut(i):
        g = got[i]
        path = os.path.join(folder, f"{i:02}.wav")
        subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-y", "-ss", str(g["start"]), "-t", str(round(g["end"] - g["start"], 3)), "-i", g.pop("url"),
                        "-ac", "1", "-ar", "16000", "-c:a", "pcm_s16le", path], check=True, timeout=100)
        g["clip"] = os.path.relpath(path, CACHE)

    with cf.ThreadPoolExecutor(3) as p:
        list(p.map(cut, range(len(got))))
    with open(os.path.join(folder, "clips.json"), "w") as f:
        json.dump(got, f, ensure_ascii=False, indent=1)
    return lang, len(data), len({(g["recording"], g["speaker"]) for g in got}), len(got), sum(g["end"] - g["start"] for g in got)


if __name__ == "__main__":
    with cf.ThreadPoolExecutor(2) as p:
        for x in p.map(fetch, sys.argv[1:] or list(NAMES)):
            print("%s: %d rows, %d speakers, %d clips, %.1f s" % x, flush=True)
