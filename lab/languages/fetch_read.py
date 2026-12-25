"""Fetches 10 short clips of real people from sets that Sarvam did not make. No language has a computer voice here.

  Google FLEURS dev, CC BY 4.0              Assamese, Nepali, Sindhi, Urdu   read sentences
  Mozilla Common Voice 22 test, CC0 1.0     Santali                          read sentences (an unofficial copy of the set)
  Su-srota in_the_wild_test, CC BY 4.0      Sanskrit                         recited lines, phones and rooms
  RESPIN test, through Indic ASR Eval       Maithili                         read sentences on farming and money
  Meta Omnilingual ASR Corpus, CC BY 4.0    Konkani, Bodo, Kashmiri          people answer a question in their own words

The rule was fixed before anybody heard a clip or saw an answer. FLEURS: the first 60 files of the dev archive, then the
shortest with 5 words or more, each sentence once. Common Voice: one clip per person first, 4 words or more, then a second.
Sanskrit: the first of each text with 4 words or more, 3 to 10 seconds. RESPIN: the first 10 of 3 to 8 seconds with 5 words
or more. Omnilingual: the shortest answers, taken in turn from each person. No digit and no Latin letter in any reference.

    python3 -I lab/languages/fetch_read.py sat-IN sa-IN ...
"""
import concurrent.futures as cf, csv, io, json, os, re, subprocess, sys, tarfile, time, urllib.parse, urllib.request, wave

HERE = os.path.dirname(os.path.abspath(__file__))
CACHE = os.path.join(HERE, "cache")
HF = "https://huggingface.co/datasets/"
FLEURS = {"as-IN": "as_in", "ne-IN": "ne_np", "sd-IN": "sd_in", "ur-IN": "ur_pk"}
OMNI = {"kok-IN": ("gom_Deva", 10), "brx-IN": ("brx_Deva", 3), "ks-IN": ("kas_Arab", 2)}  # fewer where the answers are long


def fine(text, words=4):
    return len(text.split()) >= words and not re.search(r"[A-Za-z0-9<>०-९]", text)


def rows(d, c, s, offset=0, where=None):
    q = dict(dataset=d, config=c, split=s, offset=offset, length=100)
    if where:
        q["where"] = where
    for wait in (4, 8, 16, 0):
        try:
            u = f"https://datasets-server.huggingface.co/{'filter' if where else 'rows'}?" + urllib.parse.urlencode(q)
            with urllib.request.urlopen(u, timeout=60) as r:
                return [x["row"] for x in json.load(r)["rows"]]
        except OSError as e:
            last = e
            time.sleep(wait)
    raise last


def fleurs(lang):
    base = f"{HF}google/fleurs/resolve/main/data/{FLEURS[lang]}/"
    with urllib.request.urlopen(base + "dev.tsv", timeout=60) as r:
        text = {x[1]: x for x in (y.split("\t") for y in r.read().decode().splitlines())}
    found = []
    with urllib.request.urlopen(base + "audio/dev.tar.gz", timeout=60) as r, tarfile.open(fileobj=r, mode="r|gz") as t:
        for m in t:
            x = text.get(os.path.basename(m.name))
            if m.isfile() and x and fine(x[2], 5):
                found.append((int(x[5]) / 16000, x[0], x[2], x[6], x[1], t.extractfile(m).read()))
            if len(found) == 60:
                break
    out, seen = [], set()
    for sec, sid, ref, who, name, data in sorted(found, key=lambda f: f[0]):
        if sid not in seen and len(out) < 10 and sec >= 3:
            seen.add(sid)
            out.append(dict(source=name, speaker=f"not named ({who.lower()})", reference=ref, data=data))
    return "fleurs", out


