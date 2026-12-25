"""One word alone, said right by people who recorded it in their own language: how does the one-word try of the game judge them?

    ./run.sh alone.py pick kn ta      choose the files, write alone-files.json, fetch the sound into cache/ (no Sarvam call)
    ./run.sh alone.py run kn ta       listen, count, write alone.json
    ./run.sh alone.py cases kn ta     no calls: the shown half, word by word

Source: Lingua Libre on Wikimedia Commons. alone-files.json has the speaker, the licence and the address of every file. No sound is in the repository.
The word in the file name is taken as the truth. Nobody of us checked it.

Rules, fixed before any listen:
1. A file counts when its name holds one single word of 2 letters or more in the script of the language, and its licence is CC0, CC BY or CC BY-SA. No clear licence: skipped.
2. First every word of content/pairs that has a file, both sides of a pair, at most 2 speakers for one word.
3. Then other words up to 60 files (the plan was 100; Wikimedia lets us fetch about 1 file a minute, so we made it 60, still before any listen): the speakers take turns in the order of their names, each with the next file in file order, each word once.
4. Even places in the list are the shown half, odd places the hidden half. Wrong answers of the hidden half are never shown to the builder of the ear.
5. Judged as /api/drill does it: a line of one word through the whole loop of the ear. The game takes the word as right only when the verdict is "ok".
"""
import collections, concurrent.futures as cf, html, json, os, re, sys, time
import requests
import client, corpora, measure, stats, strict

HERE = os.path.dirname(os.path.abspath(__file__))
API = "https://commons.wikimedia.org/w/api.php"
SETS = {"kn": ("kan", r"[\u0c80-\u0cff\u200c\u200d]+"), "ta": ("tam", r"[\u0b80-\u0bff\u200c]+")}
WANT = 60
FILES, OUT = os.path.join(HERE, "alone-files.json"), os.path.join(HERE, "alone.json")
EAR = os.path.basename(strict.BIN).split("-")[-1]
_http = requests.Session()
_http.headers["User-Agent"] = "word-corpus-check/1.0"


def get(url, pause=2, **kw):
    """One request at a time, slowly. When the server says that it is too much, waits as long as the server asks."""
    for n in range(9):
        r = _http.get(url, timeout=60, **kw)
        time.sleep(pause)
        if r.status_code == 200:
            return r
        wait = int(r.headers.get("retry-after", 0) or 0) or 20 * (n + 1)
        print("the server says", r.status_code, "and asks to wait", wait, "s", flush=True)
        time.sleep(wait + 5)
    r.raise_for_status()
    raise RuntimeError(f"{r.status_code} from {url[:60]}")


def titles(lang):
    def make():
        out, more = [], {}
        while True:
            v = get(API, params=dict(action="query", list="categorymembers", cmtitle=f"Category:Lingua_Libre_pronunciation-{SETS[lang][0]}", cmtype="file", cmlimit=500, format="json", **more)).json()
            out += [p["title"] for p in v["query"]["categorymembers"]]
            if "continue" not in v:
                return out
            more = v["continue"]
    return corpora.kept("lingualibre-titles-" + lang, make)


def details(some):
    """Address, licence and length of each file."""
    out = {}
    for at in range(0, len(some), 40):
        v = get(API, params=dict(action="query", titles="|".join(some[at: at + 40]), prop="imageinfo", iiprop="url|extmetadata|size", iiextmetadatafilter="LicenseShortName|LicenseUrl", format="json")).json()
        for p in v["query"]["pages"].values():
            i = (p.get("imageinfo") or [{}])[0]
            m = {k: html.unescape(x["value"]) for k, x in i.get("extmetadata", {}).items()}
            out[p["title"]] = dict(licence=m.get("LicenseShortName", ""), licenceUrl=m.get("LicenseUrl", ""), page=i.get("descriptionurl", ""), sound=i.get("url", "").split("?")[0], seconds=round(i.get("duration", 0), 2))
    return out


