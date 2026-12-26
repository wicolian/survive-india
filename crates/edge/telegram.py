"""Local Telegram and Sarvam test. Run from the repository root with python3 crates/edge/telegram.py."""
import hashlib
import hmac
import json
import os
import queue
import re
import signal
import subprocess
import sys
import tempfile
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager
from email.parser import BytesParser
from email.policy import default
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen

PORT = int(os.getenv("PORT", "19240"))
LOCAL = "http://127.0.0.1:"
HEADER = "X-Telegram-Bot-Api-Secret-Token"
HOOK = os.urandom(24).hex()
TOKEN = os.urandom(24).hex()
PERSON = 7185932046123
CHAT = {"type": "private", "id": PERSON}
USER = {"is_bot": False, "id": PERSON, "language_code": "en"}
events = queue.Queue()
downloads = []
notes = {}
stall = threading.Event()
release = threading.Event()
recipient = PERSON
live = None  # the process group of the Worker and the mock
refuse_voices = 0
stuck_voice, hold_voice = threading.Event(), False


def prepare(folder):
    # Watch supplies audio and timed words. The game and the ear run locally.
    tape = json.loads(Path("web/src/watch/lizard.json").read_text())
    corpus = []
    for i, step in enumerate(tape["steps"]):
        name = step.get("line", "word")
        source = "web/public" + step["clip"]
        if name == "want-1":
            continue  # This clip is absent. Repeat the Majestic request in free talk.
        ogg = folder / f"{i}.ogg"
        wav = folder / f"{i}.wav"
        ffmpeg = ["ffmpeg", "-v", "error", "-i"]
        subprocess.run([*ffmpeg, source, "-ar", "48000", "-ac", "1", "-c:a", "libopus", str(ogg)], check=True)
        subprocess.run([*ffmpeg, str(ogg), "-ar", "16000", "-ac", "1", str(wav)], check=True)
        notes[name] = ogg.read_bytes()
        out = step["out"]
        words = out["ear"]["words"] if step["kind"] == "turn" else [out]
        corpus.append({"wav": str(wav), "words": [[w["heard"], w["start"], w["end"]] for w in words]})
        if name == "greet-1":
            notes["web"] = wav.read_bytes()
            notes["hang"] = notes[name]
    notes["invalid"] = Path("crates/edge/tests/data/invalid-opus.ogg").read_bytes()
    (folder / "clips.json").write_text(json.dumps(corpus))


