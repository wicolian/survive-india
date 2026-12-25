"""One pass over every route of a running edge, good requests and bad ones. Use it after a deploy.

    python3 crates/edge/eval/check.py --edge https://survive-india-next.example.workers.dev
    python3 crates/edge/eval/check.py --voices http://127.0.0.1:8821      # local, with the mock

Each line is ok, FAIL or LIMIT. LIMIT: a money limit refused the request, so nothing is known about that route.
Against the real Sarvam one pass costs about 2 rupees. With --full it does another check, and it disturbs everybody who
uses the same Sarvam key for a minute.
"""
import argparse, collections, concurrent.futures, io, os, sys, threading, time, urllib.request, wave
from play import LAST, NAME, Voices, call, patient, read, whole

LINE = "ನಮ್ಮ ಹಳ್ಳಿ ತುಂಬಾ ದೂರ ಇದೆ"
SLIP = LINE.replace("ಹಳ್ಳಿ", "ಹಲ್ಲಿ")
PASSAGE = " ".join([LINE, "ಮನೆ ಹತ್ತಿರ ಒಂದು ದೊಡ್ಡ ಮರ ಇದೆ", "ಬೆಳಗ್ಗೆ ಅಮ್ಮ ಕಾಫಿ ಮಾಡ್ತಾರೆ", "ನಾನು ಬಸ್ ಹತ್ತಿ ಕೆಲಸಕ್ಕೆ ಹೋಗ್ತೀನಿ",
                    "ಸಂಜೆ ಮಳೆ ಬಂದ್ರೆ ಆಟೋ ಸಿಗಲ್ಲ", "ಆಮೇಲೆ ಮನೆಗೆ ಬಂದು ಊಟ ಮಾಡ್ತೀನಿ"])
bad = limited = 0


def check(name, ok, seen=""):
    """A money limit says nothing about the route, so it is a result of its own."""
    global bad, limited
    if not ok and getattr(LAST, "limit", None):
        limited += 1
        return print(f"LIMIT {name}   not checked: {LAST.limit}")
    bad += not ok
    print(("ok   " if ok else "FAIL ") + name + (f"   {seen}" if seen != "" else ""))


def wav(samples, rate=16000):
    b = io.BytesIO()
    with wave.open(b, "wb") as w:
        w.setnchannels(1), w.setsampwidth(2), w.setframerate(rate)
        w.writeframes(samples)
    return b.getvalue()


def full(edge, slip):
    """Uses up the listens of the Sarvam account, and then sends a line with a slip that the ear hears when it is quiet."""
    fields = {"model": "saaras:v4", "language_code": "kn-IN", "mode": "transcribe"}
    second = whole(slip[:32000])
    seen, stop = collections.Counter(), threading.Event()

    def listen():
        while not stop.is_set() and seen[200] < 160:
            s, _, _, _ = call("https://api.sarvam.ai/speech-to-text", fields, {"file": second}, sarvam=os.environ["SARVAM_API_KEY"])
            seen[s] += 1

    answers = []
    with concurrent.futures.ThreadPoolExecutor(24) as pool:
        for _ in range(24):
            pool.submit(listen)
        for _ in range(60):
            if seen[429] > 20:
                break
            time.sleep(0.25)
        for _ in range(6):
            s, body, _, _ = call(edge + "/v1/ear", {"text": LINE, "lang": "kn-IN", "ui": "en-IN"}, {"audio": slip})
            answers.append((s, read(s, body)))
        stop.set()
    said = [(r.get("error"), r.get("lost"), [w["verdict"] for w in r.get("words", [])]) for _, r in answers]
    check("the limit was full", seen[429] > 20 and any(e == "busy" or lost for e, lost, _ in said), dict(seen))
    good = lambda e, lost, words: e == "busy" or words[1] == "slip" or (words[1] == "unsure" and lost > 0)
    check("a full limit: busy, or unsure with `lost`, and never ok", all(good(*x) for x in said), said)