def common_voice(lang):
    base = f"{HF}fsicoli/common_voice_22_0/resolve/main/"
    with urllib.request.urlopen(base + "transcript/sat/test.tsv", timeout=60) as r:
        t = list(csv.DictReader(io.StringIO(r.read().decode()), delimiter="\t", quoting=csv.QUOTE_NONE))
    with urllib.request.urlopen(base + "audio/sat/test/sat_test_0.tar", timeout=60) as r:
        tar = tarfile.open(fileobj=io.BytesIO(r.read()))
    files = {os.path.basename(m.name): m for m in tar if m.isfile()}
    by = {}
    for x in t:
        if x["path"] in files and fine(x["sentence"]):
            by.setdefault(x["client_id"], []).append(x)
    pick = [v[i] for i in range(10) for v in by.values() if i < len(v)][:10]
    names = {c: f"person {i + 1}" for i, c in enumerate(by)}
    return "common-voice", [dict(source=x["path"], speaker=names[x["client_id"]], reference=x["sentence"], data=tar.extractfile(files[x["path"]]).read()) for x in pick]


def sanskrit(lang):
    out, seen = [], set()
    for o in (0, 100, 200, 300):
        for i, r in enumerate(rows("prathoshap/sushrota-sanskrit-asr-data", "default", "in_the_wild_test", o)):
            if fine(r["text"]) and 3 <= r["duration"] <= 10 and r["text"] not in seen and len(out) < 10:
                seen.add(r["text"])
                out.append(dict(source=f"in_the_wild_test row {o + i}", speaker="not named", reference=r["text"], url=r["audio"][0]["src"]))
    return "sushrota", out


def respin(lang):
    r = rows("ayush-shunyalabs/Indic_ASR_Eval", "respin", "test", 0, "\"language\"='Maithili'")
    pick = [(i, x) for i, x in enumerate(r) if fine(x["transcript"], 5) and 3 <= x["duration"] <= 8][:10]
    return "respin", [dict(source=f"respin Maithili {i}", speaker="not named", reference=x["transcript"], url=x["audio"][0]["src"]) for i, x in pick]


def omni(lang):
    name, want = OMNI[lang]
    by = {}
    for s in ("test", "dev"):
        for o in (0, 100, 200):
            part = rows("facebook/omnilingual-asr-corpus", name, s, o) if (name, s) != ("brx_Deva", "dev") else []
            for x in part:
                if fine(x["raw_text"]) and x["duration"] <= 28:
                    by.setdefault(x["speaker_id"], []).append(x)
            if len(part) < 100:
                break
    for v in by.values():
        v.sort(key=lambda x: x["duration"])
    pick = [v[i] for i in range(want) for v in by.values() if i < len(v)][:want]
    return "omnilingual", [dict(source=f"{name} {x['prompt_id']} {x['segment_id']}", speaker=x["speaker_id"], reference=x["raw_text"].strip(), url=x["audio"][0]["src"]) for x in pick]


def fetch(lang):
    how = fleurs if lang in FLEURS else omni if lang in OMNI else {"sat-IN": common_voice, "sa-IN": sanskrit, "mai-IN": respin}[lang]
    kind, got = how(lang)
    folder = os.path.join(CACHE, "clips", lang, kind)
    os.makedirs(folder, exist_ok=True)
    total = 0
    for i, g in enumerate(got):
        path = os.path.join(folder, f"{i:02}.wav")
        data = g.pop("data", None)
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", "pipe:0" if data else g.pop("url"), "-ac", "1", "-ar", "16000", "-c:a", "pcm_s16le", path],
                       input=data or b"", check=True, timeout=60)
        with wave.open(path) as w:
            total += w.getnframes() / 16000
        g["clip"] = os.path.relpath(path, CACHE)
    with open(os.path.join(folder, "clips.json"), "w") as f:
        json.dump(got, f, ensure_ascii=False, indent=1)
    return lang, kind, len(got), len({g["speaker"] for g in got}), total


if __name__ == "__main__":
    with cf.ThreadPoolExecutor(3) as p:
        for x in p.map(fetch, sys.argv[1:] or [*FLEURS, *OMNI, "sat-IN", "sa-IN", "mai-IN"]):
            print("%s %s: %d clips, %d speaker names, %.1f s" % x, flush=True)
