"""Makes the lines of the literal street on the home page: web/public/literal/*.mp3 and web/src/site/literal/lines.json,
and the pairs of the game "Can you fool the transcript?": web/src/site/literal/game.json

  EAR_BIN=target/release/examples/ear_jsonl python3 web/scripts/literal.py [folder of lab/bench with its cache]

Words, meanings and the answers of the drivers come from content/. The clips are computer voices (Bulbul) that the
bench of the ear made earlier, and the reports are what the ear says about those same clips. This script makes no call to
Sarvam: a clip or an answer that is not in the cache stops it. A line stays only when the ear passes every word of the
right clip and catches the wrong word in the other one.
`en` is the meaning of the whole line, with the word that changes in {braces}. It is ours, and no native speaker has checked it.
"""
import json, os, subprocess, sys

REPO = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "../.."))
BENCH = os.path.abspath(sys.argv[1]) if len(sys.argv) > 1 else os.path.join(REPO, "lab/bench")
EAR = os.path.abspath(os.environ.setdefault("EAR_BIN", os.path.join(REPO, "target/release/examples/ear_jsonl")))
os.environ.update(BENCH_OFFLINE="1", EAR_BIN=EAR)
sys.path.insert(0, BENCH)
import measure, sarvam  # noqa: E402

# id, scene, the word you mean, the word it becomes, voice, meaning of the line, the thing when it is wrong, the thing when it is right
LINES = [
    # First the lines where the transcript has the right word for the slip, then the ones where it wrote the slip too.
    ("village", "bengaluru-auto", "ಹಳ್ಳಿ", "ಹಲ್ಲಿ", "chetan_kn_conversation", "Our {village} is very far away", "lizard", "hut"),
    ("rain", "chennai-auto", "மழை", "மலை", "arun_ta_customer", "It will {rain} today", "mountain", "rain"),
    ("ox", "delhi-auto", "बैल", "बेल", "rahul_hi_conversational", "There is an {ox} on the road", "vine", "bull"),
    ("person", "kochi-auto", "ആൾ", "ആൽ", "anagha_ml_companion", "One more {person} can get in", "tree", "crowd"),
    ("milk", "bengaluru-auto", "ಹಾಲು", "ಹಲ್ಲು", "chaitra_kn_conversation", "Give me a glass of {milk}", "tooth", "milk"),
    ("promise", "amritsar-auto", "ਪੱਕਾ", "ਪੱਖਾ", "anand_pa_customer", "My promise is {firm}", "fan", "smile"),
    ("taxi", "kolkata-taxi", "চাই", "ছাই", "arnab_bn_conversation", "I {want} a taxi", "ash", "car"),
    ("bridge", "mumbai-auto", "पूल", "फूल", "nilesh_mr_conversation", "Stop after the {bridge}", "flower", "bridge"),
    ("vehicle", "ahmedabad-auto", "ગાડી", "ગાદી", "bhavik_gu_conversation", "Stop the {vehicle} here", "bed", "car"),
    ("old", "hyderabad-auto", "పాత", "పాట", "charan_te_companion", "This is an {old} vehicle", "radio", "car"),
    ("empty", "bhubaneswar-auto", "ଖାଲି", "କାଲି", "ipsita_or_customer", "The auto is {empty}", "calendar", "smile"),
]
# The letters of the word that change it, and what the mouth does for them: one short line, for beside the word. Ours too.
SOUNDS = {
    "village": ("LL", "curl your tongue back"),
    "rain": ("zh", "curl your tongue back, touch nothing"),
    "ox": ("ai", "open your mouth wider"),
    "person": ("L", "curl your tongue back"),
    "milk": ("aa", "hold it for two beats"),
    "promise": ("kk", "no puff of air"),
    "taxi": ("ch", "no puff of air"),
    "bridge": ("p", "no puff of air"),
    "vehicle": ("D", "curl your tongue back"),
    "old": ("t", "touch your teeth with your tongue"),
    "empty": ("kh", "with a puff of air"),
}
# Why you say the line to this driver. It stands above the line. Ours too.
ASKS = {
    "village": "Tell Manju how far your village is.",
    "rain": "Tell Selvam that it will rain.",
    "ox": "Warn Raju about the ox on the road.",
    "person": "Tell Biju that one more can get in.",
    "milk": "Ask Manju for a glass of milk.",
    "promise": "Tell Jassi that he can trust you.",
    "taxi": "Tell Tapan what you need.",
    "bridge": "Tell Sachin where to stop.",
    "vehicle": "Ask Bhavesh to stop here.",
    "old": "Tell Srinu that the vehicle is old.",
    "empty": "Tell Bapi that the auto is empty.",
}
# A driver whose answer to this word is already in the repo as a recording. The others answer in writing.
VOICED = {"village": "/watch/6d693d4a2f.mp3"}
# He asks you in when you said it right. It is one of his own greetings. The street is at dusk, so not the ones about the sun.
YES = {"bengaluru-auto": (1, "/watch/092b147e2f.mp3"), "kolkata-taxi": (1, None), "hyderabad-auto": (1, None)}

