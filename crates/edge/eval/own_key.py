"""Does a visitor's own key of Sarvam pay for that visitor, and for nobody else? It costs nothing.

    python3 crates/edge/eval/own_key.py         # starts its own edge on port 8824, with Sarvam as a mock on port 8825

The mock takes every key but two: one that it does not know, and one with an empty wallet. Nothing leaves this machine.
"""
import json, os, pathlib, shutil, signal, sys, time, urllib.error, urllib.request
import pots
from play import Voices
from pots import DOOR, Edge, check

GOOD, WRONG, EMPTY = "sk_good_key_of_the_visitor", "sk_wrong_key_of_the_mock", "sk_empty_key_of_the_mock"
TEXT = "ಹಳ್ಳಿಗೆ ಹೋಗಬೇಕು ಅಣ್ಣ"


def ask(edge, path, key=None, body=None, audio=None, method=None, **more):
    """(status, JSON or None, headers). A list for the lines of an answer in parts."""
    head = {"x-front-door-secret": DOOR, "x-visitor-ip": "192.0.2.7", "user-agent": "own-key", **({"x-sarvam-key": key} if key else {}), **more}
    data = b"" if method == "POST" else None
    if audio:
        head["content-type"] = "multipart/form-data; boundary=b"
        data = b"".join(f'--b\r\ncontent-disposition: form-data; name="{k}"\r\n\r\n{v}\r\n'.encode() for k, v in body.items())
        data += b'--b\r\ncontent-disposition: form-data; name="audio"; filename="a.wav"\r\n\r\n' + audio + b"\r\n--b--\r\n"
    elif body is not None:
        head["content-type"], data = "application/json", json.dumps(body).encode()
    try:
        r = urllib.request.urlopen(urllib.request.Request(edge.url + path, data, head, method=method), timeout=60)
    except urllib.error.HTTPError as e:
        r = e
    raw = r.read()
    try:
        return r.status, json.loads(raw), r.headers
    except ValueError:
        return r.status, None, r.headers


def routes(edge, sound, session, song):
    """Every route that costs money."""
    line = {"text": TEXT, "lang": "kn-IN", "ui": "en-IN"}
    phrase = ask(edge, "/v1/phrases")[1][0]
    wish = {"lang": "kn-IN", "ui": "en-IN"}
    return {
        "/v1/ear": lambda k: ask(edge, "/v1/ear", k, line, sound),
        "/v1/ear, a sample": lambda k: ask(edge, "/v1/ear", k, {**line, "fixed": "yes"}, sound),
        "/v1/phrases": lambda k: ask(edge, "/v1/phrases", k, {"lang": phrase["lang"], "phrase": phrase["phrases"][0]["id"], "ui": "en-IN"}, sound),
        "/v1/say": lambda k: ask(edge, "/v1/say", k, wish, sound),
        "/api/turn": lambda k: ask(edge, "/api/turn", k, {"session": session}, sound),
        "/api/audio": lambda k: ask(edge, song, k),
    }


def main():
    edge = Edge(8824, TOTAL_RUPEES=3, DAILY_RUPEES=1000, DAILY_RUPEES_PER_ADDRESS=1000)
    alive = True
    try:
        edge.ready()
        sound, _ = Voices("http://127.0.0.1:8825").say(TEXT, "kn-IN", "chetan_kn_conversation", 1.0)
        spent = lambda: (time.sleep(1), sum(p["total"] for p in edge.count().values() if isinstance(p, dict) and "total" in p))[1]

        asked = lambda key: ask(edge, "/v1/sarvam-key", key, method="POST")[:2]
        check("a good key is good", asked(GOOD) == (200, {"ok": True}), asked(GOOD))
        for name, key, want in (("a wrong key", WRONG, (403, "sarvam_key")), ("an empty wallet", EMPTY, (402, "sarvam_wallet")), ("no key", None, (400, "input")), ("words with spaces", "this is not a key at all", (403, "sarvam_key"))):
            s, b = asked(key)
            check(f"  {name}: {want[1]}", (s, b["error"]) == want, (s, b))

        # The site has money now. So a key that is refused could fall back to ours, and it must not.
        start = ask(edge, "/api/start", GOOD, {"city": "bengaluru", "ui": "en-IN"})[1]
        every = routes(edge, sound, start["session"], next(find_audio(start)))
        for name, call in every.items():
            for key, want in ((WRONG, "sarvam_key"), (EMPTY, "sarvam_wallet")):
                s, b, _ = call(key)
                # A sound that is there already is free for everybody, so it has nothing to refuse.
                free = name == "/api/audio" and s == 200
                check(f"{name}, {want}: refused, and not paid by us", free or (b or {}).get("error") == want, (s, "free" if free else (b or {}).get("error")))
        check("  and the site paid nothing", spent() == 0, spent())
        paid = 0
        # The mock has no Prism, so the last step of /v1/say cannot work here with any key.
        for name, call in ((n, c) for n, c in every.items() if n != "/v1/say"):
            s, b, h = call(GOOD)
            paid += float(h.get("x-sarvam-rupees") or 0)
            check(f"{name} with a good key", s == 200, (s, h.get("x-sarvam-rupees"), "" if s == 200 else b))
        check("  it did cost something at Sarvam, and the site paid nothing", paid > 0 and spent() == 0, f"{paid:.3f} rupees, {spent()} from us")

        # Another visitor, without a key, pays from the pot of the site: the good key above opened nothing for them.
        for _ in range(400):
            s, b, _ = ask(edge, "/v1/ear", None, {"text": TEXT, "lang": "kn-IN", "ui": "en-IN"}, sound)
            if s == 429 and b.get("full") == "ever":
                break
        check("without a key the pot of the site gets empty", ask(edge, "/v1/open")[1].get("reason") == "used_up", b.get("reason"))
        check("  an own key still has live voice", ask(edge, "/v1/open", GOOD)[1] == {"open": True} and ask(edge, "/v1/ear", GOOD, {"text": TEXT, "lang": "kn-IN", "ui": "en-IN"}, sound)[0] == 200)

        s, _, h = ask(edge, "/v1/ear", method="OPTIONS", origin="https://example.com", **{"access-control-request-headers": "x-sarvam-key"})
        check("a page of another site cannot send such a key", "x-sarvam-key" not in (h.get("access-control-allow-headers") or ""), h.get("access-control-allow-headers"))

        os.killpg(edge.run.pid, signal.SIGTERM)
        edge.run.wait()
        alive = False
        time.sleep(2)  # The database closes its files.
        files = [p for p in pathlib.Path(edge.state).rglob("*") if p.is_file()]
        holds = lambda word: [p.name for p in files if word.encode() in p.read_bytes()]
        check("no key in what the Worker stores", holds("bengaluru") and not any(holds(k) for k in (GOOD, WRONG, EMPTY)), f"{len(files)} files")
        log = open(edge.log.name).read()
        check("no key in its log", not any(k in log for k in (GOOD, WRONG, EMPTY)), f"{len(log.splitlines())} lines")
    finally:
        if alive:
            edge.stop()
        else:
            shutil.rmtree(edge.state, ignore_errors=True)
    sys.exit(f"{pots.bad} wrong" if pots.bad else 0)


def find_audio(v):
    if isinstance(v, dict):
        for x in v.values():
            yield from find_audio(x)
    elif isinstance(v, list):
        for x in v:
            yield from find_audio(x)
    elif isinstance(v, str) and v.startswith("/api/audio/"):
        yield v


if __name__ == "__main__":
    main()
