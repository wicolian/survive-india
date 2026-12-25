"""Makes the sample learners of the ear page: web/public/samples/<lang>/*.mp3 and web/public/samples/<lang>.json

  python3 web/scripts/samples.py http://127.0.0.1:8832 [lang ...]

A sample is a real line from content/pairs with one word swapped for its near word, spoken by a computer voice,
and the answer that the ear gave for it. A line goes in only when the ear found the planted slip and nothing else.
The count of lines tried is in the file too, so the choice is open. The key is read from SARVAM_API_KEY.
Every answer is kept in web/scripts/cache (outside git), so a second run costs nothing.
"""
import concurrent.futures as cf, difflib, hashlib, json, os, re, subprocess, sys, tempfile, time
import requests

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, "../.."))
OUT = os.path.join(REPO, "web/public/samples")
CACHE = os.path.join(HERE, "cache")
KEEP, TRY = 3, 14
VOICES = {"kn-IN": "darshan_kn_customer"}
spent = {"tts_chars": 0, "ear_seconds": 0.0, "chat_tokens": [0, 0]}

# The passage of "Read aloud". Written for this page. The second one has one word changed, and "big" is left out of it.
PASSAGE = ("In the morning Meena goes to the market with her mother. They buy bananas and flowers. Then the rain comes. "
           "They stand under a big tree and laugh. In the evening they go home by auto.")


def keep(kind, key, make, binary=False):
    os.makedirs(CACHE, exist_ok=True)
    path = os.path.join(CACHE, f"{kind}-{hashlib.sha1(key.encode()).hexdigest()[:20]}")
    if not os.path.exists(path):
        data = make()
        with open(path + ".part", "wb") as f:
            f.write(data if binary else json.dumps(data, ensure_ascii=False).encode())
        os.replace(path + ".part", path)
    with open(path, "rb") as f:
        return f.read() if binary else json.load(f)


def sarvam(path, body):
    r = requests.post("https://api.sarvam.ai" + path, json=body, timeout=90,
                      headers={"api-subscription-key": os.environ["SARVAM_API_KEY"]})
    if not r.ok:
        raise RuntimeError(f"{path} {r.status_code} {r.text[:300]}")
    return r


def voices(lang):
    """A wrong name makes the server list every voice it has."""
    def ask():
        r = requests.post("https://api.sarvam.ai/text-to-speech/stream", timeout=30,
                          headers={"api-subscription-key": os.environ["SARVAM_API_KEY"]},
                          json={"text": "a", "language_code": lang, "model": "bulbul:v4-flash", "speaker": "nobody"})
        return sorted(set(re.findall(r"[a-z]+_[a-z]{2}_[a-z_]+", r.text)))
    names = keep("voices", "all", ask)
    code = lang[:2] if lang != "od-IN" else "o[dr]"
    mine = [n for n in names if re.search(rf"_{code}_", n)]
    return VOICES.get(lang) or next((n for n in mine if n.endswith("customer")), mine[0] if mine else None)


def speak(text, lang, pace=1.0):
    def make():
        spent["tts_chars"] += len(text)
        return sarvam("/text-to-speech/stream", {"text": text, "language_code": lang, "model": "bulbul:v4-flash",
                                                 "speaker": voices(lang), "pace": pace, "output_audio_codec": "wav"}).content
    return keep("say", f"{lang}|{voices(lang)}|{pace}|{text}", make, binary=True)


def ff(data, *args):
    with tempfile.TemporaryDirectory() as d:
        a, b = os.path.join(d, "a"), os.path.join(d, "b")
        open(a, "wb").write(data)
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", a, "-ac", "1", "-ar", "16000", *args, b], check=True)
        return open(b, "rb").read()


def ear(api, wav, text, lang):
    def ask():
        spent["ear_seconds"] += len(wav) / 32000
        for wait in (3, 6, 12, 0):  # other people use the same account
            r = requests.post(api + "/v1/ear", data={"text": text, "lang": lang, "ui": "en-IN"},
                              files={"audio": ("line.wav", wav, "audio/wav")}, timeout=60)
            if r.status_code != 503:
                break
            time.sleep(wait)
        if not r.ok:
            raise RuntimeError(f"ear {r.status_code} {r.text[:200]}")
        return r.json()
    return keep("ear", f"{os.environ.get('EAR_ROUND', '1')}|{lang}|{text}|{hashlib.sha1(wav).hexdigest()}", ask)


def one_line(api, lang, p):
    said = p["aCarrier"].replace(p["a"], p["b"], 1)
    if said == p["aCarrier"]:
        return None
    raw = speak(said, lang)
    mp3 = ff(raw, "-c:a", "libmp3lame", "-b:a", "48k", "-f", "mp3")
    report = ear(api, ff(mp3, "-f", "wav", "-c:a", "pcm_s16le"), p["aCarrier"], lang)
    bad = [w for w in report["words"] if w["verdict"] != "ok"]
    hit = len(bad) == 1 and bad[0]["verdict"] == "slip" and p["a"] in bad[0]["meant"] and bool(bad[0].get("slip", {}).get("heardMeaning"))
    caught = any(w["verdict"] == "slip" and p["a"] in w["meant"] for w in report["words"])
    return {"text": p["aCarrier"], "said": said, "mp3": mp3, "report": report, "hit": hit, "caught": caught, "kind": p["kind"]}


