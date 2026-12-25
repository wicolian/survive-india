"""False alarms on the words that the ear listens to harder. Since ba11efc a word with a known near word (crates/ear/src/known.txt)
is heard alone from the start, and that listen can outvote its neighbours. In the clean Kannada set only 11 of 1200 words are such words,
so that set cannot show what the change costs. This one can.

    ./run.sh known.py pick kn ta                             choose the recordings and fetch the sound (one pass of up to 3.7 GB, nothing big is kept)
    EAR_BIN=cache/bin/ear-34b6deb ./run.sh known.py run kn ta   listen with one version of the ear, count, write known.json

Real people, IISc-MILE (OpenSLR 126 and 127), who read the right word. Nobody tuned the ear on them.
Rule, fixed before any listen: go through the archive in its own order, take a clip when its text has 3 to 12 words, one of them is in
known.txt, it lasts 1.5 to 6.5 seconds and it is not in the clean set. At most 2 clips for each speaker and 6 for each word. Stop at 80 clips or after 3.7 GB,
because the server gives a long download very slowly after that. Kannada had 35 clips then. So Kannada goes on with FLEURS (Google, CC BY 4.0), dev and then test, in the order
of its lists: a line with such a word, up to 12 seconds, at most 2 recordings of one sentence and 6 for each word. FLEURS gives no speaker ids.
Also fixed before any result: `cases` shows wrong answers only from the clips at an even place in the list. Whoever builds the ear may see those.
The clips at an odd place are never shown, so they can test a new rule that was made after the cases were read.

    ./run.sh known.py cases kn ta                            no calls: the shown half, word by word; the counts of the two halves apart
"""
import collections, concurrent.futures as cf, io, json, os, re, sys, tarfile, wave
import requests
import client, corpora, measure, mile, sample, stats, strict

HERE = os.path.dirname(os.path.abspath(__file__))
WANT, FOR_WORD, FOR_SPEAKER, MOST = 80, 6, 2, 3.7e9
OUT = os.path.join(HERE, "known.json")
EAR = os.path.basename(strict.BIN).split("-")[-1]  # the commit of the ear in use


def known(code):
    with open(os.path.join(HERE, "..", "..", "crates", "ear", "src", "known.txt")) as f:
        rows = [x.split() for x in f if x.startswith(code)]
    return {w for r in rows for w in r[1:]}


def path(lang, folder):
    return os.path.join(client.CLEAN, folder, corpora.CODES[lang] + "-known.json")


def pick(lang):
    archive, source, speaker, letters = mile.SETS[lang]
    code = corpora.CODES[lang]
    near, used = known(code), {c["id"] for c in sample.load(lang + "-clean")}
    r = next(r for r in (requests.get(s + archive, stream=True, timeout=90) for s in mile.SITES) if r.ok)
    texts, people, words, clips = {}, collections.Counter(), collections.Counter(), []
    with tarfile.open(fileobj=r.raw, mode="r|gz") as t:
        for m in t:
            name = os.path.basename(m.name)
            key = name[:-4]
            if name.endswith(".txt"):
                texts[key] = t.extractfile(m).read().decode("utf-8-sig").strip()
            elif name.endswith(".wav") and key in texts and key not in used:
                text, who = texts[key], re.search(speaker, key)[0]
                ws = strict.words(text, code) if re.fullmatch(letters, text) else []
                at = [i for i, w in enumerate(ws) if w in near and words[w] < FOR_WORD]
                if at and 3 <= len(ws) <= 12 and 1.5 <= m.size / 32000 <= 6.5 and people[who] < FOR_SPEAKER:
                    data = t.extractfile(m).read()
                    with wave.open(io.BytesIO(data)) as w:
                        assert (w.getframerate(), w.getnchannels(), w.getsampwidth()) == (client.RATE, 1, 2), name
                    c = dict(id=key, source=source, part=archive.split("/")[1], file=name, speaker=who, sex="", text=text, words=at)
                    client.write(corpora.path_of(c), data)
                    clips.append(c)
                    people[who] += 1
                    words.update({ws[i] for i in at})
            if len(clips) >= WANT or m.offset > MOST:
                break
    if lang == "kn":
        corpora.FLEURS["kn"], lines = "kn_in", collections.Counter()
        more = [c for part in ("dev", "test") for c in corpora.fleurs("kn") if c["part"].endswith(part) and c["seconds"] <= 12]
        for c in more:
            ws = strict.words(c["text"], code)
            at = [i for i, w in enumerate(ws) if w in near and words[w] < FOR_WORD]
            if at and len(clips) < WANT and lines[c["sentence"]] < 2:
                clips.append(dict(c, speaker="fleurs_" + c["id"], words=at))
                lines[c["sentence"]] += 1
                people[c["id"]] += 1
                words.update({ws[i] for i in at})
        corpora.fetch(clips)
    client.write(path(lang, "clips"), json.dumps(clips, ensure_ascii=False).encode())
    print(lang, len(clips), "clips,", len(people), "speakers,", len(words), "different words,", f"{m.offset / 1e9:.2f} GB read", flush=True)


