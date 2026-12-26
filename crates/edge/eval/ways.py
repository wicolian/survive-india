"""Is a voice that goes straight to the Worker paid by the right person, and only once? It costs nothing.

    python3 crates/edge/eval/ways.py            # starts its own edge on port 8824, with Sarvam as a mock on port 8825

See src/near.rs. A request with the secret of the front door came through it. One without it came straight.
"""
import base64, json, sys, time, urllib.error, urllib.request, uuid
import pots
from play import Voices
from pots import CODE, DOOR, Edge, check

TEXT = "ಹಳ್ಳಿಗೆ ಹೋಗಬೇಕು ಅಣ್ಣ"
STRAIGHT = "https://straight.example"


def ask(edge, path, front=None, fields=None, audio=None, body=None, method=None, **head):
    """(status, JSON or None, headers). `front`: the address that the front door names. None: straight."""
    head = {"user-agent": "ways", **{k.replace("_", "-"): v for k, v in head.items()}}
    if front:
        head |= {"x-front-door-secret": DOOR, "x-visitor-ip": front}
    data = b"" if method == "POST" else None
    if fields is not None:
        head["content-type"] = "multipart/form-data; boundary=b"
        data = b"".join(f'--b\r\ncontent-disposition: form-data; name="{k}"\r\n\r\n{v}\r\n'.encode() for k, v in fields.items())
        data += (b'--b\r\ncontent-disposition: form-data; name="audio"; filename="a.wav"\r\n\r\n' + audio + b"\r\n" if audio else b"") + b"--b--\r\n"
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


