"""Real slips by real people: children who learn to read Hindi and Marathi, with what each child said written down by a person.

    ./run.sh readnet.py             download, listen, write readnet.json
    ./run.sh readnet.py --cached    count again from the answers on disk, no calls

ReadNet by the Pratham Education Foundation, CC BY-NC 4.0, no login. Each child reads one known word (the ASER reading test).
A slip clip: the person who listened wrote another single word. A right clip: the same word, read right by another child.
The licence does not allow commercial use, and these are children. So this is only a measurement: no sound, no clip id and no list of
the set goes into the repository. readnet.json holds counts and at most 15 single words as examples, and the clips go to Sarvam speech-to-text only.
"""
import argparse, collections, concurrent.futures as cf, csv, hashlib, json, os, re, subprocess, unicodedata
import numpy as np
import requests
import client, measure, stats, strict

HERE, FOLDER = os.path.dirname(os.path.abspath(__file__)), os.path.join(client.CACHE, "readnet")
PAGE = "https://huggingface.co/datasets/PrathamOrgAI/ReadNet/resolve/main/"
SETS = {"hi": ("HI_Words.csv", 120), "mr": ("MR_Words.csv", 60)}
order = lambda s: hashlib.sha256(s.encode()).hexdigest()


def get(url, path):
    if not os.path.exists(path):
        r = requests.get(url, timeout=60)
        r.raise_for_status()
        client.write(path, r.content)
    return path


def plain(word):
    """Marks that people write or leave out for the same sound: the dot under a letter, and the two ways to write a nasal vowel."""
    return unicodedata.normalize("NFD", word).replace("\u093c", "").replace("\u0901", "\u0902")


def steps(a, b):
    """How many letters or vowel signs to change, add or drop."""
    row = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        last, row[0] = row[0], i
        for j, y in enumerate(b, 1):
            last, row[j] = row[j], min(row[j] + 1, row[j - 1] + 1, last + (x != y))
    return row[-1]


def choose(lang):
    """Only the person who listened decides what a slip is, not the ear.
    Slips in hash order, one for each child and at most 6 for each word, each with a right clip of the same word. Before any listen."""
    name, want = SETS[lang]
    code, items = lang + "-IN", collections.defaultdict(list)
    with open(get(PAGE + name, os.path.join(FOLDER, name)), encoding="utf-8-sig") as f:
        for url, text in list(csv.reader(f))[1:]:
            m = re.search(r"/([0-9a-f-]{36})_([A-Z]+_S\d+_WD_\d+)", url)
            if m:
                items[m[2]].append((url, m[1], text.strip(" ।.,\"")))
    slips, right = [], {}
    for item, rows in items.items():
        word, n = collections.Counter(t for _, _, t in rows).most_common(1)[0]
        if n < 0.5 * len(rows) or n < 5 or len(strict.words(word, code)) != 1:
            continue  # the word on the card is not sure
        right[item] = sorted((r for r in rows if r[2] == word), key=lambda r: order(r[0]))
        for r in rows:
            clean = re.fullmatch(r"[\u0900-\u097f]+", r[2]) and len(strict.words(r[2], code)) == 1
            if clean and plain(word) != plain(r[2]):
                slips.append((item, word, r))
    out, kids, used = [], set(), collections.Counter()
    for item, word, r in sorted(slips, key=lambda s: order(s[2][0])):
        if len(out) == 2 * want:
            break
        if r[1] in kids or used[item] == 6:
            continue
        pair = next((q for q in right[item] if q[1] not in kids), None)
        if pair is None:
            continue
        used[item] += 1
        kids |= {r[1], pair[1]}
        near = steps(plain(word), plain(r[2])) == 1
        out += [dict(url=r[0], word=word, said=r[2], slip=True, near=near), dict(url=pair[0], word=word, said=word, slip=False, near=near)]
    return out


def one(c, code):
    path = get(c["url"], os.path.join(FOLDER, "audio", os.path.basename(c["url"])))
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-ac", "1", "-ar", str(client.RATE), "-f", "s16le", "pipe:1"], capture_output=True, check=True).stdout
    x = np.frombuffer(raw, "<i2").astype(np.float32) / 32768
    if len(x) > 12 * client.RATE:
        return None
    heard = measure.the_ear(x, c["word"], code, purpose="readnet")
    full, first = strict.report(c["word"], code, heard)["words"][0], strict.report(c["word"], code, heard[:1])["words"][0]
    texts = [h["text"] for h in heard]
    named = any(v and v["same"] for v in (strict.hear(c["said"], t, code) for t in texts if t))
    return dict(c, ear=full["verdict"], line=first["verdict"], heard=full["heard"], texts=texts, named=named)


def count(rows):
    c = lambda k: dict(collections.Counter(r[k] for r in rows))
    n = len(rows)
    out = dict(clips=n, ear=c("ear"), plain=c("line"))
    for k in ("ear", "line"):
        hits = sum(r[k] == "slip" for r in rows)
        out["earSlip" if k == "ear" else "plainSlip"] = dict(rate=stats.rate(hits, n), ci95=stats.wilson(hits, n))
    ok = sum(r["line"] == "ok" for r in rows)
    out["plainWroteTheCardWord"] = dict(rate=stats.rate(ok, n), ci95=stats.wilson(ok, n))
    out["someListenWroteWhatThePersonWrote"] = sum(r["named"] for r in rows)
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--cached", action="store_true")
    client.cached_only = ap.parse_args().cached
    examples = collections.defaultdict(list)
    v = dict(ear=strict.VERSION, note="Real children who learn to read their school language. Counts only.", languages={})
    for lang in SETS:
        clips, rows, lost = choose(lang), [], 0
        with cf.ThreadPoolExecutor(8) as ex:
            for job in [ex.submit(one, c, lang + "-IN") for c in clips]:
                try:
                    r = job.result()
                    rows += [r] if r else []
                    lost += r is None
                except (RuntimeError, OSError, subprocess.CalledProcessError, client.OutOfMoney, client.NotCached):
                    lost += 1
        slips = [r for r in rows if r["slip"]]
        v["languages"][lang] = dict(children=len(rows), lost=lost, slips=count(slips), nearSlips=count([r for r in slips if r["near"]]),
                                    farSlips=count([r for r in slips if not r["near"]]), right=count([r for r in rows if not r["slip"]]))
        client.write(os.path.join(stats.CLEAN, "readnet", lang + "-rows.json"), json.dumps(rows, ensure_ascii=False, indent=0).encode())
        for r in rows:
            k = ("caught" if r["ear"] == "slip" else "missed" if r["ear"] == "ok" else None) if r["slip"] else ("falseAlarms" if r["ear"] == "slip" else None)
            if k:
                examples[k].append(dict(lang=lang, card=r["word"], person=r["said"], ear=r["heard"] or r["texts"][0], plain=r["texts"][0].strip(" ।.")))
        print(lang, json.dumps(v["languages"][lang]), f"{client.spent():.1f} rupees", flush=True)
    v["examples"] = {k: x[:5] for k, x in examples.items()}  # Hindi first, in the order of the test
    client.write(os.path.join(HERE, "readnet.json"), (json.dumps(v, indent=1) + "\n").encode())


if __name__ == "__main__":
    main()
