"""Can anybody spend more than the limits? Many calls at once to /v1/ear, with and without a developer's key.

    STATE=$(mktemp -d) crates/edge/dev.sh mock 8824 --var DAILY_RUPEES:6 --var DAILY_RUPEES_PER_ADDRESS:2 --var LISTENS_PER_MINUTE:100000 --var REQUESTS_PER_MINUTE:1000
    python3 crates/edge/eval/money.py --state <the same folder>

It runs against the stand-in for Sarvam, so it costs nothing. It writes three keys into the local database itself: a key
is made with a passkey, and crates/account tests that part.
"""
import argparse, concurrent.futures, hashlib, json, os, secrets, subprocess, sys, time
from check import LINE
from play import LAST, ROOT, Voices, call, read

DAY, ADDRESS, SMALL = 6.0, 2.0, 1.0


def sql(state, text):
    out = subprocess.run(["npx", "--yes", "wrangler@4.177.0", "d1", "execute", "survive-india", "--local", "--persist-to", state, "--json", "--command", text],
                         cwd=ROOT, capture_output=True, text=True)
    if out.returncode:
        sys.exit(out.stdout + out.stderr)
    return json.loads(out.stdout[out.stdout.index("["):])[0]["results"]


def new_key(name, cap):
    """The secret, and the SQL that a developer's own click would have run."""
    random = secrets.token_hex(24)
    secret = "si_ear_" + random + hashlib.sha256(("si_ear_" + random).encode()).hexdigest()[:8]
    now = int(time.time() * 1000)
    return secret, (f"INSERT INTO players (id, made_at, saved_at, seen_at) VALUES ('{name}', {now}, {now}, {now});"
                    f"INSERT INTO api_keys (id, player, hash, name, hint, cap, made_at) VALUES ('{name}', '{name}', "
                    f"'{hashlib.sha256(secret.encode()).hexdigest()}', '{name}', 'si_ear_', {int(cap * 1e6)}, {now});")


def main():
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument("--edge", default="http://127.0.0.1:8824")
    a.add_argument("--voices", default="http://127.0.0.1:8825")
    a.add_argument("--state", required=True)
    a = a.parse_args()
    bad = []

    def check(name, ok, seen):
        bad.extend([] if ok else [name])
        print(("ok   " if ok else "FAIL ") + f"{name}   {seen}")

    sound = Voices(a.voices).say(LINE, "kn-IN", "chaitra_kn_conversation", 1.0)[0]

    def ear(secret=None):
        s, body, _, _ = call(a.edge + "/v1/ear", {"text": LINE, "lang": "kn-IN"}, {"audio": sound}, key=secret)
        return s, read(s, body), LAST.rupees

    def crowd(secrets):
        """Waves of 24 calls, 12 at a time, until a whole wave is refused: a call holds its worst price while it runs, so
        one wave stops early. Gives the rupees that were spent, the refusals and the number of good answers."""
        got, wave = [], [(200,)]
        while any(w[0] == 200 for w in wave):
            with concurrent.futures.ThreadPoolExecutor(12) as pool:
                wave = list(pool.map(ear, (secrets * 24)[:24]))
            got += wave
            time.sleep(0.5)
        return sum(p for _, _, p in got), [(s, b) for s, b, _ in got if s != 200], sum(s == 200 for s, _, _ in got)

    state = os.path.abspath(a.state)
    (small, one), (big, two), (other, three) = new_key("small", SMALL), new_key("big", 20), new_key("other", 20)
    sql(state, one + two + three)
    everything = 0

    typo = small[:-1] + ("0" if small[-1] != "0" else "1")
    s, b, price = ear(typo)
    check("a wrong key", (s, b["error"], price) == (401, "key", 0), (s, b["error"]))

    spent, no, good = crowd([None])
    everything += spent
    check("no key: the limit of the address holds", ADDRESS / 2 < spent <= ADDRESS and no and all(b.get("full") == "you" and b["retryAfter"] > 0 for _, b in no),
          f"{good} answers, {spent:.2f} of {ADDRESS} rupees, then {no[0] if no else None}")

    spent, no, good = crowd([small])
    everything += spent
    check("a key: its own limit holds, and the full address does not stop it", SMALL / 4 < spent <= SMALL and no and all(s == 429 and b["error"] == "budget" for s, b in no),
          f"{good} answers, {spent:.2f} of {SMALL} rupees, then {no[0] if no else None}")
    time.sleep(1)
    row = sql(state, "SELECT calls, spent, held, audio_ms FROM key_days WHERE api_key = 'small'")[0]
    check("the use of the key is written down", row["calls"] == good and abs(row["spent"] / 1e6 - spent) < 0.01 and row["held"] == 0 and row["audio_ms"] > 0, row)

    spent, no, good = crowd([None, big, other])
    everything += spent
    check("all together: the limit of the day holds", everything <= DAY and DAY - everything < 1 and any(b.get("full") == "street" for _, b in no),
          f"{everything:.2f} of {DAY} rupees")
    s, body, _, _ = call(a.edge + "/v1/open")
    check("the street says that it is full", read(s, body) | {"retryAfter": 0} == {"open": False, "full": "street", "retryAfter": 0}, read(s, body))
    s, body, _, _ = call(a.edge + "/api/start", body={"city": "bengaluru", "ui": "en-IN"})
    check("no ride starts that cannot end", s == 429 and read(s, body)["error"] == "budget", read(s, body))
    print("all good" if not bad else f"{len(bad)} failed")
    return len(bad)


if __name__ == "__main__":
    sys.exit(main())
