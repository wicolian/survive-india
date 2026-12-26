"""Does a hint make Saaras hear the slip in one listen? The hint is the near word, sent as a key term with the whole line.

    ./run.sh hints.py hi ta kn

Real people. Each spliced clip holds one wrong word (splice.py). The control is the same person, who says the same line right, with
the same hint: a hint that makes Saaras write what we ask for is worth nothing. Fixed before any listen: all splices that splice.py
did not drop, except the ones where a listen to the word alone came back broken. The result is in HINTS.md..
"""
import collections, concurrent.futures as cf, json, os, sys
import client, corpora, splice, stats

HERE = os.path.dirname(os.path.abspath(__file__))
ASK = {"near": lambda r: [r["said"]], "both": lambda r: [r["meant"], r["said"]]}


def rows(lang):
    with open(os.path.join(client.CLEAN, "splices", corpora.CODES[lang] + ".jsonl")) as f:
        return [r for r in map(json.loads, f) if "heard" in r and r["check"] != "broken"]


def hosts(lang):
    with open(os.path.join(HERE, "splice-plan", corpora.CODES[lang] + ".json")) as f:
        return {m[k]["id"]: m[k] for m in json.load(f) for k in ("one", "two")}


def one(lang, r, host, how):
    code = corpora.CODES[lang]
    slip = client.read_wav(os.path.join(client.CACHE, "splices", lang, r["id"] + ".wav"))
    right = client.read_wav(corpora.path_of(host))
    wrote = lambda text: stats.wrote(text, r["meant"], r["said"], code)
    a, b = (client.listen(x, code, "transcribe", ASK[how](r), False, "hint")["text"] for x in (slip, right))
    return dict(lang=code, id=r["id"], speaker=r["speaker"], meant=r["meant"], said=r["said"], kind=r["kind"], list=r["list"], line=r["line"],
                plain=wrote(r["heard"][0]["text"]), slip=wrote(a), right=wrote(b), slipText=a, rightText=b)


def main():
    how = "both" if "--both" in sys.argv else "near"
    langs, out = [a for a in sys.argv[1:] if not a.startswith("--")], []
    for lang in langs:
        people = hosts(lang)
        corpora.fetch(list(people.values()))
        with cf.ThreadPoolExecutor(6) as ex:
            got = list(ex.map(lambda r: one(lang, r, people[r["host"]], how), rows(lang)))
        out += got
        n = lambda k, v: sum(g[k] == v for g in got)
        print(lang, how, len(got), "clips | slip shown: plain", n("plain", "said"), "hint", n("slip", "said"), "| right line, near word written", n("right", "said"),
              "right word", n("right", "meant"), f"| {client.spent():.2f} rupees in all", flush=True)
    path = os.path.join(client.CACHE, f"hints-{how}-{'-'.join(langs)}.json")
    client.write(path, json.dumps(out, ensure_ascii=False, indent=1).encode())


if __name__ == "__main__":
    main()
