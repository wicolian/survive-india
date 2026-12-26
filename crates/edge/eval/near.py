"""How long does a player wait for an answer, by each way in? Run it after a deploy. About a minute and 2 rupees.

    python3 crates/edge/eval/near.py                 # the live site
    python3 crates/edge/eval/near.py --next          # staging
    python3 crates/edge/eval/near.py --ear 8 --turns 5   # fewer paid calls

Two things are measured, each at least 8 times:

- The work: /v1/ear, one ride turn and one turn of an own talk, straight at the Worker, with the clip and the answer. Paid.
- The way: a post as large as the clip that the Worker refuses, by the front door of three cities and straight. Free. The pauses
  are as long as a person takes, so a cold connection behind the front door is in the number.

A door in the table is its way, less the straight way, plus the work: all pairs of the two, median and slowest. It is not one
measured call. `--check 4` also sends so many real ear calls by the door of Bengaluru, to compare.

The cities are where the front door is. This computer stands in Hyderabad, so the way from a phone to that door is not in it.
Needs dig, and ffmpeg for the own talk. Only the standard library.
"""
import argparse, collections, concurrent.futures, http.client, io, itertools, json, os, socket, ssl, statistics, subprocess, threading, time, uuid, wave

HERE = os.path.dirname(os.path.abspath(__file__))
CITIES = {"Bengaluru": "49.207.192.0/24", "Hyderabad": "49.205.96.0/24", "Mumbai": "49.36.0.0/24"}
TEXT = "ನಮ್ಮ ಹಳ್ಳಿ ತುಂಬಾ ದೂರ ಇದೆ"


class Way:
    """One connection, as a browser keeps it. `ip`: this door of the front door."""

    def __init__(self, host, ip=None):
        self.host, self.ip, self.con, self.used = host, ip or host, None, 0

    def open(self):
        sock = socket.create_connection((self.ip, 443), 10)
        sock.setsockopt(socket.IPPROTO_TCP, socket.TCP_NODELAY, 1)
        self.con = http.client.HTTPSConnection(self.host, timeout=40)
        self.con.sock = ssl.create_default_context().wrap_socket(sock, server_hostname=self.host)

    def send(self, path, fields=None, clip=None, body=None):
        """(ms, status, headers, bytes)."""
        # An old connection can be closed at the other end. A new one is not in the time.
        if self.con is None or time.time() - self.used > 20:
            self.open()
        head = {"user-agent": "survive-check/1.0"}
        if fields is not None:
            b = uuid.uuid4().hex
            data = b"".join(f'--{b}\r\ncontent-disposition: form-data; name="{k}"\r\n\r\n{v}\r\n'.encode() for k, v in fields.items())
            if clip:
                data += f'--{b}\r\ncontent-disposition: form-data; name="audio"; filename="a.wav"\r\ncontent-type: audio/wav\r\n\r\n'.encode() + clip + b"\r\n"
            head["content-type"], body = f"multipart/form-data; boundary={b}", data + f"--{b}--\r\n".encode()
        elif body is not None:
            head["content-type"], body = "application/json", json.dumps(body).encode()
        start = time.perf_counter()
        self.con.request("GET" if body is None else "POST", path, body, head)
        r = self.con.getresponse()
        raw = r.read()
        ms = (time.perf_counter() - start) * 1000
        self.used = time.time()
        return ms, r.status, {k.lower(): v for k, v in r.getheaders()}, raw


def door(host, net):
    ips = subprocess.run(["dig", "+short", "@8.8.8.8", f"+subnet={net}", host, "A"], capture_output=True, text=True).stdout.split()
    return next(ip for ip in ips if ip[0].isdigit())


def steps(headers):
    return {p.split(";")[0].strip(): p for p in headers.get("server-timing", "").split(",") if p.strip()}


def number(step):
    return next((float(x[4:]) for x in step.split(";") if x.strip().startswith("dur=")), 0.0)