def main():
    edge = Edge(8824, TOTAL_RUPEES=1000, DAILY_RUPEES=1000, DAILY_RUPEES_PER_ADDRESS=2, JUDGE_TOTAL_RUPEES=1000,
                JUDGE_DAILY_RUPEES_PER_ADDRESS=2, STRAIGHT=STRAIGHT)
    try:
        edge.ready()
        sound, _ = Voices("http://127.0.0.1:8825").say(TEXT, "kn-IN", "chetan_kn_conversation", 1.0)
        line = {"text": TEXT, "lang": "kn-IN", "ui": "en-IN"}
        spent = lambda: (time.sleep(1), {k: v["total"] for k, v in edge.count().items() if isinstance(v, dict)})[1]
        ticket = lambda: ask(edge, "/v1/near", method="POST")[1]["here"]
        way = lambda front, **h: ask(edge, f"/v1/way?here={ticket()}", front, **h)[1]
        voice = lambda pas=None, front=None, **h: ask(edge, "/v1/near", front, line, sound, x_for="/v1/ear", **({"x_way": pas} if pas is not None else {}), **h)
        judge = edge.ask(f"/judge/{CODE}", "192.0.2.9")[1]["set-cookie"].split(";")[0]

        s, b, h = ask(edge, "/v1/way", "192.0.2.1")
        check("the front door says where straight is", (s, b, h["cache-control"]) == (200, {"straight": STRAIGHT}, "no-store"), b)
        check("a ticket that was made up gets no pass", ask(edge, "/v1/way?here=made-up", "192.0.2.1")[0] == 400)

        a, j = way("192.0.2.1")["pass"], way("192.0.2.9", cookie=judge)["pass"]
        check("no cookie and no code in a pass", not any(x in p or x in base64.urlsafe_b64decode(p + "==").decode("latin1") for p in (a, j) for x in (CODE, judge.split("=")[1])))
        s, b, h = voice(a)
        check("a voice goes straight with a pass", s == 200 and len(b["words"]) == 3, (s, h.get("server-timing")))
        check("  and tells its steps", all(x in (h.get("server-timing") or "") for x in ("guard;", "listen;", "ear;", "total;")), h.get("server-timing"))
        s, front, _ = ask(edge, "/v1/ear", "192.0.2.77", line, sound)
        same = lambda r: [(w["meant"], w["heard"], w["verdict"]) for w in r["words"]] + [len(r["listens"])]
        check("  and the ear says the same by both ways", s == 200 and same(front) == same(b), same(b))
        for name, bad in (("changed", a[:-4] + "AAAA"), ("made up", "x"), ("a ticket", ticket())):
            before = spent()
            s, b, h = voice(bad)
            check(f"a pass that is {name}: refused, and nobody pays", (s, b) == (401, {"error": "way"}) and h["access-control-allow-origin"] == "*" and spent() == before, (s, b))

        before = spent()
        s = voice(j)[0]
        after = spent()
        check("a judge who goes straight pays from the pot of the judges", s == 200 and after["judges"] > before["judges"] and after["public"] == before["public"], (before, after))
        s = voice(cookie=judge)[0]
        last = spent()
        check("a cookie says nothing on the straight way", s == 200 and last["judges"] == after["judges"] and last["public"] > after["public"], (after, last))

        for who, head in (("a visitor", {}), ("a judge", {"cookie": judge})):
            ip = "192.0.2.50" if head else "192.0.2.51"
            pas, n = way(ip, **head)["pass"], [0, 0]
            for i in range(90):
                s, b, _ = voice(pas) if i % 2 else ask(edge, "/v1/ear", ip, line, sound, **head)
                if s != 200:
                    break
                n[i % 2] += 1
            full = [voice(pas)[1].get("full"), ask(edge, "/v1/ear", ip, line, sound, **head)[1].get("full")]
            check(f"{who} who uses both ways has one limit", full == ["you", "you"] and min(n) > 1, (n, full))

        pas, empty = way("192.0.2.60")["pass"], spent()["public"]
        s, start, _ = ask(edge, "/v1/near", body={"city": "bengaluru", "ui": "en-IN"}, x_way=pas, x_for="/api/start")
        check("a ride starts straight", s == 200 and start["turn"] == 0, s)
        number, before = uuid.uuid4().hex, spent()
        turn = {"session": start["session"], "line": start["say"][0]["id"], "request": number}
        s, one, h = ask(edge, "/v1/near", None, turn, sound, x_way=pas, x_for="/api/turn")
        check("a turn of a ride goes straight", s == 200 and one["turn"] == 1, (s, h.get("server-timing")))
        paid = spent()
        s, _, _ = ask(edge, "/api/turn", "192.0.2.60", turn, sound)
        check("the same turn by the other way: not done and not paid again", s == 503 and spent() == paid, (s, before, paid))
        s, two, _ = ask(edge, "/api/turn", "192.0.2.60", {**turn, "line": one["say"][0]["id"], "request": uuid.uuid4().hex}, sound)
        check("  and the ride goes on by the front door", s == 200 and two["turn"] == 2, (s, two and two.get("turn")))
        s, receipt, _ = ask(edge, f"/api/receipt?session={start['session']}", "192.0.2.60")
        check("  and its receipt has the turns and the sounds", s == 200 and {"Saaras", "Bulbul"} <= {u["product"] for u in receipt["used"]}, receipt)
        used = spent()["public"] - empty
        check("  and it is what the guard counted for this ride", s == 200 and abs(receipt["rupees"] - used) < 0.02, (receipt["rupees"], round(used, 2)))

        for path in ("/v1/account/me", "/v1/keys", "/api/voice", "/judge/x"):
            s, b, _ = ask(edge, "/v1/near", method="POST", x_for=path)
            check(f"no other route behind the tiny post: {path}", s == 200 and list(b) == ["here"], (s, b))
        s, _, h = ask(edge, "/v1/near", method="OPTIONS", origin="https://survive.kelashik.in", access_control_request_headers="x-way,x-for")
        check("a browser may send the pass", s == 204 and all(x in h["access-control-allow-headers"] for x in ("x-way", "x-for")) and "x-sarvam-key" not in h["access-control-allow-headers"])
    finally:
        edge.stop()
    sys.exit(f"{pots.bad} wrong" if pots.bad else 0)


if __name__ == "__main__":
    main()
