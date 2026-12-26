"""python -m unittest. The whole client runs, over HTTP, against a stand-in for Sarvam that can hear."""
import array
import io
import json
import os
import struct
import threading
import unittest
import wave
from email import message_from_bytes, policy
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from importlib.resources import files
from pathlib import Path

from strict_ear import EarError, check, plan

RATE = 16_000
LETTER = 640  # 40 ms
LIFT = 4_096
# "Our village is very far". The speaker says "halli" (lizard) in place of "haLLi" (village).
MEANT = "ನಮ್ಮ ಹಳ್ಳಿ ತುಂಬಾ ದೂರ ಇದೆ"
SAID = "ನಮ್ಮ ಹಲ್ಲಿ ತುಂಬಾ ದೂರ ಇದೆ"


def speech(text):
    """Writes text into sound: each letter is 40 ms at one level."""
    gap = [0] * LETTER * 4
    out = [*gap]
    for word in text.split():
        for c in word:
            out += [ord(c) + LIFT] * LETTER
        out += gap
    return array.array("h", out)


def wav(samples, rate=RATE, channels=1):
    f = io.BytesIO()
    with wave.open(f, "wb") as w:
        w.setnchannels(channels)
        w.setsampwidth(2)
        w.setframerate(rate)
        w.writeframes(samples.tobytes())
    return f.getvalue()


def hear(data):
    """Reads the text back, also from a piece that was cut out."""
    with wave.open(io.BytesIO(data)) as w:
        assert (w.getnchannels(), w.getsampwidth(), w.getframerate()) == (1, 2, RATE)
        samples = array.array("h", w.readframes(w.getnframes()))
    words, is_open, at = [], False, 0
    while at < len(samples):
        end = at
        while end < len(samples) and samples[end] == samples[at]:
            end += 1
        times = round((end - at) / LETTER)
        if samples[at] == 0:
            is_open = False
        elif times:
            if not is_open:
                words.append({"text": "", "start": at / RATE, "end": 0})
            is_open = True
            words[-1]["text"] += chr(samples[at] - LIFT) * times
            words[-1]["end"] = end / RATE
        at = end
    return words


class Server:
    """answer(form, audio, headers, count) gives (status, body, headers)."""

    def __init__(self, answer):
        self.calls, lock = [], threading.Lock()

        class Handler(BaseHTTPRequestHandler):
            def do_POST(handler):
                raw = handler.rfile.read(int(handler.headers["content-length"]))
                parts = message_from_bytes(b"content-type: " + handler.headers["content-type"].encode() + b"\r\n\r\n" + raw, policy=policy.HTTP)
                form = {p.get_param("name", header="content-disposition"): p.get_payload(decode=True) for p in parts.iter_parts()}
                audio = form.pop("file", None) or form.pop("audio", None)
                form = {k: v.decode() for k, v in form.items()}
                with lock:
                    self.calls.append({"path": handler.path, "form": form, "audio": audio, "key": handler.headers["api-subscription-key"], "agent": handler.headers["user-agent"]})
                    count = len(self.calls)
                status, body, headers = answer(form, audio, count)
                body = body if isinstance(body, bytes) else json.dumps(body).encode()
                handler.send_response(status)
                for k, v in {"content-length": len(body), **headers}.items():
                    handler.send_header(k, v)
                handler.end_headers()
                handler.wfile.write(body)

            def log_message(self, *_):
                pass

        self.http = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        self.url = f"http://127.0.0.1:{self.http.server_port}"

    def __enter__(self):
        threading.Thread(target=self.http.serve_forever, args=(0.01,), daemon=True).start()
        return self

    def __exit__(self, *_):
        self.http.shutdown()
        self.http.server_close()


def sarvam(trouble=lambda said, count: None, hides_from=3):
    def answer(form, audio, count):
        words = hear(audio)
        bad = trouble(" ".join(w["text"] for w in words), count)
        if bad:
            return bad
        # Like the real one, it is forgiving: in a whole line it writes the word that was meant.
        if len(words) >= hides_from:
            for w in words:
                w["text"] = w["text"].replace("ಹಲ್ಲಿ", "ಹಳ್ಳಿ")
        found = {"transcript": " ".join(w["text"] for w in words)}
        return 200, {**found, "words": words} if form.get("timestamp_granularity") == "word" else found, {}
    return Server(answer)