# The game: speech to text wrote the same line for both clips. In the last pair the ear is not sure about the wrong word.
GAME = [
    ("ox", "hi-IN", "बैल", "बेल", "rahul_hi_conversational", "There is an {ox} on the road", "slip"),
    ("rain", "ta-IN", "மழை", "மலை", "arun_ta_customer", "It will {rain} today", "slip"),
    ("water", "hi-IN", "जल", "जाल", "amit_hi_conversational", "Please drink the cold {water}", "unsure"),
]


def load(path):
    with open(os.path.join(REPO, path), encoding="utf-8") as f:
        return json.load(f)


def roman(text, lang):
    out = subprocess.run([EAR], input=json.dumps({"op": "roman", "text": text, "meant": text, "lang": lang}) + "\n", capture_output=True, text=True, check=True).stdout
    got = json.loads(out)
    return got if isinstance(got, str) else got.get("roman") or next(iter(got.values()))


def mp3(samples, path):
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-threads", "1", "-f", "s16le", "-ar", "16000", "-ac", "1", "-i", "-", "-c:a", "libmp3lame", "-b:a", "48k", path],
                   input=sarvam.wav_bytes(samples)[44:], check=True)


STATE = {code: l["state"] for code, l in load("lab/human/languages.json")["languages"].items()}


def one(id, scene, meant, heard, voice, en, wrong, right):
    place = load(f"content/scenes/{scene}.json")
    lang = place["lang"]
    pair = next(p for p in load(f"content/pairs/{lang}.json")["pairs"] if {p["a"], p["b"]} == {meant, heard})
    a, b = ("a", "b") if pair["a"] == meant else ("b", "a")
    text = pair[a + "Carrier"]
    words = text.split()
    at = words.index(meant)
    said = " ".join(words[:at] + [heard] + words[at + 1:])
    trap = next((t for t in place["traps"] if (t["meant"], t["heard"]) == (meant, heard)), None)
    clips = {}
    nth, voice_of = YES.get(scene, (0, None))
    yes = place["lines"]["greet"][nth]
    for name, spoken in (("right", text), ("slip", said)):
        x = sarvam.speak(spoken, lang, voice)
        report, listens, *_ = measure.the_ear(x, text, lang)
        got = report["words"]
        assert len(got) == len(words) and all(w["verdict"] == "ok" for i, w in enumerate(got) if name == "right" or i != at), (id, name)
        assert name == "right" or got[at]["verdict"] == "slip", (id, name)
        mp3(x, os.path.join(REPO, f"web/public/literal/{id}-{name}.mp3"))
        clips[name] = {"seconds": round(len(x) / 16000, 2), "word": [round(got[at]["start"], 3), round(got[at]["end"], 3)], "plain": listens[0]["text"]}
    letters, tip = SOUNDS[id]
    assert letters in roman(meant, lang), (id, "the word does not have these letters")
    return {
        "id": id, "ask": ASKS[id], "lang": lang, "scene": scene, "driver": place["npc"]["name"],
        "ride": {"to": place["want"]["meaning"]["en-IN"], "newcomer": place["money"]["outsider"], "fair": place["money"]["fair"]}, "gentle": STATE[lang] != "strict",
        "words": [{"own": w, "roman": roman(w, lang)} for w in words], "at": at, "en": en.replace("}", "{").split("{"),
        "meant": {"own": meant, "roman": roman(meant, lang), "en": trap and trap.get("meantMeaning") or pair[a + "Meaning"].split(",")[0]},
        "heard": {"own": heard, "roman": roman(heard, lang), "en": (trap["meaning"]["en-IN"] if trap else pair[b + "Meaning"].split(",")[0])},
        "sound": {"letters": letters, "tip": tip}, "wrong": wrong, "right": right,
        "reply": {"own": trap["line"]["text"], "en": trap["line"]["meaning"]["en-IN"], **({"audio": VOICED[id]} if id in VOICED else {})} if trap else None,
        "yes": {"own": yes["text"], "en": yes["meaning"]["en-IN"], **({"audio": voice_of} if voice_of else {})},
        "clips": clips,
    }