@contextmanager
def worker(folder, mode="open"):
    global live
    env = {**os.environ, "STATE": str(folder / "state"), "SARVAM_MOCK_CLIPS": str(folder / "clips.json"),
           "WRANGLER_SEND_METRICS": "false", "CI": "1"}
    env.pop("SARVAM_API_KEY", None)
    args = ["crates/edge/dev.sh", "mock", str(PORT), "--local", "--ip", "127.0.0.1"]
    if mode != "off":
        args += ["--var", "TELEGRAM_TOKEN:" + TOKEN, "--var", "TELEGRAM_HOOK:" + HOOK,
                 "--var", f"TELEGRAM_BASE:{LOCAL}{PORT+3}"]
    if mode == "share":
        # With a fresh book this fits one start. A paid note leaves too little for the next chat.
        args += ["--var", "TELEGRAM_DAILY_RUPEES:1.50"]
        env["STATE"] = str(folder / "share")
    if mode == "closed":
        args += ["--var", "DAILY_RUPEES:0"]
    proc = subprocess.Popen(args, env=env, start_new_session=True, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
    live = proc.pid
    calls = []
    started = threading.Event()

    def output():
        for line in proc.stdout:
            if f"Ready on {LOCAL}{PORT}" in line:
                started.set()
            if "http://mock/" in line:
                calls.append(True)
            if any(word in line for word in ("ERROR", "panicked", "error[")):
                print(line.replace(TOKEN, "***").replace(HOOK, "***").strip(), flush=True)
        started.set()

    reader = threading.Thread(target=output, daemon=True)
    reader.start()
    try:
        if not started.wait(420) or proc.poll() is not None:
            raise RuntimeError("local Worker did not start")
        yield calls
    finally:
        if proc.poll() is None:
            os.killpg(proc.pid, signal.SIGTERM)
        proc.wait(timeout=15)
        reader.join(5)
        proc.stdout.close()


class Telegram(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def reply(self, body, kind="application/json"):
        self.send_response(200)
        self.send_header("Content-Type", kind)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if not self.path.startswith(f"/file/bot{TOKEN}/voice/"):
            self.send_error(404)
            return
        name = self.path.split("/")[-1]
        downloads.append(name)
        if name == "hang":
            self.send_response(200)
            self.send_header("Content-Length", str(len(notes[name])))
            self.end_headers()
            self.wfile.flush()
            stall.set()
            release.wait(20)
            return
        self.reply(notes[name], "audio/ogg")

    def do_POST(self):
        global refuse_voices
        if not self.path.startswith(f"/bot{TOKEN}/"):
            self.send_error(404)
            return
        method = self.path.split("/")[-1]
        kind = self.headers["Content-Type"]
        raw = self.rfile.read(int(self.headers["Content-Length"]))
        result = True
        if method == "sendVoice":
            form = BytesParser(policy=default).parsebytes(f"Content-Type: {kind}\r\n\r\n".encode() + raw)
            parts = {p.get_param("name", header="content-disposition"): p for p in form.iter_parts()}
            assert int(parts["chat_id"].get_payload(decode=True)) == recipient
            assert parts["voice"].get_content_type() == "audio/mpeg"
            mp3 = parts["voice"].get_payload(decode=True)
            assert mp3.startswith(b"ID3")
            caption = parts["caption"].get_payload(decode=True).decode()
            rows = json.loads(parts["reply_markup"].get_payload(decode=True))["inline_keyboard"] if "reply_markup" in parts else []
            if hold_voice:
                stuck_voice.set()
                time.sleep(30)
                return
            if refuse_voices:
                refuse_voices -= 1
                self.send_error(502)
                return
            events.put(("voice", caption, [r[0] for r in rows]))
        else:
            data = json.loads(raw)
            if method == "getFile":
                name = data["file_id"]
                result = {"file_size": len(notes[name]), "file_path": f"voice/{name}"}
            elif method == "sendMessage":
                assert data["chat_id"] == recipient
                events.put(("text", data["text"], data.get("reply_markup", {})))
            elif method == "answerCallbackQuery":
                events.put(("tap", data["callback_query_id"], None))
            else:
                assert method == "sendChatAction" and data["action"] == "record_voice"
        self.reply(json.dumps({"ok": True, "result": result}).encode())


def send(number, content, secret=HOOK, status=200):
    update = {"update_id": number}
    if "callback_query" in content or "edited_message" in content:
        update.update(content)
    else:
        update["message"] = {"chat": CHAT, "from": USER, **content}
    # Site-only headers cannot change the Telegram payer.
    headers = {"content-type": "application/json", "x-sarvam-key": "pretend-own-key-for-this-test"}
    if secret is not None:
        headers[HEADER] = secret
    req = Request(f"{LOCAL}{PORT}/api/telegram", data=json.dumps(update).encode(), headers=headers)
    try:
        with urlopen(req, timeout=15) as response:
            actual = response.status
    except HTTPError as error:
        actual = error.code
    assert actual == status, (actual, status)


def expect(kind, contains=""):
    event, text, buttons = events.get(timeout=20)
    print(event, text.replace("\n", " / "), flush=True)
    assert event == kind and contains in text, (kind, contains)
    return buttons


def choose(number, button):
    send(number, {"callback_query": {"id": str(number), "from": USER, "message": {"chat": CHAT}, "data": button["callback_data"]}})
    expect("tap", str(number))
    expect("text", "mic")


def note(name):
    return {"voice": {"file_id": name, "duration": 4, "file_size": len(notes[name])}}


def pots():
    data = subprocess.check_output([sys.executable, "crates/edge/count.py", f"{LOCAL}{PORT}", "--mock", "--json"])
    pots = json.loads(data)
    assert pots["judges"]["total"] == 0
    return pots["public"]


def spending():
    public = pots()
    assert public["addressesToday"] == 1
    return public["total"]


def check_payer(folder):
    # The only account key in this run is dev.sh's local placeholder.
    key = b"only-for-this-machine-only-for-this-machine"
    expected = hmac.new(key, f"telegram:{PERSON}".encode(), hashlib.sha256).hexdigest().encode()
    db = folder / "state/v3/do/survive-india-Guard"
    stored = b"".join(p.read_bytes() for p in db.glob("*.sqlite*"))
    assert set(re.findall(rb"tg-([0-9a-f]{64})", stored)) == {expected}
    assert str(PERSON).encode() not in stored


def run():
    start = {"text": "/start"}
    send(1, start, None, 403)
    send(2, start, HOOK[:-1] + ("0" if HOOK[-1] != "0" else "1"), 403)
    send(3, {**start, "chat": {"id": -1, "type": "group"}})
    send(3, {"photo": []})
    send(3, {"document": {"file_size": 4_000_000}})
    send(4, {**start, "forward_origin": {"type": "user"}})
    send(5, {"text": "hello"})
    expect("text", "12 seconds")
    send(6, {"text": "hello again"})
    send(8, {"voice": {"duration": 13, "file_size": 800, "file_id": "too-long"}})
    expect("text", "12 seconds")
    send(9, {"voice": {"duration": 2, "file_size": 500000, "file_id": "too-big"}})
    expect("text", "12 seconds")
    send(7, start)
    buttons = expect("voice", "Manju")
    turns = [
        ("greet-1", 0, "got it"),
        ("want-5", 2, "You meant village. He heard lizard."),
        ("word", 0, "got it"),
        ("want-5", None, "got it"),
        ("offer-4", 0, "got it"),
        ("offer-1", 0, "got it"),
    ]
    for i, (name, index, feedback) in enumerate(turns):
        number = 10 + i*2
        if index is not None:
            choose(number, buttons[index])
        print("player", name if index is not None else "free talk: " + name, flush=True)
        send(number+1, note(name))
        if name == "greet-1":
            paid = spending()
            send(number+1, note(name))
            assert spending() == paid
        expect("text", feedback)
        price = {3: "₹220", 4: "₹190", 5: "Deal! ₹160"}.get(i, "Manju")
        buttons = expect("voice", price)
    assert downloads == [name for name, _, _ in turns]
    total = spending()
    assert total > 0
    print("Local public pot estimate for this ride", total, flush=True)
    send(30, {"text": "/stop"})
    expect("text", "Ride ended")
    send(31, {"text": "/cities"})
    cities = expect("text", "Where")["inline_keyboard"]
    assert sum(map(len, cities)) == 10
    send(32, {"callback_query": {"from": USER, "id": "32", "message": {"chat": CHAT}, "data": "city/chennai"}})
    expect("tap", "32")
    expect("voice", "Selvam")
    send(33, {"text": "/stop"})
    expect("text", "Ride ended")
    send(34, note("greet-1"))
    expect("text", "/start")
    send(35, {"text": "/privacy", "from": {**USER, "language_code": "kn-IN"}})
    expect("text", "ಧ್ವನಿ")
    send(36, {"text": "/new"})
    expect("voice", "Manju")


def web_start():
    req = Request(f"{LOCAL}{PORT}/api/start", data=b'{"city":"bengaluru","ui":"en-IN"}',
                  headers={"Content-Type": "application/json"})
    with urlopen(req, timeout=12) as response:
        ride = json.load(response)
    assert ride["turn"] == 0 and len(ride["session"]) == 32
    return ride["session"]


def resilience():
    session = web_start()
    send(40, {"text": "/start"})
    expect("voice", "Manju")
    send(41, note("invalid"))
    expect("text", "12 seconds")
    # Continue the same web ride with a real multipart turn.
    body = (b'--ride\r\nContent-Disposition: form-data; name="session"\r\n\r\n' + session.encode()
            + b'\r\n--ride\r\nContent-Disposition: form-data; name="audio"; filename="note.wav"\r\n'
            + b'Content-Type: audio/wav\r\n\r\n' + notes["web"] + b'\r\n--ride--\r\n')
    req = Request(f"{LOCAL}{PORT}/api/turn", data=body, headers={"Content-Type": "multipart/form-data; boundary=ride"})
    with urlopen(req, timeout=15) as response:
        turn = json.load(response)
    assert turn["session"] == session and turn["turn"] == 1
    print("Web ride continued after invalid Opus", flush=True)

    with ThreadPoolExecutor(max_workers=8) as pool:
        langs = ["en", "kn", "ta", "te", "ml", "hi", "bn", "mr"]
        def privacy(i):
            send(60-i, {"text": "/privacy", "from": {**USER, "language_code": langs[i]}})
        list(pool.map(privacy, range(8)))
        replies = [events.get_nowait()[1] for _ in langs]
        assert len(set(replies)) == 8 and all("/privacy/" in t for t in replies) and events.empty()
        print("8 concurrent updates, 8 distinct answers before acknowledgement", flush=True)
        before = pots()["total"]
        count = len(downloads)
        send(11, note("greet-1"))  # paid earlier, across a restart and newer updates
        assert len(downloads) == count and events.empty() and pots()["total"] == before
        print("Late retry cost zero", flush=True)
        try:
            stuck = pool.submit(send, 61, note("hang"))
            assert stall.wait(10) and not stuck.done()
            start = time.monotonic()
            send(62, {"text": "/stop"})
            stuck.result(timeout=2)
            elapsed = time.monotonic() - start
            assert elapsed < 10, elapsed
            expect("text", "try again")
            expect("text", "Ride ended")
            print(f"Stalled download followed by /stop in {elapsed:.2f}s", flush=True)
        finally:
            release.set()


def someone(offset):
    """Another private chat, with a memory of its own."""
    global recipient
    recipient = PERSON + offset
    return {"chat": {**CHAT, "id": recipient}, "from": {**USER, "id": recipient}}


def quiet():
    assert events.empty(), events.get_nowait()


def not_their_own_words():
    who = someone(2)
    send(300, {**who, **note("greet-1"), "forward_origin": {"type": "user"}})
    expect("text", "12 seconds")
    who = someone(3)
    send(301, {**who, "chat": {"id": -1, "type": "group"}, "photo": [{}]})
    send(302, {"edited_message": {**who, "photo": [{}]}})
    quiet()
    send(303, {**who, "photo": [{}]})
    expect("text", "12 seconds")
    send(304, {**who, "photo": [{}]})
    quiet()
    print("Forwarded notes and photos get one hint, groups and edits none", flush=True)


def lost_voices():
    """The voice of a paid turn does not arrive. An old button or a new note brings it, and nobody pays again."""
    global refuse_voices
    who = someone(4)
    send(310, {**who, "text": "/start"})
    old = expect("voice", "Manju")
    for number, press in ((311, True), (314, False)):
        refuse_voices = 1
        send(number, {**who, **note("greet-1")})
        expect("text")
        expect("text", "try again")
        quiet()
        paid, heard = pots()["total"], len(downloads)
        if press:
            send(number+1, {"callback_query": {"id": "1", "from": who["from"], "message": who, "data": old[0]["callback_data"]}})
            expect("tap")
        else:
            send(number+1, {**who, **note("greet-1")})
        rows = expect("voice", "Manju")
        assert rows and pots()["total"] == paid and len(downloads) == heard
        send(number+2, {"callback_query": {"id": "2", "from": who["from"], "message": who, "data": rows[0]["callback_data"]}})
        expect("tap")
        expect("text", "mic")
        quiet()
    # The same with a city from a list that is older than the lost answer.
    send(320, {**who, "text": "/cities"})
    cities = [c for row in expect("text", "Where")["inline_keyboard"] for c in row]
    chennai = next(c["callback_data"] for c in cities if "chennai" in c["callback_data"].lower())
    refuse_voices = 1
    send(321, {**who, **note("greet-1")})
    expect("text")
    expect("text", "try again")
    paid = pots()["total"]
    for number, answer in ((322, ("voice", "Manju")), (323, ("text", "latest voice note"))):
        send(number, {"callback_query": {"id": "3", "from": who["from"], "message": who, "data": chennai}})
        expect("tap")
        expect(*answer)
        quiet()
    assert pots()["total"] == paid
    send(324, {**who, "text": "/cities"})
    cities = [c for row in expect("text", "Where")["inline_keyboard"] for c in row]
    chennai = next(c["callback_data"] for c in cities if "chennai" in c["callback_data"].lower())
    send(325, {"callback_query": {"id": "4", "from": who["from"], "message": who, "data": chennai}})
    expect("tap")
    expect("voice", "Selvam")
    print("Lost voices came later, at no cost", flush=True)


def die():
    """Kill the Worker while one answer is on its way to Telegram and while Sarvam hears another note."""
    global hold_voice
    ready = someone(6)
    send(330, {**ready, "text": "/start"})
    expect("voice", "Manju")
    hold_voice = True

    def cut(number, who):
        try:
            send(number, {**who, **note("greet-1")})
        except (OSError, AssertionError):
            pass
    threading.Thread(target=cut, args=(331, ready), daemon=True).start()
    expect("text", "got it")
    assert stuck_voice.wait(10)
    hold_voice = False
    heard = someone(7)
    send(340, {**heard, "text": "/start"})
    expect("voice", "Manju")
    before = pots()["total"]
    mock = subprocess.check_output(["pgrep", "-g", str(live), "-f", "debug/sarvam-mock"], text=True).split()
    for pid in mock:
        os.kill(int(pid), signal.SIGSTOP)
    threading.Thread(target=cut, args=(341, heard), daemon=True).start()
    for _ in range(100):
        held = pots()["total"]
        if held > before:
            break
        time.sleep(0.05)
    assert held > before
    time.sleep(0.3)
    os.killpg(live, signal.SIGKILL)
    return before, held


def after_death(before, held):
    listened = len(downloads)
    send(331, {**someone(6), **note("greet-1")})
    expect("text", "got it")
    expect("voice", "Manju")
    assert pots()["total"] == held
    who = someone(7)
    send(341, {**who, **note("greet-1")})
    expect("text", "try again")
    total = pots()["total"]
    print(f"Rupees before the note {before}, held when it died {held}, after the retry {total}", flush=True)
    assert before < total < held  # one listen may be on the bill, the rest comes back
    send(341, {**who, **note("greet-1")})
    quiet()
    assert len(downloads) == listened and pots()["total"] == total
    send(342, {**who, **note("greet-1")})
    expect("text", "got it")
    expect("voice", "Manju")
    print("A dead turn was told once and not paid twice", flush=True)


def bot_share():
    global recipient
    recipient = PERSON
    assert pots()["total"] == 0
    send(100, {"text": "/new"})
    expect("voice", "Manju")
    send(101, note("greet-1"))
    expect("text")
    expect("voice", "Manju")
    spent = spending()
    assert 0 < spent < 1.50
    recipient = PERSON + 1
    send(102, {"chat": {**CHAT, "id": recipient}, "from": {**USER, "id": recipient}, "text": "/new"})
    expect("text", "used up")
    assert events.empty() and spending() == spent
    recipient = PERSON
    for number in range(200, 209):
        send(number, {"voice": {"duration": 13, "file_size": 800, "file_id": "too-long"}})
    assert events.qsize() == 8  # One more invalid note gets no reply.
    for _ in range(8):
        expect("text", "12 seconds")
    web_start()
    print("Fresh chat refused, web ride started", flush=True)


if __name__ == "__main__":
    Path("target-edge").mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(dir="target-edge") as temp, ThreadingHTTPServer(("127.0.0.1", PORT+3), Telegram) as server:
        folder = Path(temp).resolve()
        prepare(folder)
        threading.Thread(target=server.serve_forever, daemon=True).start()
        with worker(folder) as calls:
            run()
            assert calls, "The mock received no calls"
        check_payer(folder)
        with worker(folder, "closed") as calls:
            before = spending()
            send(36, {"text": "/new"})  # same id even after a Worker restart
            send(37, note("greet-1"))
            expect("text", "https://survive.kelashik.in")
            assert spending() == before and not calls
            assert len(downloads) == 7 and events.empty()
        with worker(folder):
            resilience()
            not_their_own_words()
            lost_voices()
            money = die()
        with worker(folder):
            after_death(*money)
        with worker(folder, "share"):
            bot_share()
        with worker(folder, "off"):
            send(38, {"text": "/start"}, status=404)
        server.shutdown()
        print("Telegram checks passed")