def run(lang):
    code = corpora.CODES[lang]
    with open(path(lang, "clips")) as f:
        clips = json.load(f)

    def one(c):
        x = client.read_wav(corpora.path_of(c))
        return c, measure.the_ear(x, c["text"], code, purpose="known", only=set(c["words"]))
    with cf.ThreadPoolExecutor(12) as ex:
        rows = list(ex.map(one, clips))
    client.write(path(lang, "answers").replace(".json", f"-{EAR}.json"), json.dumps([dict(id=c["id"], heard=h) for c, h in rows], ensure_ascii=False).encode())
    by, verdicts, listens, half = collections.defaultdict(list), collections.Counter(), 0, [collections.Counter(), collections.Counter()]
    for n, (c, heard) in enumerate(rows):
        got = strict.report(c["text"], code, heard)["words"]
        listens += len(heard)
        for i in c["words"]:
            v = "asked" if stats.asks(got[i]) else got[i]["verdict"]
            verdicts[v] += 1
            by[c["speaker"]].append(v)
            half[n % 2][v] += 1
    n = sum(verdicts.values())
    rate = lambda v: dict(count=verdicts[v], rate=stats.rate(verdicts[v], n), ci95=stats.by_group([(x.count(v), len(x)) for x in by.values()]))
    total = json.load(open(OUT)) if os.path.exists(OUT) else {}
    total.setdefault(lang, {})[EAR] = dict(clips=len(rows), speakers=len(by), words=n, differentWords=len({strict.words(c["text"], code)[i] for c in clips for i in c["words"]}),
                                                     blamed=rate("slip"), askedOnceMore=rate("asked"), unsure=rate("unsure"), missing=verdicts["missing"], ok=verdicts["ok"], listens=listens,
                                                     halves=dict(shown=dict(half[0]), hidden=dict(half[1])))
    client.write(OUT, (json.dumps(total, indent=1) + "\n").encode())
    print(lang, EAR, json.dumps(total[lang][EAR]), f"{client.spent():.2f} rupees in all", flush=True)


def cases(lang):
    code = corpora.CODES[lang]
    with open(path(lang, "clips")) as f:
        clips = json.load(f)
    with open(path(lang, "answers").replace(".json", f"-{EAR}.json")) as f:
        rows = {r["id"]: r["heard"] for r in json.load(f)}
    half = [collections.Counter(), collections.Counter()]
    for n, c in enumerate(clips):
        got, ws = strict.report(c["text"], code, rows[c["id"]])["words"], strict.words(c["text"], code)
        for i in c["words"]:
            half[n % 2][got[i]["verdict"]] += 1
            if n % 2 == 0 and got[i]["verdict"] != "ok":
                name = {0: "line", 1 + i: "with next", i: "with last", 101 + i: "alone", 201 + i: "alone, plain", 301 + i: "alone, tight"}
                print(lang, got[i]["verdict"], ws[i], "heard as", got[i]["heard"], "|", " | ".join(f"{name[h['id']]}: {h['text']}" for h in sorted(rows[c["id"]], key=lambda h: h["id"]) if h["id"] in name))
    print(lang, EAR, "shown half", dict(half[0]), "hidden half", dict(half[1]))


if __name__ == "__main__":
    for l in sys.argv[2:]:
        dict(pick=pick, run=run, cases=cases)[sys.argv[1]](l)
