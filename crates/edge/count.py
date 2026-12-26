#!/usr/bin/env python3
"""How many rupees did the public and the judges use? Only for us. It costs nothing.

    crates/edge/count.py                 the live site
    crates/edge/count.py next            staging
    crates/edge/count.py http://127.0.0.1:8824 --mock

It reads SARVAM_API_KEY from the environment or from ~/.config/sarvam.env, and sends only a proof made with it that is good
for one minute. The rupees are our estimate by Sarvam's price list. The wallet at Sarvam also pays for staging and the lab.
"""
import base64, hashlib, hmac, json, os, re, sys, time, urllib.request

SITES = {"live": "https://survive.kelashik.in", "next": "https://survive-next.kelashik.in"}


def key():
    if "--mock" in sys.argv:
        return "mock"
    if os.environ.get("SARVAM_API_KEY"):
        return os.environ["SARVAM_API_KEY"]
    found = re.search(r"^(?:export\s+)?SARVAM_API_KEY=[\"']?([^\"'\s]+)", open(os.path.expanduser("~/.config/sarvam.env")).read(), re.M)
    return found.group(1) if found else sys.exit("no SARVAM_API_KEY in ~/.config/sarvam.env")


def proof():
    """The same as `reach::Seal::new(key, "count").close(&true, until)`."""
    what, body = b"count", json.dumps({"until": int(time.time() * 1000) + 60_000, "value": True}, separators=(",", ":")).encode()
    signature = hmac.new(key().encode(), len(what).to_bytes(8, "big") + what + body, hashlib.sha256).digest()
    return base64.urlsafe_b64encode(signature + body).rstrip(b"=").decode()


def main():
    where = next((a for a in sys.argv[1:] if not a.startswith("--")), "live")
    ask = urllib.request.Request(SITES.get(where, where) + "/api/count", headers={"authorization": f"Bearer {proof()}", "user-agent": "count"})
    pots = json.load(urllib.request.urlopen(ask, timeout=20))
    far = pots.pop("guardMs", None)
    if "--json" in sys.argv:
        return print(json.dumps({**pots, "guardMs": far}))
    print(f"{'rupees':8}{'total':>9}{'of':>7}{'left':>9}{'today':>9}{'of':>7}{'one address':>13}{'addresses today':>17}")
    for name, p in pots.items():
        print(f"{name:8}{p['total']:9.2f}{p['totalLimit']:7g}{max(0, p['totalLimit'] - p['total']):9.2f}{p['today']:9.2f}{p['todayLimit']:7g}{p['addressLimit']:13g}{p['addressesToday']:17}")
    if far is not None:
        print(f"the guard answers the Worker in {far} ms")


if __name__ == "__main__":
    main()
