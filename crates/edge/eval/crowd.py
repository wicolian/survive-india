"""One person who takes too much, and others who only want to play. Local only: it needs the mock and an empty state.

    export STATE=$(mktemp -d)
    crates/edge/dev.sh mock 8824 --var DAILY_RUPEES_PER_ADDRESS:3 --var DAILY_RUPEES:1000 --var KEYS_DAILY_RUPEES:1000 &
    python3 crates/edge/eval/crowd.py --edge http://localhost:8824

It takes about 4 minutes. The local Worker believes the header `cf-connecting-ip`. Cloudflare writes it itself, so nobody can
choose an address there.
"""
import argparse, base64, hashlib, json, os, secrets, subprocess, sys, threading, time, urllib.error, urllib.request
import play
from check import LINE, PASSAGE, wav
from play import Voices, call, read

LONG = " ".join((PASSAGE + " " + PASSAGE).split()[:60])
bad = 0


def check(name, ok, seen=""):
    global bad
    bad += not ok
    print(("ok   " if ok else "FAIL ") + name + (f"   {seen}" if seen else ""), flush=True)


def by(address, path, fields=None, files=None, body=None, key=None):
    """A call from this address. Gives (status, answer, ms, rupees)."""
    keep, play.NAME = play.NAME, {**play.NAME, "cf-connecting-ip": address}
    try:
        s, out, _, ms = call(EDGE + path, fields, files, body, key)
        return s, json.loads(out) if out[:1] == b"{" else out, ms, play.LAST.rupees
    finally:
        play.NAME = keep


def account(path, body, address, origin, cookie=None):
    h = {**play.NAME, "content-type": "application/json", "cf-connecting-ip": address, "origin": origin}
    if cookie:
        h["cookie"] = cookie
    try:
        r = urllib.request.urlopen(urllib.request.Request(EDGE + path, json.dumps(body).encode(), h), timeout=20)
    except urllib.error.HTTPError as e:
        r = e
    return r.status, read(r.status, r.read()), "; ".join(c.split(";")[0] for c in r.headers.get_all("set-cookie") or [])


def keys(n):
    """New accounts with one key each, straight into the local database: a passkey needs a browser."""
    sha = lambda text: hashlib.sha256(text.encode()).hexdigest()
    b64 = lambda b: base64.urlsafe_b64encode(b).decode().rstrip("=")
    made, sql, now = [], "", int(time.time() * 1000)
    for i in range(n):
        key, player = "si_ear_" + secrets.token_hex(24), b64(secrets.token_bytes(16))
        key += sha(key)[:8]
        made.append(key)
        sql += f"INSERT INTO players VALUES ('{player}', NULL, {now}, {now}, {now});"
        sql += f"INSERT INTO api_keys (id, player, hash, name, hint, cap, made_at) VALUES ('k{now}{i}', '{player}', '{sha(key)}', 'test', 'si_ear_', 10000000, {now});"
    subprocess.run(["npx", "--yes", "wrangler@4.177.0", "d1", "execute", "survive-india", "--local", "--persist-to", os.environ["STATE"], "--command", sql],
                   cwd=play.ROOT, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    return made


def main():
    global EDGE
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument("--edge", default="http://localhost:8824")
    a.add_argument("--seconds", type=int, default=40)
    a = a.parse_args()
    EDGE = a.edge
    voices = Voices(EDGE.rsplit(":", 1)[0] + ":" + str(int(EDGE.rsplit(":", 1)[1]) + 1))
    say = lambda text: voices.say(text, "kn-IN", "chaitra_kn_conversation", 1.0)[0]
    line, passage = say(LINE), say(PASSAGE)
    ear = lambda who, text, sound, key=None: by(who, "/v1/ear", {"text": text, "lang": "kn-IN", "ui": "en-IN"}, {"audio": sound}, key=key)

    # A post from a page of somebody else must not use up the knocks of the visitor.
    for _ in range(151):
        account("/v1/account/guest", {}, "10.4.0.1", "https://example.com")
    s, out, _ = account("/v1/account/guest", {}, "10.4.0.1", EDGE)
    check("other pages cannot lock a visitor out of the sign-in", s == 200, f"{s} {out.get('error', '')}")

    # Honest work: a passage of 30 words, three times. A person needs 12 seconds to say it.
    got = []
    for _ in range(3):
        time.sleep(12)
        got.append(ear("10.1.0.1", PASSAGE, passage)[0])
    check("a passage of 30 words, three times", got == [200] * 3, got)

    # The limit of an address here is 3 rupees. Five keys at the same address may not spend more than that.
    spent, last = 0.0, []
    for key in keys(5):
        for _ in range(40):
            s, out, _, rupees = ear("10.5.0.1", PASSAGE, passage, key)
            spent += rupees
            if s == 503:
                time.sleep(2)
            elif s != 200:
                break
        last.append((s, out.get("error")))
    check("one person with five keys stays at the limit of an address", 0.5 < spent <= 3, f"{spent:.2f} rupees, then {last}")
    s, out, _, _ = ear("10.5.0.2", PASSAGE, passage, keys(1)[0])
    check("a developer at another address goes on", s == 200, f"{s} {out.get('error', '')}")

    # The loud one: 4 calls at a time, 0.64 s of sound, 60 words. No key.
    stop, loud = time.monotonic() + a.seconds, []
    short = wav(b"\x10\x20" * int(16000 * 0.64))
    half = line[:44 + int(32000 * 0.64)] if line[:4] == b"RIFF" else short

    def shout():
        while time.monotonic() < stop:
            loud.append(ear("10.2.0.1", LONG, short)[0])

    # And the same person with a text that fits in the clip.
    def fits():
        while time.monotonic() < stop:
            loud.append(ear("10.2.0.1", " ".join(LONG.split()[:12]), short)[0])

    jobs = [threading.Thread(target=t) for t in (shout, shout, fits, fits, fits, fits)]
    [j.start() for j in jobs]
    time.sleep(2)
    checks, turns = [], []
    while time.monotonic() < stop:
        n = len(checks)
        s, _, ms, _ = ear(f"10.3.0.{n % 3}", LINE, line)
        checks.append((s, round(ms)))
        who = f"10.3.1.{n % 3}"
        out = by(who, "/api/start", body={"city": "bengaluru", "ui": "en-IN"})[1]
        s, _, ms, _ = by(who, "/api/turn", {"session": out.get("session", "")}, {"audio": line})
        turns.append((s, round(ms)))
        time.sleep(3)
    [j.join() for j in jobs]
    check("honest checks while one person shouts", all(s == 200 and ms < 4000 for s, ms in checks), checks)
    check("honest turns while one person shouts", all(s == 200 and ms < 4000 for s, ms in turns), turns)
    print(f"     the loud one: {len(loud)} calls, " + ", ".join(f"{loud.count(s)} times {s}" for s in sorted(set(loud))))

    print(f"{bad} failed" if bad else "all good")
    return bad


if __name__ == "__main__":
    sys.exit(main())
