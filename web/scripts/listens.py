"""Makes web/src/ear/listens.json: every single listen behind some of the clips in web/public/literal.

  EAR_BIN=target/release/examples/ear_jsonl python3 web/scripts/listens.py [folder of lab/bench with its cache]

POST /v1/ear gives the verdict and the number of listens, and not what each listen wrote. The bench of the ear keeps those
answers of Saaras, so "How it heard that" can show a saved check in full. The crate plans the same listens again, and each
answer comes from the cache: this script makes no call to Sarvam, and a listen that is not there stops it. The clip must
come out as the same bytes as the file on the page. `text` is what Saaras wrote, with nothing changed or left out.
"""
import json, os, re, subprocess, sys, tempfile

REPO = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "../.."))
BENCH = os.path.abspath(sys.argv[1]) if len(sys.argv) > 1 else os.path.join(REPO, "lab/bench")
EAR = os.path.abspath(os.environ.setdefault("EAR_BIN", os.path.join(REPO, "target/release/examples/ear_jsonl")))
os.environ.update(BENCH_OFFLINE="1", EAR_BIN=EAR)
sys.path.insert(0, BENCH)
import ear, measure, sarvam  # noqa: E402

# The clip, the scene, the word that is meant, the near word, the voice: the same as in literal.py.
CLIPS = [
    ("village-slip", "bengaluru-auto", "ಹಳ್ಳಿ", "ಹಲ್ಲಿ", "chetan_kn_conversation"),
    ("village-right", "bengaluru-auto", "ಹಳ್ಳಿ", "ಹಲ್ಲಿ", "chetan_kn_conversation"),
    ("milk-slip", "bengaluru-auto", "ಹಾಲು", "ಹಲ್ಲು", "chaitra_kn_conversation"),
    ("ox-slip", "delhi-auto", "बैल", "बेल", "rahul_hi_conversational"),
    ("water-slip", "delhi-auto", "जल", "जाल", "amit_hi_conversational"),
    ("rain-slip", "chennai-auto", "மழை", "மலை", "arun_ta_customer"),
    ("person-slip", "kochi-auto", "ആൾ", "ആൽ", "anagha_ml_companion"),
    ("promise-slip", "amritsar-auto", "ਪੱਕਾ", "ਪੱਖਾ", "anand_pa_customer"),
    ("taxi-slip", "kolkata-taxi", "চাই", "ছাই", "arnab_bn_conversation"),
    ("bridge-slip", "mumbai-auto", "पूल", "फूल", "nilesh_mr_conversation"),
    ("vehicle-slip", "ahmedabad-auto", "ગાડી", "ગાદી", "bhavik_gu_conversation"),
    ("old-slip", "hyderabad-auto", "పాత", "పాట", "charan_te_companion"),
    ("empty-slip", "bhubaneswar-auto", "ଖାଲି", "କାଲି", "ipsita_or_customer"),
]


def load(path):
    with open(os.path.join(REPO, path), encoding="utf-8") as f:
        return json.load(f)


def roman(text, lang):
    got = ear.ask(op="roman", text=text, meant=text, lang=lang)
    return got if isinstance(got, str) else got.get("roman") or next(iter(got.values()))


def listen_all(x, line, lang):
    """The loop of measure.the_ear, and it keeps where each listen was cut. No span: the whole clip."""
    plan, heard, spans = ear.plan(line, lang), [], {}
    while probes := ear.ask(op="next", plan=plan, heard=heard):
        for p in probes:
            spans[p["id"]] = p["span"]
            y = x if p["span"] is None else measure.cut(x, *p["span"])
            heard.append(ear.heard(p["id"], sarvam.listen(y, lang, p["mode"], p["keyterms"], p["times"])))
    return ear.ask(op="report", plan=plan, heard=heard), heard, spans


def wrote(text, meant, near, lang):
    """Which of the two words stands in the text, by the rule of the crate. A word can be cut together with a piece of the next one."""
    for word in re.split(r"\s+", text.strip(" .,?!।")):
        if ear.label(meant, word, lang) == "same":
            return "meant"
        if ear.label(near, word, lang) == "same":
            return "near"
    return None


def one(clip, scene, meant, near, voice):
    lang = load(f"content/scenes/{scene}.json")["lang"]
    pair = next(p for p in load(f"content/pairs/{lang}.json")["pairs"] if {p["a"], p["b"]} == {meant, near})
    line = pair["aCarrier" if pair["a"] == meant else "bCarrier"]
    words = line.split()
    at = words.index(meant)
    x = sarvam.speak(line if clip.endswith("right") else " ".join(words[:at] + [near] + words[at + 1:]), lang, voice)
    with tempfile.TemporaryDirectory() as d:
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-threads", "1", "-f", "s16le", "-ar", "16000", "-ac", "1", "-i", "-", "-c:a", "libmp3lame", "-b:a", "48k", f"{d}/a.mp3"],
                       input=sarvam.wav_bytes(x)[44:], check=True)
        with open(f"{d}/a.mp3", "rb") as a, open(os.path.join(REPO, f"web/public/literal/{clip}.mp3"), "rb") as b:
            assert a.read() == b.read(), clip
    report, heard, spans = listen_all(x, line, lang)
    seconds = len(x) / 16000
    short = []
    for h in heard:
        if h["id"] != 0:
            a, b = spans[h["id"]]
            a, b = max(0, a), min(seconds, b)
            held = [i for i, w in enumerate(report["words"]) if (min(b, w["end"]) - max(a, w["start"])) > 0.5 * (w["end"] - w["start"])]
            if at in held:
                short.append({"from": round(a, 2), "to": round(b, 2), "words": held, "text": h["text"], "roman": roman(h["text"], lang), "wrote": wrote(h["text"], meant, near, lang)})
    whole = next(h["text"] for h in heard if h["id"] == 0)
    w = report["words"][at]
    return {"clip": f"/literal/{clip}.mp3", "lang": lang, "seconds": round(seconds, 2), "at": at, "verdict": w["verdict"],
            "words": [{"own": w["meant"], "roman": roman(w["meant"], lang), "start": round(w["start"], 2), "end": round(w["end"], 2)} for w in report["words"]],
            "near": {"own": near, "roman": roman(near, lang)},
            "whole": {"text": whole, "roman": roman(whole, lang), "wrote": wrote(whole, meant, near, lang)},
            "count": len(heard), "short": short}


out = [one(*c) for c in CLIPS]
with open(os.path.join(REPO, "web/src/ear/listens.json"), "w", encoding="utf-8") as f:
    f.write("[\n" + ",\n".join("  " + json.dumps(o, ensure_ascii=False) for o in out) + "\n]\n")
for o in out:
    print(o["clip"], o["verdict"], o["count"], o["whole"]["wrote"], [(s["words"], s["roman"], s["wrote"]) for s in o["short"]])
os._exit(0)
