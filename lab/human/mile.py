"""The clean sets of Kannada and Tamil: people that nobody has tuned the ear on.

    ./run.sh mile.py kn ta     streams the first part of each archive, writes the line list into the private folder (client.CLEAN) and the sound into cache/

IISc-MILE Kannada (OpenSLR 126, the test part, 5.7 GB) and Tamil (OpenSLR 127, 13.8 GB, the training part, which stands first).
Both CC BY 2.0. In each archive the texts stand first, then the recordings in mixed order.
Rule, fixed before any listen: go through the archive in its own order, take a clip when its text has 3 to 12 words and it lasts 1.5 to 6.5 seconds.
First one clip for each speaker, then second clips. Stop at 150 clips. The sets do not say who is a woman and who is a man.
"""
import io, json, os, re, sys, tarfile, time, wave
import requests
import client, corpora, sample, strict

SITES = ["https://openslr.elda.org/resources/", "https://openslr.trmal.net/resources/"]
# language: archive, source, the speaker in a file name, letters that the text may hold
SETS = {"kn": ("126/mile_kannada_test.tar.gz", "openslr-126", r"SP_\d+", r"[\u0c80-\u0cff\u200c\u200d\s.,!?]+"),
        "ta": ("127/mile_tamil_asr_corpus.tar.gz", "openslr-127", r"^[A-Z]+_\d+", r"[\u0b80-\u0bff\u200c\u200d\s.,!?]+")}
WANT, MOST = 150, 2.5e9


def get(lang):
    archive, source, speaker, letters = SETS[lang]
    code = corpora.CODES[lang]
    for site in SITES:
        r = requests.get(site + archive, stream=True, timeout=90)
        if r.ok:
            break
    r.raise_for_status()
    texts, first, second, seen, begin = {}, [], [], {}, time.time()
    with tarfile.open(fileobj=r.raw, mode="r|gz") as t:
        for m in t:
            name = os.path.basename(m.name)
            if name.endswith(".txt"):
                texts[name[:-4]] = t.extractfile(m).read().decode("utf-8-sig").strip()
            elif name.endswith(".wav") and name[:-4] in texts:
                key, text = name[:-4], texts[name[:-4]]
                who = re.search(speaker, key)[0]
                if seen.get(who, 0) < 2 and re.fullmatch(letters, text) and 3 <= len(strict.words(text, code)) <= 12 and 1.5 <= m.size / 32000 <= 6.5:
                    data = t.extractfile(m).read()
                    with wave.open(io.BytesIO(data)) as w:
                        assert (w.getframerate(), w.getnchannels(), w.getsampwidth()) == (client.RATE, 1, 2), name
                        seconds = w.getnframes() / client.RATE
                    c = dict(id=key, source=source, part=archive.split("/")[1], file=name, speaker=who, sex="", text=text, seconds=round(seconds, 2))
                    client.write(corpora.path_of(c), data)
                    (second if who in seen else first).append(c)
                    seen[who] = seen.get(who, 0) + 1
            if len(first) >= WANT or m.offset > MOST:
                break
    clips = (first + second)[:WANT]
    rows = ",\n".join(json.dumps(c, ensure_ascii=False) for c in clips)
    client.write(sample.path_of(lang + "-clean"), f'{{"lang": "{code}", "clips": [\n{rows}\n]}}\n'.encode())
    print(lang, len(texts), "texts,", len({re.search(speaker, k)[0] for k in texts}), "speakers in the archive,", len(first), "first clips,", len(second), "second,",
          len({c["speaker"] for c in clips}), "speakers chosen,", f"{m.offset / 1e9:.2f} GB read, {time.time() - begin:.0f} s", flush=True)


if __name__ == "__main__":
    for l in sys.argv[1:]:
        get(l)
