"""The Rust core, as a WebAssembly module with three exports. See crates/ear-wasm/src/plain.rs."""
import atexit
import json
import threading
from importlib.resources import files

from ._errors import EarError

_lock = threading.Lock()
_ear = None


def _close():
    """Frees the module while Python is still whole. wasmtime prints a warning when this happens too late."""
    global _ear
    _ear = None


def _call(name, *args):
    global _ear
    with _lock:
        if _ear is None:
            try:
                import wasmtime
            except ImportError:
                raise EarError("input", "this needs the local ear. Install its one part with: pip install 'wasmtime>=30'") from None
            store = wasmtime.Store()
            module = wasmtime.Module(store.engine, files(__package__).joinpath("ear.wasm").read_bytes())
            _ear = store, wasmtime.Instance(store, module, []).exports(store)
            atexit.register(_close)
        store, ear = _ear
        call = json.dumps([name, *args]).encode()
        at = ear["ear_alloc"](store, len(call))
        ear["memory"].write(store, call, at)
        packed = ear["ear_call"](store, at, len(call)) & 0xFFFFFFFFFFFFFFFF
        at, size = packed >> 32, packed & 0xFFFFFFFF
        answer = json.loads(bytes(ear["memory"].read(store, at, at + size)))
        ear["ear_free"](store, at, size)
    if "error" in answer:
        raise EarError("input", answer["error"])
    return answer["ok"]


def plan(meant, lang):
    """Reads a line before any audio exists: its words, and the near words of each."""
    return json.loads(_call("plan", meant, lang))


def next_probes(plan, heard):
    """The listens to run now, from the answers so far. An empty list means done.

    Give a listen that failed back too, with an empty text and ``"failed": True``.
    """
    return json.loads(_call("next", json.dumps(plan), json.dumps(heard)))


def report(plan, heard):
    """Joins all answers into "meant against heard"."""
    return json.loads(_call("report", json.dumps(plan), json.dumps(heard)))


def listens(plan, heard, seconds):
    """Every listen behind the report. ``seconds`` is the length of the clip. Give only the listens that were made."""
    return json.loads(_call("listens", json.dumps(plan), json.dumps(heard), str(seconds)))


def plain_words(plan, heard):
    """What a normal ear wrote for each word: the whole line in one listen, which hides slips. None: not in there."""
    return json.loads(_call("plain_words", json.dumps(plan), json.dumps(heard)))


def rivals(word, lang):
    """The near words that a learner can say in place of a word, the most likely slip first."""
    return json.loads(_call("rivals", word, lang))


def aksharas(text, lang):
    """The written syllables of a text."""
    return json.loads(_call("aksharas", text, lang))


def roman(text, lang):
    """The text in Roman letters. A capital letter means: curl the tongue back."""
    return _call("roman", text, lang)
