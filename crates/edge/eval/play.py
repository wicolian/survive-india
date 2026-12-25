"""Plays whole scenes against a running edge and counts what it did.

    python3 crates/edge/eval/play.py --plays 20                     # an edge on 127.0.0.1:8820
    python3 crates/edge/eval/play.py --voices http://127.0.0.1:8821 # the mock makes the player's voice

The player is a Bulbul voice. In half of the plays it says one near word in place of the right one (a trap of the
scene). So we know what was said, and we can count the two mistakes that matter: a clean word that was called a slip,
and a slip that nobody heard. Voices are kept on disk, so a second run pays only for what the edge does.

Only the standard library. SARVAM_API_KEY is needed for the player's voice, not for the edge.
"""
import argparse, collections, concurrent.futures, hashlib, json, os, sys, threading, time, unicodedata, urllib.error, urllib.request, uuid

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "../../.."))
CACHE = os.path.join(ROOT, ".wrangler", "player-voices")
SPEAKERS = {
    "kn-IN": ["chetan_kn_conversation", "chaitra_kn_conversation", "darshan_kn_customer"],
    "ta-IN": ["ilango_ta_customer", "thenmozhi_ta_customer", "arun_ta_customer"],
    "te-IN": ["kavitha_te_conversation", "srinath_te_customer", "bindu_te_customer"],
    "hi-IN": ["ritu_hi_conversation", "amit_hi_conversational", "simran_hi_conversation"],
    "bn-IN": ["arnab_bn_conversation", "roopa_bn_conversational", "bimal_bn_suspense"],
    "ml-IN": ["sreejith_ml_customer", "anagha_ml_companion", "midhun_ml_companion"],
    "mr-IN": ["nilesh_mr_conversation", "ishita_mr_conversational", "soham_mr_narration"],
    "gu-IN": ["bhavik_gu_conversation", "pooja_gu_customer", "pooja_gu_conversational"],
    "pa-IN": ["anand_pa_conversation", "harpreet_pa_narration", "jaspal_pa_banking"],
    "od-IN": ["ashis_or_customer", "ipsita_or_customer", "manas_or_customer"],
}
TTS_RUPEES = 2.0 / 1000


# Cloudflare refuses the name that Python gives itself (403, "error code: 1010").
NAME = {"user-agent": "survive-india-check/1.0"}
LOCK = threading.Lock()
LAST = threading.local()


def bare(word):
    """The word without punctuation and joiners."""
    return "".join(c for c in word if unicodedata.category(c)[0] in "LMN")


class Voices:
    def __init__(self, base):
        self.base, self.rupees = base, 0.0
        os.makedirs(CACHE, exist_ok=True)

    def say(self, text, lang, speaker, pace):
        ask = dict(text=text, language_code=lang, model="bulbul:v4-flash", speaker=speaker, pace=pace,
                   output_audio_codec="wav", speech_sample_rate=16000)
        name = hashlib.sha256((self.base + json.dumps(ask, sort_keys=True)).encode()).hexdigest()[:24]
        path = os.path.join(CACHE, name + ".wav")
        if not os.path.exists(path):
            req = urllib.request.Request(self.base + "/text-to-speech/stream", json.dumps(ask).encode(), {**NAME,
                "content-type": "application/json", "api-subscription-key": os.environ.get("SARVAM_API_KEY", "mock")})
            data = urllib.request.urlopen(req, timeout=30).read()
            with open(path, "wb") as f:
                f.write(whole(data))
            self.rupees += len(text) * TTS_RUPEES * self.base.startswith("https")
        with open(path, "rb") as f:
            return f.read(), os.path.relpath(path, ROOT)