def main():
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument("--next", action="store_true")
    a.add_argument("--ear", type=int, default=10)
    a.add_argument("--turns", type=int, default=8)
    a.add_argument("--ways", type=int, default=8)
    a.add_argument("--check", type=int, default=0)
    a = a.parse_args()
    name = "-next" if a.next else ""
    front, straight = f"survive{name}.kelashik.in", f"survive-india{name}.kelashik.workers.dev"
    clip = open(os.path.join(HERE, "lizard-chaitra.wav"), "rb").read()
    ride_clip = open(os.path.join(HERE, "lizard-ride.wav"), "rb").read()

    # A version with the straight way has this post. The app sends it when the microphone opens.
    new = Way(straight).send("/v1/near", {})[1] == 200
    print(f"{front}: {'with' if new else 'without'} the straight way\n")

    entered = collections.defaultdict(collections.Counter)

    def along(city):
        way = Way(straight) if city == "straight" else Way(front, door(front, CITIES[city]))
        way.send("/v1/open")
        out = []
        for _ in range(a.ways):
            time.sleep(4)
            if new:
                way.send("/v1/near", {})
            time.sleep(2)
            ms, status, headers, _ = way.send("/v1/ear", {"text": TEXT, "lang": "none"}, clip)
            assert status == 400, status
            out.append(ms)
            entered[city][headers.get("cf-ray", "?-front only").rsplit("-", 1)[-1]] += 1
        return out

    work, told, failed = collections.defaultdict(list), collections.defaultdict(lambda: collections.defaultdict(list)), []
    rupees = 0.0

    def note(what, answer):
        nonlocal rupees
        ms, status, headers, raw = answer
        rupees += float(headers.get("x-sarvam-rupees", 0))
        if status != 200:
            failed.append(f"{what} {status} {raw[:120]!r}")
            return {}
        work[what].append(ms)
        for step, text in steps(headers).items():
            told[what][step].append((number(text), text))
        return json.loads(raw)

    def pay():
        way = Way(straight)
        way.send("/v1/near" if new else "/v1/open", {} if new else None)
        for i in range(a.ear):
            note("ear", way.send("/v1/ear", {"text": TEXT, "lang": "kn-IN", "ui": "en-IN"}, clip))
        talk = None
        if a.turns:
            raw = way.send("/v1/talk", {"wish": "I want to ask the landlord to fix the tap", "lang": "kn-IN", "ui": "en-IN"})[3]
            talk = next((json.loads(l)["talk"] for l in raw.splitlines() if b'"talk"' in l), None)
        mine = None
        if talk:
            # The computer says the first line of the player, from the sound that the app would play.
            first = next((l for l in talk.get("say", talk.get("lines", [])) if l.get("audio")), None) or {}
            sound = way.send(first["audio"])[3] if first else b""
            pcm = subprocess.run(["ffmpeg", "-v", "error", "-i", "-", "-ar", "16000", "-ac", "1", "-f", "s16le", "-"], input=sound, capture_output=True).stdout
            made = io.BytesIO()
            with wave.open(made, "wb") as w:
                w.setnchannels(1), w.setsampwidth(2), w.setframerate(16000), w.writeframes(pcm)
            mine = made.getvalue()
        for _ in range(a.turns):
            out = json.loads(way.send("/api/start", body={"city": "bengaluru", "scene": "bengaluru-auto", "ui": "en-IN"})[3])
            line = next((l["id"] for l in out.get("say", []) if "ಹಳ್ಳಿ" in l["text"]), None)
            note("ride turn", way.send("/api/turn", {"session": out.get("session"), **({"line": line} if line else {})}, ride_clip))
            if mine:
                note("own talk", way.send("/v1/talk/turn", {"talk": talk["talk"], "ui": "en-IN"}, mine))

    with concurrent.futures.ThreadPoolExecutor() as pool:
        paid = pool.submit(pay)
        cities = [*CITIES, "straight"]
        ways = dict(zip(cities, pool.map(along, cities)))
        paid.result()

    s = lambda ms: f"{ms / 1000:.2f}"
    base = statistics.median(ways["straight"])
    print(f"{'seconds, median and slowest':28}" + "".join(f"{c:>16}" for c in cities))
    print(f"{'the way alone (free)':28}" + "".join(f"{s(statistics.median(w)) + '  ' + s(max(w)):>16}" for w in ways.values()))
    for what, times in work.items():
        cells = []
        for city, way in ways.items():
            all_pairs = times if city == "straight" else [w - base + t for w, t in itertools.product(way, times)]
            cells.append(f"{s(statistics.median(all_pairs))}  {s(max(all_pairs))}")
        print(f"{f'{what} ({len(times)} calls)':28}" + "".join(f"{c:>16}" for c in cells))
    print("\ninto Cloudflare at: " + ", ".join(f"{c} {'/'.join(entered[c])}" for c in cities))
    for what, all_steps in told.items():
        parts = []
        for step, seen in all_steps.items():
            if step.endswith("-city"):
                continue
            place = next((t.split('"')[1] for _, t in all_steps.get(f"{step}-city", []) if '"' in t), "")
            parts.append(f"{step}{f' ({place})' if place else ''} {statistics.median(n for n, _ in seen):.0f}")
        print(f"{what}, median ms of each step on the server: {', '.join(parts)}")
    if a.check:
        way, seen = Way(front, door(front, CITIES["Bengaluru"])), []
        for _ in range(a.check):
            time.sleep(5)
            ms, status, headers, _ = way.send("/v1/ear", {"text": TEXT, "lang": "kn-IN", "ui": "en-IN"}, clip)
            rupees += float(headers.get("x-sarvam-rupees", 0))
            seen.append(ms if status == 200 else float("nan"))
        print("real ear calls by the door of Bengaluru: " + " ".join(map(s, seen)))
    print(f"\n{rupees:.2f} rupees, without the sounds and the plan of the own talk")
    for f in failed:
        print("FAILED", f)


if __name__ == "__main__":
    main()