def main():
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument("--edge", default="http://127.0.0.1:8820")
    a.add_argument("--voices", default="https://api.sarvam.ai")
    a.add_argument("--full", action="store_true", help="only this: what the ear says while the minute of the Sarvam account is full (about 1.5 rupees)")
    a = a.parse_args()
    mock = a.voices.startswith("http://127.")
    say = lambda text, pace=1.0: Voices(a.voices).say(text, "kn-IN", "chaitra_kn_conversation", pace)[0]

    def post(path, fields, files=None):
        s, body, _, ms = patient(a.edge + path, fields, files or {})
        return s, body if path == "/api/voice" and s == 200 else read(s, body), round(ms)

    def refused(name, status, kind, answer):
        s, body, _ = answer
        check(name, s == status and body.get("error") == kind and body.get("message"), f"{s} {body}" if s != status else "")

    if a.full:
        full(a.edge, say(SLIP))
        return bad

    s, body, _, _ = call(a.edge + "/api/scenes?ui=en-IN")
    scenes = read(s, body)
    check("the scenes", s == 200 and scenes, [x["id"] for x in scenes])

    s, body, _, _ = call(a.edge + "/v1/open")
    check("the street is open", s == 200 and read(s, body)["open"], read(s, body))

    ear = lambda text, audio, **f: post("/v1/ear", {"text": text, "lang": "kn-IN", "ui": "en-IN", **f}, {"audio": audio})
    s, r, ms = ear(LINE, say(LINE))
    check("the ear, a clean line", s == 200 and not [w for w in r["words"] if w["verdict"] == "slip"], f"score {r.get('score')}, {ms} ms")
    # A new folder has no kept voices, so there this clip is new, and the ear misses some new clips: 3 of 16 up to now. The
    # clip stays in .wrangler/player-voices, and there it gives the same answer in each run.
    s, r, ms = ear(LINE, say(SLIP))
    slip = [w for w in r["words"] if w["verdict"] == "slip"]
    check("the plain text next to it", r.get("plain") and all(w.get("plainRoman") for w in slip), (r.get("plain"), [w.get("plainRoman") for w in slip]))
    check("the ear, a lizard for a village", s == 200 and len(slip) == 1 and slip[0]["meant"] == "ಹಳ್ಳಿ",
          [(w["meantRoman"], w["heardRoman"], w["slip"].get("heardMeaning"), w["slip"]["tip"]) for w in slip] + [f"{ms} ms"])
    # Bulbul says a line a little differently each time, so a fresh clip passes or fails by luck. In this one, a listen of two
    # words writes the village, and only the word alone gives the lizard.
    clip = lambda name: open(os.path.join(os.path.dirname(os.path.abspath(__file__)), name + ".wav"), "rb").read()
    lizard = clip("lizard-chaitra")
    s, r, ms = ear(LINE, lizard)
    slip = [w for w in r.get("words", []) if w["verdict"] == "slip"]
    check("the ear, a lizard that a pair listen repairs", s == 200 and [w["meant"] for w in slip] == ["ಹಳ್ಳಿ"],
          [(w["meantRoman"], w["heardRoman"]) for w in slip] + [f"{r.get('sarvam', {}).get('used', [{}])[0].get('calls')} calls, {ms} ms"])
    check("this slip was in the word alone only", [w.get("proof") for w in slip] == ["alone"], [w.get("proof") for w in slip])
    price = lambda r: r.get("sarvam", {}).get("rupees")
    ear(LINE, lizard, fixed="yes")
    s, kept, ms = ear(LINE, lizard, fixed="yes")
    receipt = kept.get("sarvam", {})
    check("a sample clip again is a kept answer and costs nothing", s == 200 and receipt.get("cached") is True and receipt["rupees"] == 0 and receipt["first"]
          and [w["verdict"] for w in kept["words"]] == [w["verdict"] for w in r["words"]], f"{receipt}, {ms} ms")
    s, live, _ = ear(LINE, lizard)
    check("the same clip without the word \"fixed\" is heard again", s == 200 and "cached" not in live["sarvam"] and price(live) > 0, f"{price(live)} rupees")
    time.sleep(0 if mock else 15)
    s, r, ms = ear(PASSAGE, say(PASSAGE))
    marks = [w["verdict"] for w in r.get("words", [])]
    check("the ear, a passage", s == 200 and len(marks) == len(PASSAGE.split()) and marks.count("ok") > len(marks) * 0.7,
          f"{len(marks)} words, {marks.count('ok')} ok, {marks.count('slip')} slips, {marks.count('unsure')} not sure, {marks.count('missing')} missing, {ms} ms")
    reading = r.get("reading", {})
    check("the marks for reading aloud", reading.get("seconds", 0) > 0 and reading["correct"] + len(reading["skipped"]) + len(reading["changed"]) == len(marks),
          reading)

    silent, long = wav(bytes(32000)), wav(b"\x10\x20" * 16000 * 13)
    refused("61 words", 400, "input", ear("ಮನೆ " * 61, silent))
    refused("no text", 400, "input", ear("", silent))
    refused("a wrong language", 400, "input", ear(LINE, silent, lang="xx-XX"))
    refused("silence", 400, "audio", ear(LINE, silent))
    refused("not a sound", 400, "audio", ear(LINE, b"hello" * 100))
    refused("another sample rate", 400, "audio", ear(LINE, wav(b"\x10\x20" * 44100, 44100)))
    refused("a file that is too large", 400, "audio", ear(LINE, wav(b"\x10\x20" * 800000)))
    r = urllib.request.urlopen(urllib.request.Request(a.edge + "/v1/ear", method="OPTIONS", headers={**NAME, "origin": "https://example.com"}))
    check("other sites may call it", r.status == 204 and r.headers["access-control-allow-origin"] == "*")

    refused("a session that does not exist", 410, "gone", post("/api/turn", {"session": "0" * 32}, {"audio": say(LINE)}))
    s, body, _, _ = call(a.edge + "/api/start", body={"city": "atlantis"})
    check("a city that does not exist", s == 400)
    s, body, _, _ = call(a.edge + "/api/start", body={"city": "bengaluru", "ui": "en-IN"})
    out = read(s, body)
    check("a start", s == 200 and out["say"], out["npc"]["text"])
    line, id = out["say"][-1], out["session"]
    refused("a clip that is too long", 400, "audio", post("/api/turn", {"session": id}, {"audio": long}))
    refused("a line that was not offered", 400, "input", post("/api/turn", {"session": id, "line": "yes-1"}, {"audio": say(line["text"])}))
    s, first, ms = post("/api/turn", {"session": id, "line": line["id"]}, {"audio": say(line["text"])})
    check("a turn", s == 200 and first["ear"], f"{ms} ms")
    word = first["ear"]["words"][0]["meant"]
    s, r, ms = post("/api/drill", {"session": id, "word": word}, {"audio": say(word, 0.85)})
    check("a drill", s == 200 and r["meant"] == word, f"{r.get('meantRoman')}: {r.get('verdict')}, {ms} ms")
    # A slip that only the word alone shows: the driver is puzzled, and the word is asked for once more.
    def question():
        """A ride up to the question. (session, the answer before, the answer with the question, ms)"""
        for _ in range(4):
            # Without the pause of a person our own lane is full. Then nobody listens closely, and nothing is asked.
            time.sleep(0 if mock else 12)
            s, body, _, _ = call(a.edge + "/api/start", body={"city": "bengaluru", "ui": "en-IN"})
            ride = read(s, body)
            id2 = {"session": ride["session"]}
            _, ride, _ = post("/api/turn", {**id2, "line": ride["say"][0]["id"]}, {"audio": say(ride["say"][0]["text"])})
            far = next((l for l in ride["say"] if "ಹಳ್ಳಿ" in l["text"]), ride["say"][-1])
            s, r, ms = post("/api/turn", {**id2, "line": far["id"]}, {"audio": clip("lizard-ride")})
            if s == 200 and r["ear"]["lost"] == 0:
                break
        return id2, ride, r, ms

    for second in ["right", "wrong", "silence", "skip"]:
        id2, ride, r, ms = question()
        check("a slip in the word alone is a question", r.get("ask", {}).get("word") == "ಹಳ್ಳಿ" and r["misheard"]["prop"] == "lizard" and r["money"] == ride["money"]
              and [w["proof"] for w in r["ear"]["words"] if w["verdict"] == "slip"] == ["alone"], f"{r.get('ask')}, {r.get('npc', {}).get('meaning')}, lost {r.get('ear', {}).get('lost')}, {ms} ms")
        if second == "skip":
            s, body, _, ms = call(a.edge + "/api/carry-on", body=id2)
            r, now, how = {}, read(s, body), "cleared"
        else:
            sound = {"right": lambda: say("ಹಳ್ಳಿ", 0.85), "wrong": lambda: say("ಹಲ್ಲಿ", 0.85), "silence": lambda: silent}[second]()
            s, r, ms = post("/api/drill", {**id2, "word": "ಹಳ್ಳಿ"}, {"audio": sound})
            now, how = r.get("turn", {}), r.get("asked")
        # Speech-to-text is not the same each time. When it repairs the wrong word in the whole clip, that is "alone" again.
        puzzled = second == "wrong" and r.get("proof") == "together"
        check(f"the second try, {second}: " + ("the slip counts now" if puzzled else "the driver answers the line that waited"),
              s == 200 and how == ("confirmed" if puzzled else "cleared") and now.get("npc") and "ask" not in now and ("misheard" in now) == puzzled,
              f"{r.get('verdict')} {r.get('proof', '')}, {now.get('npc', {}).get('meaning')}, {ms:.0f} ms")
    # How the player says it. Kept clips of Bulbul: "neenu" and "tu" are the "you" for a child. The third asks for less, and the
    # fourth is a price, 113, that ends almost like the rude word "tera".
    for name, city, tone in [("kn-rude", "bengaluru", "rude"), ("hi-rude", "delhi", "rude"), ("kn-plain", "bengaluru", "plain"), ("hi-thirteen", "delhi", "plain")]:
        if mock:
            break
        s, body, _, _ = call(a.edge + "/api/start", body={"city": city, "scene": "auto", "ui": "en-IN"})
        s, r, ms = post("/api/turn", {"session": read(s, body)["session"]}, {"audio": clip("tone-" + name)})
        rude = tone == "rude"
        check(f"the tone of a line, {name}", s == 200 and r["tone"] == tone and (r["mood"] == "angry") == rude and (r["say"][0]["id"] == "sorry") == rude and bool(r.get("manners")) == rude,
              f"{r.get('tone')}, {r.get('mood')}, {r.get('npc', {}).get('meaning')}, {ms} ms")
    s, body, _, _ = call(f"{a.edge}/api/receipt?session={id}")
    r = read(s, body)
    names = [u["product"] for u in r.get("used", [])]
    check("the receipt of the ride", s == 200 and "Saaras" in names and r["rupees"] >= first["sarvam"]["rupees"], ", ".join(names) + f", {r.get('rupees')} rupees")
    s, body, _, _ = call(f"{a.edge}/api/receipt?session={'0' * 32}")
    refused("the receipt of a ride that does not exist", 410, "gone", (s, read(s, body), 0))
    refused("a drill of another word", 400, "input", post("/api/drill", {"session": id, "word": "ಆನೆ"}, {"audio": say(word, 0.85)}))
    for kind in ["audio", "slow"]:
        s, sound, ms, _ = call(a.edge + first["say"][0][kind])
        s2, again, ms2, _ = call(a.edge + first["say"][0][kind])
        check(f"the sound of a line ({kind})", s == s2 == 200 and len(sound) > (0 if mock else 2000) and sound == again, f"{len(sound)} bytes, {ms:.0f} ms, then {ms2:.0f} ms")
    s, body, _, _ = call(a.edge + first["say"][0]["audio"][:-3] + "AAA")
    check("a sound link that was changed", s == 400)
    sample = say(PASSAGE)
    pcm = sample[sample.find(b"data") + 8:][: 32000 * 12]
    voice = lambda **f: post("/api/voice", {"session": id, "line": first["say"][0]["id"], **f}, {"sample": wav(pcm)})
    refused("a voice copy without a yes", 400, "input", voice())
    if len(pcm) >= 32000 * 8:
        s, sound, ms = voice(consent="yes")
        check("a voice copy", s == 200 and len(sound) > (0 if mock else 2000), f"{len(sound)} bytes, {ms} ms")

    s, r, ms = post("/v1/say", {"lang": "kn-IN", "ui": "en-IN"}, {"audio": say(LINE)})
    check("how do I say this", s == 200 and r["text"] and r["audio"], f"{r.get('text')} = {r.get('meaning')}, {ms} ms" if s == 200 else r)
    s, r, ms = post("/v1/habit", {"lang": "ta-IN", "ui": "en-IN"}, {"audio": say(LINE)})
    check("which language was it", s == 200 and (mock or r["switched"] == "kn-IN"), f"{r.get('switched')}: {r.get('advice')}, {ms} ms")
    s, r, ms = post("/v1/call", {"agent": "landlord-kn", "ui": "en-IN"})
    check("the landlady picks up", s == 200 and r["npc"]["audio"] and r["rent"] is None, f"{r['npc'].get('meaning')}, {ms} ms" if s == 200 else r)
    if s == 200:
        held = r["call"]
        s, r, ms = post("/v1/call", {"call": held, "ui": "en-IN"}, {"audio": say("ನಮಸ್ಕಾರ, ಮನೆ ಬಾಡಿಗೆ ಎಷ್ಟು?")})
        check("a turn of the call", s == 200 and r["npc"]["text"] and r["turnsLeft"] < 12, f"{r['npc'].get('meaning')} rent {r.get('rent')}, {ms} ms" if s == 200 else r)
        refused("a call that was changed", 410, "gone", post("/v1/call", {"call": held[:-4] + "AAAA", "ui": "en-IN"}, {"audio": say(LINE)}))
        s, body, _, ms = call(a.edge + "/v1/review", body={"call": r["call"] if s == 200 else held, "ui": "en-IN"})
        r = read(s, body)
        check("how the call went", s == 200 and len(r["turns"]) == 1 and r["advice"], f"{r.get('advice')}, {ms:.0f} ms" if s == 200 else r)
    s, body, _, _ = call(a.edge + "/v1/street?lang=kn-IN&player=en-IN", body={"no": "photo"})
    check("a photo that is no photo", s == 400 and read(s, body)["reason"] == "file", read(s, body).get("advice"))
    s, body, _, _ = call(a.edge + "/v1/account")
    check("the account route answers", s == 200 and read(s, body)["who"] == "nobody", body[:120])
    print(f"{call.rupees:.2f} rupees at Sarvam, without the voice of the player")
    return ended()


def ended():
    left = f"{limited} not checked, because of the money limit" if limited else ""
    print(", ".join(filter(None, [f"{bad} failed" if bad else "", left])) or "all good")
    return bad + limited


if __name__ == "__main__":
    try:
        code = main()
    except Exception:
        # Without a ride the checks after it have nothing to look at.
        if not getattr(LAST, "limit", None):
            raise
        limited += 1
        print(f"LIMIT the rest   not checked: {LAST.limit}")
        code = ended()
    sys.exit(code)
