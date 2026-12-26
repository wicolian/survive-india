#!/usr/bin/env python3
"""Records the ride of /play/?watch=1: a computer voice says the lines, the real server answers.

  SARVAM_API_KEY=... python3 web/scripts/watch.py http://127.0.0.1:8787 [voice]
  python3 web/scripts/watch.py http://127.0.0.1:8787 --same     the recordings that are there, new answers of the server

It writes web/src/watch/ride.json and the sounds in web/public/watch/. The hello is right. The second line is said with
one planted slip (halli with a flat l: a lizard, not a village). The computer voice says a line a little differently each
time, so each clip is checked first: the ear must find that slip three times out of three, and every word clear in the
other lines. The
ride shows how the game works. It is not a measure of the ear: for that, see lab/. It costs about 2 rupees.
"""
import hashlib, json, os, subprocess, sys, tempfile, time, urllib.error, urllib.request, uuid, wave
from datetime import date

BASE = sys.argv[1]
SAME = "--same" in sys.argv
VOICE = sys.argv[2] if len(sys.argv) > 2 and not SAME else "chaitra_kn_conversation"
WEB = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(WEB, "public/watch")
LANG, UI = "kn-IN", "en-IN"
WORD, WRONG = "ಹಳ್ಳಿ", "ಹಲ್ಲಿ"
# Seconds before each turn, so that the checks of its clip do not use up the speech calls of this minute.
QUIET = 30
files: dict[str, bytes] = {}


def get(path, data=None, headers={}):
    for tries in range(4):
        try:
            return urllib.request.urlopen(urllib.request.Request(BASE + path, data, headers), timeout=60).read()
        except urllib.error.HTTPError as e:
            # Busy: the server says how long to wait.
            if e.code not in (429, 503) or tries == 3:
                raise
            time.sleep(float(json.loads(e.read()).get("retryAfter") or 5))


def form(path, **fields):
    edge, body = uuid.uuid4().hex, b""
    for k, v in fields.items():
        file = isinstance(v, bytes)
        head = f'--{edge}\r\nContent-Disposition: form-data; name="{k}"' + (f'; filename="{k}.wav"\r\nContent-Type: audio/wav' if file else "")
        body += head.encode() + b"\r\n\r\n" + (v if file else v.encode()) + b"\r\n"
    return json.loads(get(path, body + f"--{edge}--\r\n".encode(), {"content-type": f"multipart/form-data; boundary={edge}"}))


def say(text):
    """The line in a computer voice, with a short quiet at each end: the MP3 for the page, and the WAV that the page
    makes of it for the ear."""
    ask = dict(text=text, language_code=LANG, model="bulbul:v4-flash", speaker=VOICE, output_audio_codec="wav")
    req = urllib.request.Request("https://api.sarvam.ai/text-to-speech/stream", json.dumps(ask).encode(),
                                 {"content-type": "application/json", "api-subscription-key": os.environ["SARVAM_API_KEY"]})
    cut = "silenceremove=start_periods=1:start_threshold=-45dB:start_silence={}"
    with tempfile.TemporaryDirectory() as d:
        raw, mp3 = d + "/raw", d + "/line.mp3"
        open(raw, "wb").write(urllib.request.urlopen(req, timeout=30).read())
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", raw, "-af", f"{cut.format(0.12)},areverse,{cut.format(0.2)},areverse",
                        "-ac", "1", "-b:a", "96k", "-map_metadata", "-1", "-fflags", "+bitexact", mp3], check=True)
        return as_page(mp3)


def as_page(mp3):
    """A recording, and the WAV that the page makes of it for the ear."""
    wav = ["ffmpeg", "-y", "-loglevel", "error", "-i", mp3, "-ar", "16000", "-fflags", "+bitexact", "-f", "wav", "-"]
    with tempfile.NamedTemporaryFile(suffix=".wav") as f:
        subprocess.run([*wav[:-1], f.name], check=True)
        return open(mp3, "rb").read(), open(f.name, "rb").read()


def clip(text, meant, wanted, times=1, step=None):
    """Says the text until the ear hears in it what was put there."""
    if step in KEPT:
        return as_page(WEB + "/public" + KEPT[step])
    for _ in range(8):
        mp3, wav = say(text)
        if all(marks(hear(wav, meant)) == wanted for _ in range(times)):
            return mp3, wav
    sys.exit(f"No clean clip of: {text}. Try another voice.")


def hear(wav, meant):
    """One answer with every listen in it. A listen that Sarvam had no room for says nothing about the clip."""
    for _ in range(6):
        report = form("/v1/ear", audio=wav, text=meant, lang=LANG, ui=UI)
        if not report.get("lost"):
            break
        time.sleep(20)
    return report