def whole(data):
    """A streamed WAV has a wrong length in its header. This one is right."""
    at = data.find(b"data")
    pcm = data[at + 8:]
    pcm = pcm[: len(pcm) // 2 * 2]
    size = len(pcm).to_bytes(4, "little")
    return data[:4] + (at + len(pcm)).to_bytes(4, "little") + data[8:at + 4] + size + pcm


def call(url, fields=None, files=None, body=None, key=None, ride=None, sarvam=None):
    """Gives (status, bytes, ms to the first byte, ms to the last). The price of the answer is added to `call.rupees`."""
    headers = {}
    if body is not None:
        data, headers = json.dumps(body).encode(), {"content-type": "application/json"}
    elif fields is not None:
        b = uuid.uuid4().hex
        data = b"".join(f'--{b}\r\ncontent-disposition: form-data; name="{k}"\r\n\r\n{v}\r\n'.encode() for k, v in fields.items())
        for k, v in (files or {}).items():
            data += f'--{b}\r\ncontent-disposition: form-data; name="{k}"; filename="a.wav"\r\ncontent-type: audio/wav\r\n\r\n'.encode() + v + b"\r\n"
        data += f"--{b}--\r\n".encode()
        headers = {"content-type": f"multipart/form-data; boundary={b}"}
    else:
        data = None
    if key:
        headers["authorization"] = f"Bearer {key}"
    if sarvam:
        headers["api-subscription-key"] = sarvam
    if ride:
        headers["x-ride"] = ride
    start = time.monotonic()
    try:
        r = urllib.request.urlopen(urllib.request.Request(url, data, {**NAME, **headers}), timeout=40)
    except urllib.error.HTTPError as e:
        r = e
    first = r.read(1)
    t1 = time.monotonic()
    rest = r.read()
    with LOCK:
        LAST.rupees = float(r.headers.get("x-sarvam-rupees") or 0)
        call.rupees += LAST.rupees
    LAST.limit = money_limit(r.status, first + rest)
    LAST.steps = dict(s.split(";dur=") for s in (r.headers.get("server-timing") or "").split(", ") if ";dur=" in s)
    return r.status, first + rest, (t1 - start) * 1000, (time.monotonic() - start) * 1000


def money_limit(status, body):
    """When a money limit refused the request: whose limit it was, and when it opens. Else None."""
    if status != 429:
        return None
    try:
        no = json.loads(body)
    except ValueError:
        return None
    if no.get("error") != "budget":
        return None
    whose = {"you": "of this address", "street": "of the day, for everybody", "ever": "of all days together"}.get(no.get("full"), "")
    return f"refused by the money limit {whose}".rstrip() + f", opens in {(no.get('retryAfter') or 0) // 60} min"


call.rupees = 0.0
call.crowded = 0


def patient(*ask):
    """The same as `call`, for a script that has time: a busy edge is asked again. The ms are of the last try."""
    for _ in range(20):
        answer = call(*ask)
        if answer[0] != 503:
            break
        with LOCK:
            call.crowded += 1
        time.sleep(4)
    return answer


def read(status, body):
    """The JSON of an answer. When it is something else, says what it is and stops."""
    try:
        return json.loads(body)
    except ValueError:
        sys.exit(f"This answer is not JSON. Status {status}: {body[:200].decode('utf-8', 'replace')}")


class Play:
    person = 0

    def __init__(self, edge, voices, scene, number, log):
        self.edge, self.voices, self.scene, self.n, self.log = edge, voices, scene, number, log
        names = SPEAKERS.get(scene["lang"]) or [scene["npc"]["voice"]["speaker"]]
        self.speaker = names[number % len(names)]
        self.pace = [1.0, 0.85, 0.75][number // len(names) % 3]
        self.trap = scene["traps"][number // 2 % len(scene["traps"])] if number % 2 and scene["traps"] else None
        self.busy = 0
        self.turns, self.blamed, self.caught, self.slips, self.shown, self.unsure, self.words = [], [], 0, 0, 0, 0, 0
        self.asked, self.asked_ms = [], []

    def swap(self, text):
        """The line with the near word of this play's trap, when the line holds it."""
        if not self.trap:
            return text, None
        out = []
        done = None
        for w in text.split(" "):
            if not done and bare(w) == bare(self.trap["meant"]):
                w, done = w.replace(self.trap["meant"], self.trap["heard"]), bare(w)
            out.append(w)
        return " ".join(out), done

    def choose(self, out):
        stage = out["money"]["asked"]
        lines = out["say"]
        if self.trap:
            for l in lines:
                if self.swap(l["text"])[1]:
                    return l
        if stage:
            good = stage <= out["money"]["fair"] + 30 or out["turn"] > 8
            want = "yes" if good else "offer"
            return next((l for l in lines if l["id"].startswith(want)), lines[0])
        return lines[out["turn"] % len(lines)]

    def run(self):
        s, body, _, ms = call(self.edge + "/api/start", body={"city": self.scene["city"], "scene": self.scene["id"], "ui": "en-IN"})
        if s != 200:
            return {"error": body.decode()[:300], "n": f"{self.scene['id']} {self.n}"}
        out = json.loads(body)
        while out["stage"] == "talk" and out["turn"] < 14:
            line = self.choose(out)
            text, slipped = self.swap(line["text"])
            wav, self.wav = self.voices.say(text, self.scene["lang"], self.speaker, self.pace)
            # A person listens to the driver for about 2.5 s, then speaks.
            time.sleep(self.person * (2.5 + len(wav) / 32000))
            for _ in range(6):
                s, body, _, turn_ms = call(self.edge + "/api/turn", {"session": out["session"], "line": line["id"]}, {"audio": wav})
                if s != 503:
                    break
                # What a person does: wait a moment and say it again.
                self.busy += 1
                time.sleep(json.loads(body).get("retryAfter", 3) * 2)
            if s != 200:
                return {"error": f"turn {out['turn']}: {s} {body.decode()[:300]}", "n": self.n}
            out, steps = json.loads(body), {k: int(v) for k, v in LAST.steps.items()}
            s, sound, first_ms, _ = call(self.edge + out["npc"]["audio"], ride=out["session"])
            ear = out.get("ear")
            self.turns.append({"turn": turn_ms, "voice": first_ms, "all": turn_ms + first_ms, "ear": ear["ms"] if ear else None, "sound": s, "bytes": len(sound), "steps": steps})
            self.judge(text, slipped, ear, out)
            self.log(f"  {self.scene['id']} {self.n} said {text!r} -> asked {out['money']['asked']} local {out['local']} {out['stage']}"
                     f" ear {[(w['meant'], w['heard'], w['verdict']) for w in ear['words'] if w['verdict'] != 'ok'] if ear else None}"
                     f" npc {out['npc']['text']!r} ({out['npc']['meaning']}) {turn_ms:.0f}+{first_ms:.0f} ms {steps}")
            if out.get("ask"):
                out = self.again(out, slipped)
        s, body, _, _ = call(f"{self.edge}/api/receipt?session={out['session']}")
        receipt = read(s, body) if s == 200 else None
        self.log(f"  {self.scene['id']} {self.n} receipt {receipt}")
        return {"receipt": receipt, "n": self.n, "stage": out["stage"], "paid": out["money"].get("paid"), "asked": out["money"]["asked"], "local": out["local"], "turns": self.turns,
                "blamed": self.blamed, "slips": self.slips, "caught": self.caught, "shown": self.shown, "unsure": self.unsure, "words": self.words,
                "voice": self.speaker, "pace": self.pace, "busy": self.busy, "asked": self.asked, "asked_ms": self.asked_ms}

    def again(self, out, slipped):
        """The word that the driver asks for once more. Who planted a slip makes it again."""
        word = out["ask"]["word"]
        wrong = bool(slipped) and bare(word) == slipped
        wav, _ = self.voices.say(self.swap(word)[0] if wrong else word, self.scene["lang"], self.speaker, self.pace)
        time.sleep(self.person * (2.5 + len(wav) / 32000))
        s, body, _, ms = call(self.edge + "/api/drill", {"session": out["session"], "word": word}, {"audio": wav})
        if s != 200:
            self.asked.append(("wrong" if wrong else "right", str(s)))
            return out
        r = json.loads(body)
        self.asked.append(("wrong" if wrong else "right", r["asked"]))
        self.asked_ms.append(ms)
        self.log(f"  {self.scene['id']} {self.n} asked for {word!r}: {r['verdict']} {r.get('proof')} -> {r['asked']}, npc {r.get('turn', {}).get('npc', {}).get('text')!r} {ms:.0f} ms")
        return r.get("turn") or out

    def judge(self, text, slipped, ear, out):
        self.slips += bool(slipped)
        self.shown += bool(slipped and out.get("misheard"))
        for w in ear["words"] if ear else []:
            planted = bool(slipped) and bare(w["meant"]) == slipped
            self.words += not planted
            if w["verdict"] == "slip" and planted:
                self.caught += 1
            elif w["verdict"] == "slip":
                self.blamed.append({"meant": w["meant"], "heard": w["heard"], "kind": w["slip"]["kind"], "proof": w.get("proof"), "at": [w["start"], w["end"]],
                                    "line": text, "wav": self.wav, "voice": self.speaker, "pace": self.pace})
            elif w["verdict"] == "unsure" and not planted:
                self.unsure += 1


def pct(values, p):
    values = sorted(values)
    return round(values[min(len(values) - 1, int(p * len(values)))]) if values else None


def main():
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument("--edge", default="http://127.0.0.1:8820")
    a.add_argument("--voices", default="https://api.sarvam.ai")
    a.add_argument("--scene", default="bengaluru-auto", help="one or more with commas between them, or: all")
    a.add_argument("--plays", type=int, default=20)
    a.add_argument("--from", dest="first", type=int, default=0)
    a.add_argument("--at-once", type=int, default=1)
    a.add_argument("--person", action="store_true", help="leave the time of a real talk between the turns")
    a.add_argument("--out")
    a.add_argument("-v", action="store_true")
    a = a.parse_args()
    folder = os.path.join(ROOT, "content/scenes")
    names = sorted(f[:-5] for f in os.listdir(folder) if f.endswith(".json")) if a.scene == "all" else a.scene.split(",")
    scenes = [json.load(open(os.path.join(folder, n + ".json"), encoding="utf8")) for n in names]
    voices = Voices(a.voices)
    Play.person = int(a.person)
    log = print if a.v else lambda _: None
    plays = [Play(a.edge, voices, scenes[n % len(scenes)], n // len(scenes), log) for n in range(a.first, a.first + a.plays)]
    with concurrent.futures.ThreadPoolExecutor(a.at_once) as pool:
        done = list(pool.map(Play.run, plays))
    good = [d for d in done if "error" not in d]
    turns = [t for d in good for t in d["turns"]]
    add = lambda k: sum(d[k] for d in good)
    report = {
        "scene": a.scene, "plays": len(done), "errors": [d for d in done if "error" in d],
        "won": sum(d["stage"] == "won" for d in good), "lost": sum(d["stage"] == "lost" for d in good),
        "paid": [d["paid"] for d in good if d["paid"]],
        "clean words": add("words"), "blamed by mistake": len(sum((d["blamed"] for d in good), [])), "not sure": add("unsure"),
        "blamed": [f"{b['meant']} -> {b['heard']} ({b['kind']}, {b['proof']}, {b['voice'].split('_')[0]} {b['pace']})" for d in good for b in d["blamed"]],
        "planted slips": add("slips"), "slips heard": add("caught"), "shown in the street": add("shown"),
        "asked for once more": {f"said {said}, {how}": n for (said, how), n in sorted(collections.Counter(x for d in good for x in d["asked"]).items())},
        "ms, the answer to that": pct([ms for d in good for ms in d["asked_ms"]], 0.5),
        "turns": len(turns), "busy, then tried again": add("busy"), "silent answers": sum(t["sound"] != 200 or t["bytes"] < 100 for t in turns),
        "ms, turn answer": {"median": pct([t["turn"] for t in turns], 0.5), "p90": pct([t["turn"] for t in turns], 0.9)},
        "ms, voice first byte after that": {"median": pct([t["voice"] for t in turns], 0.5), "p90": pct([t["voice"] for t in turns], 0.9)},
        "ms, end of speech to first sound": {"median": pct([t["all"] for t in turns], 0.5), "p90": pct([t["all"] for t in turns], 0.9), "worst": pct([t["all"] for t in turns], 1)},
        "ms, median of each step": {k: pct([t["steps"][k] for t in turns if k in t["steps"]], 0.5) for k in sorted({k for t in turns for k in t["steps"]})},
        "answers with a fixed line": sum("fixed" in t["steps"] for t in turns),
        "rupees at Sarvam for each play": round(call.rupees / len(done), 2),
        "the same by the receipts of the rides": round(sum((d["receipt"] or {}).get("rupees", 0) for d in good) / max(len(good), 1), 2),
        "rupees for the player's voice, in all": round(voices.rupees, 2),
    }
    print(json.dumps(report, ensure_ascii=False, indent=1))
    if a.out:
        json.dump({"report": report, "plays": done}, open(a.out, "w"), ensure_ascii=False, indent=1)
    return 1 if report["errors"] else 0


if __name__ == "__main__":
    sys.exit(main())
