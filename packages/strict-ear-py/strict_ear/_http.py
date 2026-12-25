"""One POST with a form, with tries and a limit on the time. Standard library only."""
import json
import random
import time
import urllib.error
import urllib.request
import uuid

from ._errors import EarError

#: Some servers refuse the name that urllib gives itself: Cloudflare answers it with 403, "error code: 1010".
AGENT = "strict-ear-py/0.1.0"


def post(url, fields, wav, headers, limit, tries, explain):
    """Gives the JSON of the answer, or the start of its text when it is not JSON.

    ``explain(status, body, retry_after)`` makes the error of a refusal.
    """
    edge = uuid.uuid4().hex
    body = b"".join(f'--{edge}\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n{v}\r\n'.encode() for k, v in fields.items())
    name, data = wav
    body += f'--{edge}\r\nContent-Disposition: form-data; name="{name}"; filename="clip.wav"\r\nContent-Type: audio/wav\r\n\r\n'.encode()
    body += data + f"\r\n--{edge}--\r\n".encode()
    headers = {"content-type": f"multipart/form-data; boundary={edge}", "user-agent": AGENT, **headers}
    until = time.monotonic() + limit
    for sent in range(1, tries + 1):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, body, headers), timeout=max(0.1, until - time.monotonic())) as r:
                return _json(r.read())
        except urllib.error.HTTPError as e:
            wait = e.headers.get("retry-after", "")
            error = explain(e.code, _json(e.read()), float(wait) if wait.isdigit() else None)
        except (TimeoutError, OSError) as e:
            late = isinstance(getattr(e, "reason", e), TimeoutError)
            error = EarError("timeout", f"no answer in {limit} seconds") if late else EarError("network", "the request did not get through")
        # The wait that the server asks for, or else 0.2, 0.4, 0.8, 1.6 s and so on. The random part keeps parallel
        # listens from coming back together.
        pause = min(1.6, 0.2 * 2 ** (sent - 1)) if error.retry_after is None else error.retry_after
        wait = pause * (1 + random.random() / 2)
        if error.code not in ("busy", "network", "server") or sent == tries or time.monotonic() + wait >= until:
            raise error
        time.sleep(wait)


def _json(raw):
    try:
        return json.loads(raw)
    except ValueError:
        return " ".join(raw[:400].decode(errors="replace").split())[:120]
