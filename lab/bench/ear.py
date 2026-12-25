"""The crate, from Python: a pipe to `cargo run --example ear_jsonl`."""
import functools, json, os, subprocess, threading

REPO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
BIN = os.environ.get("EAR_BIN", os.path.join(REPO, "target-ear", "release", "examples", "ear_jsonl"))
LOG = os.environ.get("EAR_LOG")  # a file that keeps each request, for same.py
_lock = threading.Lock()
_pipe = None


def ask(**req):
    global _pipe
    with _lock:
        if _pipe is None:
            _pipe = subprocess.Popen([BIN], stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True)
        line = json.dumps(req, ensure_ascii=False) + "\n"
        if LOG:
            with open(LOG, "a") as f:
                f.write(line)
        _pipe.stdin.write(line)
        _pipe.stdin.flush()
        v = json.loads(_pipe.stdout.readline())
    if isinstance(v, dict) and "error" in v:
        raise RuntimeError(v["error"])
    return v


@functools.lru_cache(maxsize=None)
def _plan(line, lang):
    return json.dumps(ask(op="plan", meant=line, lang=lang))


def plan(line, lang):
    return json.loads(_plan(line, lang))


def heard(id, answer):
    words = [dict(text=t, start=s, end=e) for t, s, e in answer.get("words", [])]
    return dict(id=id, text=answer["text"], words=words)


@functools.lru_cache(maxsize=None)
def hear(meant, said, lang):
    """How the crate reads one listen to one word: a dict with text, same, near, distance. None for silence."""
    return ask(op="hear_word", meant=meant, heard=said, lang=lang)


def label(meant, said, lang):
    """"same", "near", "far", or "" for silence."""
    h = hear(meant, said, lang)
    return "" if h is None else "same" if h["same"] else "near" if h["near"] else "far"
