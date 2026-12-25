"""Do the two pots hold when many people come at the same time? It costs nothing.

    python3 crates/edge/eval/pots.py            # starts its own edge on port 8824, with Sarvam as a mock on port 8825

The limits here are small, so that a crowd reaches each of them in some seconds. Nothing leaves this machine.
"""
import collections, concurrent.futures, json, os, shutil, signal, subprocess, sys, tempfile, threading, time, urllib.error, urllib.request
from play import ROOT, Voices

CODE, DOOR = "made-up-judge-code-1234", "made-up-front-door-1234"
bad, rupees = 0, collections.Counter()
LOCK = threading.Lock()


def check(name, ok, seen=""):
    global bad
    bad += not ok
    print(f"{'ok   ' if ok else 'WRONG'} {name}" + (f"   {seen}" if seen != "" else ""), flush=True)


class Edge:
    def __init__(self, port, **limits):
        self.url, self.log = f"http://127.0.0.1:{port}", tempfile.NamedTemporaryFile("w+", suffix=".log")
        every = {"JUDGE_CODE": CODE, "FRONT_DOOR_SECRET": DOOR, "REQUESTS_PER_MINUTE": 100000, "LISTENS_PER_MINUTE": 100000, "HOME": "", **limits}
        more = [x for k, v in every.items() for x in ("--var", f"{k}:{v}")]
        self.state = tempfile.mkdtemp(prefix="pots-")
        self.run = subprocess.Popen(["bash", "crates/edge/dev.sh", "mock", str(port), *more], cwd=ROOT, stdout=self.log, stderr=self.log,
                                    start_new_session=True, env={**os.environ, "STATE": self.state})

    def ready(self):
        for _ in range(900):
            try:
                return urllib.request.urlopen(self.url + "/v1/open", timeout=2).read()
            except OSError:
                if self.run.poll() is not None:
                    break
                time.sleep(0.2)
        sys.exit("the edge did not start:\n" + open(self.log.name).read()[-2000:])

    def ask(self, path, who, cookie=None, body=None, audio=None):
        """(status, headers, bytes). `who` is the address of the visitor."""
        head = {"x-front-door-secret": DOOR, "x-visitor-ip": who, "user-agent": "pots", **({"cookie": cookie} if cookie else {})}
        data = None
        if audio:
            head["content-type"] = "multipart/form-data; boundary=b"
            data = b"".join(f'--b\r\ncontent-disposition: form-data; name="{k}"\r\n\r\n{v}\r\n'.encode() for k, v in body.items())
            data += b'--b\r\ncontent-disposition: form-data; name="audio"; filename="a.wav"\r\n\r\n' + audio + b"\r\n--b--\r\n"
        elif body is not None:
            head["content-type"], data = "application/json", json.dumps(body).encode()
        try:
            r = urllib.request.build_opener(Stay).open(urllib.request.Request(self.url + path, data, head), timeout=60)
        except urllib.error.HTTPError as e:
            r = e
        with LOCK:
            rupees[self.url, bool(cookie)] += float(r.headers.get("x-sarvam-rupees") or 0)
        return r.status, r.headers, r.read()

    def count(self):
        out = subprocess.run([sys.executable, "crates/edge/count.py", self.url, "--mock", "--json"], cwd=ROOT, capture_output=True, text=True, check=True)
        return json.loads(out.stdout)

    def stop(self):
        os.killpg(self.run.pid, signal.SIGTERM)
        self.run.wait()
        shutil.rmtree(self.state, ignore_errors=True)


class Stay(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *_):
        return None


def crowd(work, many, hands=40):
    with concurrent.futures.ThreadPoolExecutor(hands) as pool:
        return list(pool.map(work, range(many)))


def why(answers):
    """How often each answer came: "yes", or the reason and whose limit it was."""
    seen = collections.Counter()
    for status, _, body in answers:
        no = json.loads(body) if status == 429 else {}
        seen["yes" if status == 200 else f"{no.get('reason')}/{no.get('full')}{'/back' if no.get('retryAfter') else ''}" if no else str(status)] += 1
    return dict(seen)


def until_empty(edge, pot, work, many):
    """Crowd after crowd, until every answer of a crowd is no. Gives the answers of all of them and of the last one."""
    every = collections.Counter()
    for _ in range(12):
        last = why(crowd(work, many))
        every.update(last)
        time.sleep(0.5)
        p = edge.count()[pot]
        if p["total"] > p["totalLimit"]:
            break
        if "yes" not in last:
            return dict(every), last
    return dict(every), last


def open_link(edge, code):
    status, head, _ = edge.ask(f"/judge/{code}", "198.51.100.1")
    return status, head.get("location"), (head.get("set-cookie") or "").split(";")[0] or None


