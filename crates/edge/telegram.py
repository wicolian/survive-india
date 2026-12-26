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
    (folder / "clips.json").write_text(json.dumps(corpus))


@contextmanager
def worker(folder, mode="open"):
    env = {**os.environ, "STATE": str(folder / "state"), "SARVAM_MOCK_CLIPS": str(folder / "clips.json"),
           "WRANGLER_SEND_METRICS": "false", "CI": "1"}
    env.pop("SARVAM_API_KEY", None)
    args = ["crates/edge/dev.sh", "mock", str(PORT), "--local", "--ip", "127.0.0.1"]
    if mode != "off":
        args += ["--var", "TELEGRAM_TOKEN:" + TOKEN, "--var", "TELEGRAM_HOOK:" + HOOK,
                 "--var", f"TELEGRAM_BASE:{LOCAL}{PORT+3}"]
    if mode == "closed":
        args += ["--var", "DAILY_RUPEES:0"]
    proc = subprocess.Popen(args, env=env, start_new_session=True, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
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

    threading.Thread(target=output, daemon=True).start()
    try:
        if not started.wait(420) or proc.poll() is not None:
            raise RuntimeError("local Worker did not start")
        yield calls
    finally:
        if proc.poll() is None:
            os.killpg(proc.pid, signal.SIGTERM)
        proc.wait(timeout=15)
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
        self.reply(notes[name], "audio/ogg")

    def do_POST(self):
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
            assert int(parts["chat_id"].get_payload(decode=True)) == PERSON
            assert parts["voice"].get_content_type() == "audio/mpeg"
            mp3 = parts["voice"].get_payload(decode=True)
            assert mp3.startswith(b"ID3")
            caption = parts["caption"].get_payload(decode=True).decode()
            rows = json.loads(parts["reply_markup"].get_payload(decode=True))["inline_keyboard"] if "reply_markup" in parts else []
            events.put(("voice", caption, [r[0] for r in rows]))
        else:
            data = json.loads(raw)
            if method == "getFile":
                name = data["file_id"]
                result = {"file_size": len(notes[name]), "file_path": f"voice/{name}"}
            elif method == "sendMessage":
                assert data["chat_id"] == PERSON
                events.put(("text", data["text"], data.get("reply_markup", {})))
            elif method == "answerCallbackQuery":
                events.put(("tap", data["callback_query_id"], None))
            else:
                assert method == "sendChatAction" and data["action"] == "record_voice"
        self.reply(json.dumps({"ok": True, "result": result}).encode())


def send(number, content, secret=HOOK, status=200):
    update = {"update_id": number}
    if "callback_query" in content:
        update.update(content)
    else:
        update["message"] = {"chat": CHAT, "from": USER, **content}
    # Site-only headers cannot change the Telegram payer.
    headers = {"content-type": "application/json", "x-sarvam-key": "pretend-own-key-for-this-test"}
    if secret is not None:
        headers[HEADER] = secret
    req = Request(f"{LOCAL}{PORT}/api/telegram", data=json.dumps(update).encode(), headers=headers)
    try:
        with urlopen(req, timeout=5) as response:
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


def spending():
    data = subprocess.check_output([sys.executable, "crates/edge/count.py", f"{LOCAL}{PORT}", "--mock", "--json"])
    pots = json.loads(data)
    assert pots["judges"]["total"] == 0
    assert pots["public"]["addressesToday"] == 1
    return pots["public"]["total"]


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
            send(number+1, note(name))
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
        with worker(folder, "off"):
            send(38, {"text": "/start"}, status=404)
        server.shutdown()
        print("Telegram checks passed")