class Check(unittest.TestCase):
    def refused(self, code, words, call):
        with self.assertRaisesRegex(EarError, words) as e:
            call()
        self.assertEqual(e.exception.code, code)

    def test_own_key_finds_the_slip_that_the_transcript_hides(self):
        with sarvam() as s:
            r = check(wav(speech(SAID)), MEANT, "kn-IN", api_key="k", sarvam_url=s.url)
        self.assertEqual(r.heard, MEANT)
        self.assertEqual([w.verdict for w in r.words], ["ok", "slip", "ok", "ok", "ok"])
        word = r.words[1]
        self.assertEqual((word.meant_roman, word.heard, word.heard_roman), ("haLLi", "ಹಲ್ಲಿ", "halli"))
        self.assertEqual((word.slip.kind, word.slip.at, [a.ok for a in word.aksharas]), ("retroflex", [1], [True, False]))
        self.assertLess(r.score, 100)
        self.assertEqual(r.usage.calls, len(s.calls))
        self.assertEqual({(c["key"], c["form"]["model"], c["form"]["language_code"]) for c in s.calls}, {("k", "saaras:v4", "kn-IN")})

    def test_a_report_shows_what_a_normal_ear_wrote(self):
        with sarvam() as s:
            r = check(wav(speech(SAID)), MEANT, "kn-IN", api_key="k", sarvam_url=s.url)
        self.assertEqual((r.plain, r.words[1].plain, r.words[1].plain_roman, r.words[1].heard), (MEANT, "ಹಳ್ಳಿ", "haLLi", "ಹಲ್ಲಿ"))
        # An endpoint can send these fields. An older one does not, and its report is still read.
        word = {"meant": "ಹಳ್ಳಿ", "meantRoman": "haLLi", "heard": "ಹಲ್ಲಿ", "heardRoman": "halli", "verdict": "unsure", "start": 0, "end": 1, "aksharas": []}
        old = {"lang": "kn-IN", "meant": "ಹಳ್ಳಿ", "heard": "ಹಳ್ಳಿ", "score": 0, "ms": 1, "words": [word]}
        new = {**old, "plain": "ಹಳ್ಳಿ", "plainRoman": "haLLi", "words": [{**word, "plain": "ಹಳ್ಳಿ", "plainRoman": "haLLi"}]}
        for body, plain in (old, None), (new, "ಹಳ್ಳಿ"):
            with Server(lambda *_: (200, body, {})) as s:
                r = check(wav(speech(SAID)), "ಹಳ್ಳಿ", "kn-IN", endpoint=s.url)
            self.assertEqual((r.plain, r.words[0].plain), (plain, plain))

    def test_a_slip_says_if_only_the_word_alone_showed_it(self):
        for hides_from, proof in (3, "together"), (2, "alone"):
            with sarvam(hides_from=hides_from) as s:
                r = check(wav(speech(SAID)), MEANT, "kn-IN", api_key="k", sarvam_url=s.url)
            self.assertEqual([(w.verdict, w.proof) for w in r.words[:2]], [("ok", None), ("slip", proof)])

    def test_a_word_whose_listen_fails_is_in_doubt(self):
        with sarvam(lambda said, _: (400, {"error": {"message": "bad"}}, {}) if said != SAID and "ಹಲ್ಲಿ" in said else None) as s:
            r = check(wav(speech(SAID)), MEANT, "kn-IN", api_key="k", sarvam_url=s.url)
        self.assertEqual([w.verdict for w in r.words], ["ok", "unsure", "ok", "ok", "ok"])
        self.assertEqual((r.words[1].slip, r.score), (None, 100))
        self.assertEqual((r.reading.in_doubt, r.reading.changed, r.reading.correct), ([1], [], 5))
        self.assertGreater(r.usage.lost, 0)
        self.assertEqual(r.usage.calls + r.usage.lost, len(s.calls))

    def test_the_report_holds_every_listen_also_one_that_failed(self):
        with sarvam(lambda said, _: (400, {"error": {"message": "bad"}}, {}) if said == "ದೂರ ಇದೆ" else None) as s:
            r = check(wav(speech(SAID)), MEANT, "kn-IN", api_key="k", sarvam_url=s.url)
        self.assertEqual(len(r.listens), len(s.calls))
        whole, *short = [x for x in r.listens if 1 in x.words]
        self.assertEqual((whole.text, whole.wrote[1], whole.start), (MEANT, "ಹಳ್ಳಿ", 0))
        self.assertEqual({x.wrote[x.words.index(1)] for x in short}, {"ಹಲ್ಲಿ"})
        self.assertEqual([(x.words, x.text, x.wrote) for x in r.listens if x.failed], [([3, 4], "", [])])
        # An endpoint sends the same list. An older one sends none, and that is not the same as "no listens".
        word = {"meant": "ಹಳ್ಳಿ", "meantRoman": "haLLi", "heard": "ಹಳ್ಳಿ", "heardRoman": "haLLi", "verdict": "ok", "start": 0, "end": 1, "aksharas": []}
        old = {"lang": "kn-IN", "meant": "ಹಳ್ಳಿ", "heard": "ಹಳ್ಳಿ", "score": 100, "ms": 1, "words": [word]}
        sent = {"words": [0], "from": 0, "to": 1.5, "mode": "transcribe", "text": "ಹಳ್ಳಿ", "roman": "haLLi", "wrote": ["ಹಳ್ಳಿ"]}
        for body, found in (old, None), ({**old, "listens": [sent]}, [(0, 1.5, ["ಹಳ್ಳಿ"], False)]):
            with Server(lambda *_: (200, body, {})) as s:
                r = check(wav(speech(SAID)), "ಹಳ್ಳಿ", "kn-IN", endpoint=s.url)
            self.assertEqual(r.listens and [(x.start, x.end, x.wrote, x.failed) for x in r.listens], found)

    def test_busy_is_tried_again_and_a_wrong_key_is_not(self):
        with sarvam(lambda _, count: (429, {}, {"retry-after": "0"}) if count == 1 else None) as s:
            self.assertEqual(check(wav(speech(MEANT)), MEANT, "kn-IN", api_key="k", sarvam_url=s.url).score, 100)
        with sarvam(lambda *_: (403, {}, {})) as s:
            self.refused("key", "key", lambda: check(wav(speech(MEANT)), MEANT, "kn-IN", api_key="k", sarvam_url=s.url))
            self.assertEqual(len(s.calls), 1)

    def test_a_bad_call_is_refused_before_any_request(self):
        good = wav(speech(MEANT))
        with sarvam() as s:
            def ask(audio=good, meant=MEANT, lang="kn-IN"):
                return lambda: check(audio, meant, lang, api_key="k", sarvam_url=s.url)
            self.refused("audio", "silent", ask(wav(array.array("h", bytes(RATE * 2)))))
            self.refused("audio", r"31\.0 seconds", ask(wav(array.array("h", bytes(RATE * 62)))))
            self.refused("audio", "ffmpeg", ask(b"ID3 an mp3 file"))
            self.refused("input", "empty", ask(meant=" "))
            self.refused("input", "no words", ask(meant="?!"))
            self.refused("input", "de-DE", ask(lang="de-DE"))
            self.assertEqual(s.calls, [])

    def test_hosted_sends_the_contract_and_keeps_an_error(self):
        report = {"lang": "kn-IN", "meant": MEANT, "heard": MEANT, "score": 90, "ms": 5, "words": [
            {"meant": "ಹಳ್ಳಿ", "meantRoman": "haLLi", "heard": "ಹಲ್ಲಿ", "heardRoman": "halli", "verdict": "slip", "start": 0.5, "end": 1.0,
             "slip": {"kind": "retroflex", "at": [1], "tip": "Curl the tongue.", "meantMeaning": "village", "heardMeaning": "lizard"},
             "aksharas": [{"text": "ಹ", "roman": "ha", "ok": True}, {"text": "ಳ್ಳಿ", "roman": "LLi", "ok": False}]}]}
        with Server(lambda *_: (200, report, {})) as s:
            r = check(wav(speech(SAID)), MEANT, "kn-IN", endpoint=f"{s.url}/v1/ear", ui="hi-IN")
        call = s.calls[0]
        self.assertEqual((call["path"], call["form"]), ("/v1/ear", {"text": MEANT, "lang": "kn-IN", "ui": "hi-IN"}))
        self.assertEqual(" ".join(w["text"] for w in hear(call["audio"])), SAID)
        self.assertEqual((r.score, r.words[0].slip.heard_meaning, r.words[0].aksharas[1].ok), (90, "lizard", False))
        with Server(lambda *_: (429, {"error": "budget", "message": "Closed for today."}, {})) as s:
            self.refused("budget", "Closed", lambda: check(wav(speech(SAID)), MEANT, "kn-IN", endpoint=s.url))
            self.assertEqual(len(s.calls), 1)
        with Server(lambda *_: (200, {"hello": "a page that is not an ear"}, {})) as s:
            self.refused("server", "URL", lambda: check(wav(speech(SAID)), MEANT, "kn-IN", endpoint=s.url))

    def test_an_answer_that_is_not_json_is_shown(self):
        ask = lambda s: lambda: check(wav(speech(SAID)), MEANT, "kn-IN", endpoint=s.url)
        with Server(lambda *_: (403, b"error code: 1010", {})) as s:
            self.refused("input", "403: error code: 1010", ask(s))
            # Cloudflare gives that answer to the name of urllib.
            self.assertRegex(s.calls[0]["agent"], r"^strict-ear-py/\d")
        with Server(lambda *_: (200, b"<html>\n<title>Sign in</title>", {})) as s:
            self.refused("server", "<html> <title>Sign in", ask(s))

    def test_every_usual_wav_gives_the_same_words(self):
        said = speech(MEANT)
        stereo = array.array("h", (s for one in said for s in (one, one)))
        slow = array.array("h", (s for one in said for s in (one, one, one)))
        wide = b"".join(b"\0" + s.to_bytes(2, "little", signed=True) for s in said)
        kinds = {"stereo": wav(stereo, channels=2), "24-bit": _riff(1, 24, wide), "float": _riff(3, 32, array.array("f", (s / 32_768 for s in said)).tobytes()), "48 kHz": wav(slow, 48_000)}
        for name, audio in kinds.items():
            with self.subTest(name), Server(lambda form, audio, _: (200, {"lang": "kn-IN", "meant": MEANT, "heard": "", "score": 0, "ms": 0, "words": []}, {})) as s:
                check(audio, MEANT, "kn-IN", endpoint=s.url)
                sent = array.array("h", s.calls[0]["audio"][44:])
                self.assertEqual(len(sent), len(said))
                middle = range(LETTER * 4 + LETTER // 2, len(said), LETTER)  # the middle of each letter: a filter rings at the edges
                self.assertLess(max(abs(sent[i] - said[i]) for i in middle), 120)


def _riff(code, bits, raw):
    head = struct.pack("<4sI8sIHHIIHH", b"RIFF", 36 + len(raw), b"WAVEfmt ", 16, code, 1, RATE, RATE * bits // 8, bits // 8, bits)
    return head + struct.pack("<4sI", b"data", len(raw)) + raw


class Package(unittest.TestCase):
    @unittest.skipUnless(os.path.exists(Path(__file__).parents[3] / "crates/ear"), "only in the repo")
    def test_the_module_is_the_one_that_the_javascript_package_has(self):
        # The JavaScript package checks its own stamp against the Rust code of today.
        js = Path(__file__).parents[2] / "strict-ear/wasm/sources.txt"
        self.assertEqual(files("strict_ear").joinpath("ear.sources.txt").read_text(), js.read_text())
        self.assertEqual(len(plan(MEANT, "kn-IN")["words"]), 5)


if __name__ == "__main__":
    unittest.main()