def pick(lang):
    code, letters = corpora.CODES[lang], SETS[lang][1]
    with open(os.path.join(HERE, "..", "..", "content", "pairs", code + ".json")) as f:
        near = list(dict.fromkeys(w for p in json.load(f)["pairs"] for w in (p["a"], p["b"])))
    rows = []
    for t in titles(lang):
        m = re.fullmatch(r"File:LL-Q\d+ \(\w+\)-(.+?)-(.+)\.wav", t)
        if m and re.fullmatch(letters, m[2]) and len(strict.words(m[2], code)) == 1 and len(strict.ask(op="aksharas", meant=m[2], lang=code)) >= 2:
            rows.append(dict(title=t, speaker=m[1], word=m[2]))
    first, count = [], collections.Counter()
    for w in near:
        for r in rows:
            if r["word"] == w and count[w] < 2 and r["speaker"] not in [x["speaker"] for x in first if x["word"] == w]:
                first.append(dict(r, pair=True))
                count[w] += 1
    queues = {s: [r for r in rows if r["speaker"] == s] for s in sorted({r["speaker"] for r in rows})}
    order, seen = [], set(near)
    while any(queues.values()):
        for q in queues.values():
            while q and q[0]["word"] in seen:
                q.pop(0)
            if q:
                order.append(dict(q[0], pair=False))
                seen.add(q.pop(0)["word"])
    some = (first + order)[: WANT + 60]
    about = details([r["title"] for r in some])
    # The list first, the sound after it: the choice does not depend on the download.
    clips = [dict(r, **about[r["title"]]) for r in some if re.match(r"CC0|CC BY(-SA)? ", about[r["title"]]["licence"])][:WANT]
    for n, c in enumerate(clips):
        c.update(id=re.sub(r"\W+", "_", c["title"][5:-4])[:40] + f"_{n}", source="lingua-libre", half="hidden" if n % 2 else "shown")
        if not os.path.exists(corpora.path_of(c)):
            corpora._save(c, get(c["sound"], pause=60).content)
    with open(FILES) if os.path.exists(FILES) else open(os.devnull) as f:
        total = json.loads(f.read() or "{}")
    total[lang] = clips
    client.write(FILES, (json.dumps(total, ensure_ascii=False, indent=1) + "\n").encode())
    print(lang, len(rows), "files with one word,", len({r["speaker"] for r in rows}), "speakers in the set;", len(clips), "chosen,", sum(c["pair"] for c in clips), "of them words of our pairs,",
          len({c["speaker"] for c in clips}), "speakers chosen", dict(collections.Counter(c["licence"] for c in clips)), len(some) - len(clips), "not used", flush=True)


def answers(lang):
    return os.path.join(client.CLEAN, "answers", f"{corpora.CODES[lang]}-alone-{EAR}.json")


def kind(word):
    """The verdict, and for a slip the proof that it stands on (the ear says it since it tells a slip on the word alone from the others)."""
    return "slip, " + (word.get("proof") or "no proof given") if word["verdict"] == "slip" else word["verdict"]


def run(lang):
    code = corpora.CODES[lang]
    with open(FILES) as f:
        clips = json.load(f)[lang]
    with cf.ThreadPoolExecutor(12) as ex:
        heard = list(ex.map(lambda c: measure.the_ear(client.read_wav(corpora.path_of(c)), c["word"], code, purpose="alone"), clips))
    client.write(answers(lang), json.dumps([dict(id=c["id"], heard=h) for c, h in zip(clips, heard)], ensure_ascii=False).encode())
    got = [kind(strict.report(c["word"], code, h)["words"][0]) for c, h in zip(clips, heard)]
    count = lambda keep: dict(collections.Counter(g for c, g in zip(clips, got) if keep(c)))
    by = collections.defaultdict(list)
    for c, g in zip(clips, got):
        by[c["speaker"]].append(g)
    v = dict(ear=EAR, words=len(clips), speakers=len(by), all=count(lambda c: True), wordsOfOurPairs=count(lambda c: c["pair"]), shownHalf=count(lambda c: c["half"] == "shown"), hiddenHalf=count(lambda c: c["half"] == "hidden"),
             notOk=dict(count=sum(g != "ok" for g in got), ci95=stats.by_group([(sum(g != "ok" for g in x), len(x)) for x in by.values()])),
             slip=dict(count=sum(g.startswith("slip") for g in got), ci95=stats.by_group([(sum(g.startswith("slip") for g in x), len(x)) for x in by.values()])), listens=sum(map(len, heard)))
    with open(OUT) if os.path.exists(OUT) else open(os.devnull) as f:
        total = json.loads(f.read() or "{}")
    total[lang] = v
    client.write(OUT, (json.dumps(total, ensure_ascii=False, indent=1) + "\n").encode())
    print(lang, json.dumps(v, ensure_ascii=False), f"{client.spent():.2f} rupees in all", flush=True)


def cases(lang):
    code = corpora.CODES[lang]
    with open(FILES) as f, open(answers(lang)) as g:
        clips, heard = json.load(f)[lang], {r["id"]: r["heard"] for r in json.load(g)}
    for c in clips:
        w = strict.report(c["word"], code, heard[c["id"]])["words"][0]
        if c["half"] == "shown" and w["verdict"] != "ok":
            print(lang, kind(w), c["word"], "heard as", w["heard"], "|", " | ".join(f"{h['id']}: {h['text']}" for h in heard[c["id"]]))


if __name__ == "__main__":
    for l in sys.argv[2:]:
        dict(pick=pick, run=run, cases=cases)[sys.argv[1]](l)