def money(edge, sound, text):
    say = lambda who, cookie=None: edge.ask("/v1/ear", who, cookie, {"text": text, "lang": "kn-IN", "ui": "en-IN"}, sound)
    settled = lambda: time.sleep(1)
    one = say("192.0.2.200")
    print(f"      one line at the ear: {one[1].get('x-sarvam-rupees')} rupees")

    got, last = until_empty(edge, "public", lambda i: say(f"192.0.2.{i % 50}"), 120)
    pots = edge.count()
    check("120 calls at once, again and again: the public total holds", 0 < pots["public"]["total"] <= pots["public"]["totalLimit"], f"{pots['public']['total']:.2f} of {pots['public']['totalLimit']}, {got}")
    check("  at the end each refusal says that the money is used up, and before that some say busy", set(last) == {"used_up/ever"} and set(got) <= {"yes", "used_up/ever", "503"}, last)
    check("  the judges' pot gave nothing", pots["judges"]["total"] == 0)
    seen = json.loads(edge.ask("/v1/open", "192.0.2.7")[2])
    check("  /v1/open says it too, and gives no time", seen == {"open": False, "reason": "used_up", "full": "ever"}, seen)

    right, wrong, short = open_link(edge, CODE), open_link(edge, CODE[:-1] + "5"), open_link(edge, "x")
    check("a wrong code gives the same answer as the right one, and no cookie", wrong == short == right[:2] + (None,) and right[2] is not None, wrong)
    cookie = right[2]
    check("a made-up cookie is the public", why([say("192.0.2.9", cookie[:-3] + "abc")]) == {"used_up/ever": 1})
    check("a judge has live voice when the public has none", json.loads(edge.ask("/v1/open", "198.51.100.1", cookie)[2]) == {"open": True})

    got = why(crowd(lambda _: say("198.51.100.1", cookie), 120))
    settled()
    pots = edge.count()
    check("120 calls at once from one judge: the limit of an address holds", 0 < pots["judges"]["today"] <= pots["judges"]["addressLimit"], f"{pots['judges']['today']:.2f} of {pots['judges']['addressLimit']}, {got}")
    check("  and it says that it opens at midnight", set(got) == {"yes", "closed/you/back"}, got)
    got, last = until_empty(edge, "judges", lambda i: say(f"198.51.100.{i % 40 + 2}", cookie), 120)
    pots = edge.count()
    check("120 calls at once from 40 judges, again and again: their total holds", 0 < pots["judges"]["total"] <= pots["judges"]["totalLimit"], f"{pots['judges']['total']:.2f} of {pots['judges']['totalLimit']}, {got}")
    check("  at the end each refusal says that the money is used up", set(last) == {"used_up/ever"} and set(got) <= {"yes", "used_up/ever", "503"}, last)
    for pot, judges in (("public", False), ("judges", True)):
        # The cookie that was made up pays from the public pot, and it was refused.
        spent = rupees[edge.url, judges]
        check(f"count.py agrees with the prices on the answers: {pot}", abs(spent - pots[pot]["total"]) < 0.01, f"{spent:.3f} and {pots[pot]['total']:.3f}")


def main():
    edge = Edge(8824, TOTAL_RUPEES=6, DAILY_RUPEES=1000, DAILY_RUPEES_PER_ADDRESS=1000, JUDGE_TOTAL_RUPEES=6, JUDGE_DAILY_RUPEES_PER_ADDRESS=2)
    try:
        edge.ready()
        text = "ಹಳ್ಳಿಗೆ ಹೋಗಬೇಕು ಅಣ್ಣ"
        sound, _ = Voices("http://127.0.0.1:8825").say(text, "kn-IN", "chetan_kn_conversation", 1.0)
        money(edge, sound, text)
        start = json.loads(edge.ask("/api/start", "198.51.100.9", None, {"city": "bengaluru", "ui": "en-IN"})[2])
        check("no ride starts without money, and it says why", start.get("reason") == "used_up", start.get("reason"))
        # The lines of wrangler itself name each path. The Worker's own lines must hold no secret and no address.
        ours = [l for l in open(edge.log.name).read().split("Ready on", 1)[-1].splitlines() if "[wrangler" not in l]
        found = [l for l in ours if any(x in l for x in (CODE, DOOR, "__Host-judge", "192.0.2.", "198.51.100."))]
        check("no secret and no address in the Worker's own log", not found, f"{len(ours)} lines" if not found else found[0][:80])
    finally:
        edge.stop()
    sys.exit(f"{bad} wrong" if bad else 0)


if __name__ == "__main__":
    main()
