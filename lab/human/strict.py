"""The ear, from Python: a pipe to the `ear_jsonl` example of crates/ear.

Set EAR_BIN to the binary. `build_ear.sh` builds it from the commit that the report names.
"""
import functools, json, os, subprocess, threading

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HERE))
with open(os.path.join(HERE, "EAR_VERSION")) as _f:
    VERSION = _f.read().strip()
BIN = os.environ.get("EAR_BIN", os.path.join(HERE, "cache", "bin", "ear-" + VERSION))
_lock = threading.Lock()
_pipe = None


def ask(**req):
    global _pipe
    with _lock:
        if _pipe is None:
            _pipe = subprocess.Popen([BIN], stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True)
        _pipe.stdin.write(json.dumps(req, ensure_ascii=False) + "\n")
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


def words(line, lang):
    """The words of a line, as the ear counts them."""
    return [w["meant"] for w in plan(line, lang)["words"]]


def result(id, answer):
    return dict(id=id, text=answer["text"], words=[dict(text=t, start=s, end=e) for t, s, e in answer["words"]])


@functools.lru_cache(maxsize=None)
def compare(meant, heard, lang):
    return ask(op="compare", meant=meant, heard=heard, lang=lang)


@functools.lru_cache(maxsize=None)
def hear(meant, heard, lang):
    """How the ear reads one listen to one word: text, same, near, distance. None for silence."""
    return ask(op="hear_word", meant=meant, heard=heard, lang=lang)


def report(line, lang, heard):
    return ask(op="report", plan=plan(line, lang), heard=heard)