def passage(api, lang, name):
    ask = (f"Translate this short passage into simple spoken {name}, in {name} script, for a child in class 3. Use easy everyday "
           f"words and short sentences, about 25 to 30 words in all. Write no digits and no Latin letters.\n\n{PASSAGE}\n\n"
           "Answer with one JSON object with three filled strings, and nothing else. `passage` is the translation. `changed` is exactly the same text, letter for letter, but the word for "
           "bananas is replaced by the word for mangoes. `meaning` is an English translation of `passage`.")

    def make():
        r = sarvam("/v1/chat/completions", {"model": "sarvam-105b", "temperature": 0.2, "reasoning_effort": None, "max_tokens": 1500,
                                            "messages": [{"role": "user", "content": ask}]}).json()
        spent["chat_tokens"][0] += r["usage"]["prompt_tokens"]; spent["chat_tokens"][1] += r["usage"]["completion_tokens"]
        text = r["choices"][0]["message"]["content"]
        got = json.loads(text[text.index("{"):text.rindex("}") + 1])
        if not (got.get("passage") and got.get("changed") and got.get("meaning")):
            raise RuntimeError(f"no passage: {text[:200]}")
        return got
    got = keep("passage", lang + ask, make)
    a, b = got["passage"].split(), got["changed"].split()
    diff = [o for o in difflib.SequenceMatcher(None, a, b, autojunk=False).get_opcodes() if o[0] != "equal"]
    # Leave out one word of the second half as well: a reader skips a word.
    skip = next((i for i in range(len(b) * 6 // 10, len(b) - 1) if len(b[i]) > 1 and b[i][-1] not in ".।,?!"), None)
    said = " ".join(w for i, w in enumerate(b) if i != skip)
    raw = speak(said, lang, 0.9)
    mp3 = ff(raw, "-c:a", "libmp3lame", "-b:a", "40k", "-f", "mp3")
    report = ear(api, ff(mp3, "-f", "wav", "-c:a", "pcm_s16le"), got["passage"], lang)
    return {"text": got["passage"], "meaning": got["meaning"], "said": said, "mp3": mp3, "report": report,
            "planted": {"changed": [" ".join(a[o[1]:o[2]]) + " > " + " ".join(b[o[3]:o[4]]) for o in diff], "skipped": b[skip] if skip else None}}


NAMES = {"kn-IN": "Kannada", "hi-IN": "Hindi", "ta-IN": "Tamil", "te-IN": "Telugu", "ml-IN": "Malayalam",
         "mr-IN": "Marathi", "bn-IN": "Bengali", "gu-IN": "Gujarati", "pa-IN": "Punjabi", "od-IN": "Odia"}


def language(api, lang):
    path = os.path.join(REPO, "content/pairs", lang + ".json")
    pairs = json.load(open(path))["pairs"] if os.path.exists(path) else []
    seen, chosen = set(), []
    for p in pairs:
        if p["a"] not in seen and 3 <= len(p["aCarrier"].split()) <= 6:
            seen.add(p["a"]); chosen.append(p)
    with cf.ThreadPoolExecutor(3) as pool:
        lines = [x for x in pool.map(lambda p: one_line(api, lang, p), chosen[:TRY]) if x]
    good, kinds = [], set()
    for x in sorted((x for x in lines if x["hit"]), key=lambda x: len(x["text"].split()) == 3):
        if len(good) < KEEP:
            good.append(x)
    read = passage(api, lang, NAMES[lang])
    folder = os.path.join(OUT, lang)
    os.makedirs(folder, exist_ok=True)
    for i, x in enumerate(good):
        open(os.path.join(folder, f"{i + 1}.mp3"), "wb").write(x.pop("mp3"))
    open(os.path.join(folder, "read.mp3"), "wb").write(read.pop("mp3"))
    doc = {"lang": lang, "voice": voices(lang), "tried": len(lines), "caught": sum(x["caught"] for x in lines),
           "lines": [{k: x[k] for k in ("text", "said", "report")} | {"audio": f"{i + 1}.mp3"} for i, x in enumerate(good)],
           "passage": {k: read[k] for k in ("text", "said", "report")} | {"audio": "read.mp3"}}
    json.dump(doc, open(os.path.join(OUT, lang + ".json"), "w"), ensure_ascii=False, separators=(",", ":"))
    v = [w["verdict"] for w in read["report"]["words"]]
    return (f"{lang} voice {voices(lang)}: planted {len(lines)}, caught {doc['caught']}, clean hits {sum(x['hit'] for x in lines)}, kept {len(good)}\n"
            + "".join(f"   {x['text']}  said: {x['said']}\n" for x in good)
            + f"   passage: {read['text']}\n   means: {read['meaning']}\n   planted: {read['planted']}\n   ear: {len(v)} words, "
            + ", ".join(f"{k} {v.count(k)}" for k in dict.fromkeys(v)) + ": "
            + " ".join(f"{w['meantRoman']}={w['verdict']}({w['heardRoman']})" for w in read["report"]["words"] if w["verdict"] != "ok")
            + f" in {read['report']['ms']} ms")


if __name__ == "__main__":
    api, langs = sys.argv[1], sys.argv[2:] or list(NAMES)
    with cf.ThreadPoolExecutor(2) as pool:
        jobs = {l: pool.submit(language, api, l) for l in langs}
        for l, j in jobs.items():
            try:
                print(j.result(), flush=True)
            except Exception as e:
                print(l, "FAILED", repr(e)[:400], flush=True)
    rupees = spent["tts_chars"] * 0.002 + spent["chat_tokens"][0] * 1e-5 + spent["chat_tokens"][1] * 2.5e-5
    print("spent", spent, f"rupees without the ear's own calls: {rupees:.2f}")