def marks(report):
    return [w["meant"] for w in report["words"] if w["verdict"] != "ok"]


def keep(data, end):
    name = hashlib.sha1(data).hexdigest()[:10] + end
    files[name] = data
    return "/watch/" + name


def seconds(wav):
    with tempfile.NamedTemporaryFile(suffix=".wav") as f:
        f.write(wav), f.flush()
        with wave.open(f.name) as w:
            return round(w.getnframes() / w.getframerate(), 2)


def local(thing):
    """Every sound of the server becomes a file of our own. The hints are read, not heard, so they have none."""
    if isinstance(thing, dict):
        if str(thing.get("audio", "")).startswith("/api/audio/"):
            thing["audio"] = keep(get(thing["audio"]), ".mp3")
        for k, v in thing.items():
            if k == "say":
                thing[k] = [{x: y for x, y in line.items() if x not in ("audio", "slow")} for line in v]
            else:
                local(v)
    elif isinstance(thing, list):
        for v in thing:
            local(v)
    return thing


KEPT = {s.get("line", "drill"): s["clip"] for s in json.load(open(os.path.join(WEB, "src/watch/ride.json")))["steps"]} if SAME else {}
scene = {"city": "bengaluru", "scene": "bengaluru-auto", "ui": UI}
start = now = json.loads(get("/api/start", json.dumps(scene).encode(), {"content-type": "application/json"}))
steps = []


def turn(line, sound):
    global now
    time.sleep(QUIET)
    now = form("/api/turn", session=start["session"], audio=sound[1], line=line)
    print(line, "|", " ".join(f"{w['meantRoman']}={w['verdict']}" + (" " + w["proof"] if "proof" in w else "") for w in now["ear"]["words"]), "| lost", now["ear"].get("lost"), "|", now["npc"]["meaning"])
    if now["ear"].get("lost"):
        sys.exit("The ear lost a listen. Wait a minute and try again with --same.")
    steps.append(dict(kind="turn", line=line, clip=keep(sound[0], ".mp3"), seconds=seconds(sound[1]), out=now))


turn("greet-1", clip(start["say"][0]["text"], start["say"][0]["text"], [], step="greet-1"))
village = next((s for s in now["say"] if WORD in s["text"]), None) or sys.exit("No line with the village in it. Try again.")
turn(village["id"], clip(village["text"].replace(WORD, WRONG), village["text"], [WORD], times=3, step=village["id"]))
if marks(now["ear"]) != [WORD] or "misheard" not in now:
    sys.exit("The street did not hear the planted slip. Try again.")
mp3, wav = clip(WORD, WORD, [], step="drill")
fixed = form("/api/drill", session=start["session"], word=WORD, audio=wav)
if fixed["verdict"] != "ok":
    sys.exit("The word is still red. Try again.")
# When the street only asked for the word once more, the driver now answers the line that waited.
now = fixed.get("turn") or now
print("drill | haLLi=" + fixed["verdict"], "|", fixed.get("asked"), "|", now["npc"]["meaning"])
steps.append(dict(kind="drill", clip=keep(mp3, ".mp3"), seconds=seconds(wav), out=fixed))
while now["stage"] == "talk":
    # The shortest line that moves the price, and the first line when there is none.
    offers = sorted((s for s in now["say"] if s["id"].startswith("offer")), key=lambda s: len(s["text"]))
    offers = [s for s in offers if s["id"] in KEPT] or offers
    pick = (offers or now["say"])[0]
    turn(pick["id"], clip(pick["text"], pick["text"], [], step=pick["id"]))
    if len(steps) > 7 or any(w["verdict"] in ("slip", "missing") for w in now["ear"]["words"]):
        sys.exit("A second red word, or a long ride. Try again.")
if now["stage"] != "won":
    sys.exit("The ride was lost. Try again.")

tape = local(dict(made=date.today().isoformat(), ui=UI, start=start, steps=steps))
for t in [tape["start"], *(s["out"] if s["kind"] == "turn" else s["out"].get("turn", {}) for s in steps)]:
    t["session"] = "tape"
os.makedirs(OUT, exist_ok=True)
# The ride of the lizard stays: a viewer who picks the wrong line goes on with it (web/src/watch/roads.ts).
other = open(os.path.join(WEB, "src/watch/lizard.json")).read()
for old in os.listdir(OUT):
    if old not in other:
        os.remove(os.path.join(OUT, old))
for name, data in files.items():
    open(os.path.join(OUT, name), "wb").write(data)
json.dump(tape, open(os.path.join(WEB, "src/watch/ride.json"), "w"), ensure_ascii=False, indent=1)
print("won:", now["receipt"], sum(map(len, files.values())) // 1024, "KB")