def pair_of_clips(id, lang, meant, heard, voice, en, verdict):
    pair = next(p for p in load(f"content/pairs/{lang}.json")["pairs"] if {p["a"], p["b"]} == {meant, heard})
    a, b = ("a", "b") if pair["a"] == meant else ("b", "a")
    text = pair[a + "Carrier"]
    at = text.split().index(meant)
    clips = {}
    for name, spoken, want in (("right", text, "ok"), ("slip", " ".join([*text.split()[:at], heard, *text.split()[at + 1:]]), verdict)):
        x = sarvam.speak(spoken, lang, voice)
        report, listens, *_ = measure.the_ear(x, text, lang)
        w = report["words"][at]
        assert w["verdict"] == want and all(o["verdict"] == "ok" for i, o in enumerate(report["words"]) if i != at), (id, name)
        assert meant in listens[0]["text"], (id, name, "the whole line shows the slip")
        path = f"web/public/literal/{id}-{name}.mp3"
        if not any(id == l[0] for l in LINES):
            mp3(x, os.path.join(REPO, path))
        # The short listens to this word. The ones to the other words say nothing about it.
        short = [l["text"].strip(" .।") for l in listens[1:] if l["id"] >= 100 or meant in l["text"] or heard in l["text"]]
        clips[name] = {"seconds": round(len(x) / 16000, 2), "word": [round(w["start"], 3), round(w["end"], 3)], "whole": listens[0]["text"], "short": short, "verdict": want}
    meaning = lambda k: pair[k + "Meaning"].split(",")[0]
    return {"id": id, "lang": lang, "en": en.replace("}", "{").split("{"), "meant": {"own": meant, "roman": roman(meant, lang), "en": meaning(a)},
            "heard": {"own": heard, "roman": roman(heard, lang), "en": meaning(b)}, "line": id if any(id == l[0] for l in LINES) else None, "clips": clips}


if __name__ == "__main__":
    os.makedirs(os.path.join(REPO, "web/public/literal"), exist_ok=True)
    os.makedirs(os.path.join(REPO, "web/src/site/literal"), exist_ok=True)
    out = [one(*x) for x in LINES]
    with open(os.path.join(REPO, "web/src/site/literal/lines.json"), "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, indent=1)
        f.write("\n")
    with open(os.path.join(REPO, "web/src/site/literal/game.json"), "w", encoding="utf-8") as f:
        json.dump([pair_of_clips(*x) for x in GAME], f, ensure_ascii=False, indent=1)
        f.write("\n")
    for x in out:
        print(x["lang"], "gentle" if x["gentle"] else "strict", " ".join(w["roman"] for w in x["words"]), "|", x["meant"]["en"], ">", x["heard"]["en"], "| plain:", x["clips"]["slip"]["plain"], "|", x["sound"]["tip"])
    sys.stdout.flush()
    os._exit(0)  # the pool of the bench keeps threads alive
