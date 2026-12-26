import json
import math
import os
import time
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field
from typing import Any, List, Optional, Union

from . import _audio, _core
from ._errors import EarError
from ._http import post

SARVAM = "https://api.sarvam.ai"
#: Sarvam's pay-as-you-go price on 25 Dec 2026: 0.49 rupees a minute, billed by the second.
RUPEES_PER_SECOND = 0.49 / 60
#: Speech-to-text needs some quiet around a single word. The lab measured the ear with this much, in seconds.
QUIET = 0.25
#: Below this the clip is a room with nobody in it.
SILENT = 0.004
#: Seconds and tries for the first listen. A new account gets 150 requests a minute, and the room for more comes back
#: bit by bit. So a listen waits its turn.
WHOLE = 20, 9
#: The same for the other listens. A word that is still late after this is "unsure".
WORD = 12, 9

TIPS = {
    "retroflex": "Curl the tip of your tongue back and touch the roof of your mouth.",
    "length": "Hold the long vowel for two beats, and keep the short one quick.",
    "double": "Stop for a moment on the double sound before you let it go.",
    "aspiration": "Push out a puff of air with the sound.",
    "voicing": "Feel your throat: it hums for g, d and b, and it is still for k, t and p.",
    "vowel": "Listen to the vowel again and copy the shape of the mouth.",
    "nasal": "Let the sound go through your nose.",
    "sibilant": "Move your tongue back a little for sh, and forward for s.",
    "other": "Listen once more, then say {word} slowly.",
}


@dataclass
class Akshara:
    """One written syllable of the meant word."""
    text: str
    roman: str
    ok: bool


@dataclass
class Slip:
    #: retroflex, length, double, aspiration, voicing, vowel, nasal, sibilant or other
    kind: str
    #: Indexes into the aksharas of the word: where the sound differs.
    at: List[int]
    #: One short sentence: how to fix the sound.
    tip: str
    #: The meanings, when the heard word is a real near word. Only from an endpoint.
    meant_meaning: Optional[str] = None
    heard_meaning: Optional[str] = None


@dataclass
class Word:
    meant: str
    meant_roman: str
    heard: str
    heard_roman: str
    #: ok, slip, unsure (the listens do not agree: do not blame the speaker) or missing (not heard)
    verdict: str
    #: Seconds in the clip. Both 0 when the word was not found.
    start: float
    end: float
    slip: Optional[Slip]
    aksharas: List[Akshara]
    #: What a normal ear wrote for this word: plain Saaras, the whole clip in one listen. For a slip, show ``meant``,
    #: ``plain`` and ``heard`` next to each other. The same as ``heard`` when the transcript shows the slip too. None
    #: when nothing in the transcript is close to the word.
    plain: Optional[str] = None
    plain_roman: Optional[str] = None
    #: How strong the proof of a slip is. ``together``: the whole line, or a listen that holds a neighbour too, also wrote
    #: the near word. ``alone``: only the word cut out alone sounded like it, and a right word said fast can do that too.
    #: Ask for the word once more, alone, and blame nobody until then. None: no slip, or an older endpoint.
    proof: Optional[str] = None


@dataclass
class Added:
    """A word that was said and is not in the text. A word said twice is one of these."""
    text: str
    #: How many words of the text come before it.
    at: int
    start: float
    end: float


@dataclass
class Reading:
    """Marks for reading aloud. The numbers in the lists are indexes of ``Report.words``."""
    #: Words read right. A word in doubt counts as right: the reader gets the benefit.
    correct: int
    #: Words the listens did not agree on. Play these to a person.
    in_doubt: List[int]
    #: Words of the text that were not said.
    skipped: List[int]
    #: Words that were said as something else.
    changed: List[int]
    added: List[Added]
    #: From the start of the first word to the end of the last.
    seconds: float
    #: Words correct per minute, the usual measure of reading aloud.
    correct_per_minute: int


@dataclass
class Listen:
    """One listen that was made. Nothing in it is corrected or left out."""
    #: The words that this listen was cut for: indexes of ``Report.words``. The first listen holds all of them.
    words: List[int]
    #: Its place in the clip, in seconds.
    start: float
    end: float
    #: "transcribe" or "verbatim".
    mode: str
    #: What speech-to-text wrote. Empty: it wrote nothing, or the listen failed.
    text: str
    #: ``text`` in Roman letters.
    roman: str = ""
    #: What it wrote for each entry of ``words`` here. The same as ``Word.meant`` when it wrote the word that was meant.
    #: None: nothing in the text can be this word.
    wrote: List[Optional[str]] = field(default_factory=list)
    #: The listen got no answer.
    failed: bool = False


@dataclass
class Usage:
    """What the check used at Sarvam. The money is an estimate from the public price list."""
    calls: int
    seconds: int
    rupees: float
    #: Word listens that got no answer after every try. Their words are "unsure". More than 0: you are over your rate limit.
    lost: int = 0


@dataclass
class Report:
    lang: str
    meant: str
    #: The whole line as speech-to-text wrote it. It hides slips: read ``words`` for the truth.
    heard: str
    #: 0 to 100: the share of the line that was heard as meant. Words in doubt do not count.
    score: int
    words: List[Word]
    ms: int
    #: The same answers, counted the way a teacher marks a passage read aloud. Always there with your own key.
    reading: Optional[Reading] = None
    #: Only with your own key.
    usage: Optional[Usage] = None
    #: What a normal ear wrote for the whole clip, and its Roman letters. An older endpoint does not send them.
    plain: Optional[str] = None
    plain_roman: Optional[str] = None
    #: False: the ear was never scored on real speech in this language. Treat each slip as a question.
    measured: bool = True
    #: Every listen behind the report, also one that failed or that disagrees. An older endpoint does not send them.
    listens: Optional[List[Listen]] = None


def check(
    audio: Union[str, "os.PathLike[str]", bytes],
    meant: str,
    lang: str,
    *,
    api_key: Optional[str] = None,
    endpoint: Optional[str] = None,
    ui: Optional[str] = None,
    sarvam_url: str = SARVAM,
    parallel: int = 16,
) -> Report:
    """Listens to a recording and tells, word by word, what was really said.

    audio: a WAV file, as a path or as bytes. 0.2 to 30 seconds.
    meant: the line that the speaker wanted to say, in the script of the language. Up to 60 words.
    lang: a Sarvam language code, for example "kn-IN".

    Give one of these, or set it in the environment:

    api_key (SARVAM_API_KEY): the ear runs here, and each listen goes to Sarvam with your key. Needs
        ``pip install 'strict-ear[local]'``.
    endpoint (EAR_ENDPOINT): the URL of an ear endpoint. ``ui`` is then the language of the tips.
    """
    started = time.monotonic()
    if not api_key and not endpoint:
        endpoint = os.environ.get("EAR_ENDPOINT")
        api_key = None if endpoint else os.environ.get("SARVAM_API_KEY")
    if not api_key and not endpoint:
        raise EarError("input", "no key. Get one at https://dashboard.sarvam.ai, then run: export SARVAM_API_KEY=your-key (or give check an api_key, or the endpoint of an ear)")
    if not meant.strip():
        raise EarError("input", "meant is empty: give the line that the speaker wanted to say")
    if len(meant.split()) > 60 or len(meant) > 600:
        raise EarError("input", "meant must be 60 words and 600 characters or less")
    if isinstance(audio, (str, os.PathLike)):
        with open(audio, "rb") as f:
            audio = f.read()
    samples, rate = _audio.read_wav(audio)
    seconds = len(samples) / rate
    if not 0.2 <= seconds <= 30:
        raise EarError("audio", f"the clip is {seconds:.1f} seconds, it must be 0.2 to 30")
    if _audio.peak_level(samples, rate) < SILENT:
        raise EarError("audio", "the clip is silent")
    clip = _audio.resample(samples, rate)
    if endpoint:
        fields = {"text": meant, "lang": lang, **({"ui": ui} if ui else {})}
        found = post(endpoint, fields, ("audio", _audio.write_wav(clip, _audio.RATE)), {}, 45, 3, _endpoint_error)
        try:
            return _typed(found, found["ms"], found.get("usage"))
        except (KeyError, TypeError):
            began = f" Its answer starts with: {found}" if isinstance(found, str) else ""
            raise EarError("server", f"the endpoint did not answer with a report. Is the URL right?{began}") from None
    usage = {"calls": 0, "seconds": 0, "rupees": 0.0, "lost": 0}
    found = _hear(clip, meant, lang, api_key, sarvam_url.rstrip("/"), parallel, usage)
    return _typed(found, round((time.monotonic() - started) * 1000), usage)


def _hear(clip, meant, lang, key, url, parallel, usage):
    """The method: plan, then rounds of listens until the ear has enough."""
    plan = _core.plan(meant, lang)
    if not plan["words"]:
        raise EarError("input", "meant holds no words")
    heard = []

    def run(probe):
        nothing = {"id": probe["id"], "text": "", "words": []}
        part = clip
        if probe["span"]:
            start, end = (max(0, round(s * _audio.RATE)) for s in probe["span"])
            quiet = [0.0] * round(QUIET * _audio.RATE)
            part = clip[start:end]
            if not part:
                return nothing, 0
            part = [*quiet, *part, *quiet]
        fields = {"model": "saaras:v4", "mode": probe["mode"], "language_code": lang}
        if probe["times"]:
            fields["timestamp_granularity"] = "word"
        if probe["keyterms"]:
            fields["keyterms"] = json.dumps(probe["keyterms"], ensure_ascii=False)
        wav = _audio.write_wav(part, _audio.RATE)
        try:
            answer = post(f"{url}/speech-to-text", fields, ("file", wav), {"api-subscription-key": key}, *(WORD if probe["span"] else WHOLE), _sarvam_error)
            if not isinstance(answer, dict) or not isinstance(answer.get("transcript"), str):
                raise EarError("server", "speech-to-text answered in an unknown shape")
        except EarError as e:
            # Without the whole line there is nothing to report. Without one word, that word is in doubt.
            if not probe["span"] or e.code in ("key", "credit"):
                raise
            return {**nothing, "failed": True}, 0
        # Sarvam leaves out the time of a word that it could not place.
        words = [w for w in answer.get("words") or [] if w.get("start") is not None and w.get("end") is not None]
        words = [{"text": w["text"], "start": w["start"], "end": w["end"]} for w in words]
        return {"id": probe["id"], "text": answer["transcript"], "words": words}, max(1, math.ceil(len(part) / _audio.RATE))

    with ThreadPoolExecutor(max(1, parallel)) as pool:
        while probes := _core.next_probes(plan, heard):
            for result, seconds in pool.map(run, probes):
                heard.append(result)
                usage["calls"] += seconds > 0
                usage["lost"] += result.get("failed", False)
                usage["seconds"] += seconds
    usage["rupees"] = usage["seconds"] * RUPEES_PER_SECOND
    report = _core.report(plan, heard)
    report["listens"] = _core.listens(plan, heard, len(clip) / _audio.RATE)
    if report["heard"]:
        report["plain"], report["plainRoman"] = report["heard"], _core.roman(report["heard"], lang)
    for w, plain in zip(report["words"], _core.plain_words(plan, heard)):
        if plain:
            w["plain"], w["plainRoman"] = plain, _core.roman(plain, lang)
        w["meantRoman"], w["heardRoman"] = _core.roman(w["meant"], lang), _core.roman(w["heard"], lang)
        for a in w["aksharas"]:
            a["roman"] = _core.roman(a["text"], lang)
        if w["slip"]:
            w["slip"]["tip"] = TIPS[w["slip"]["kind"]].replace("{word}", w["meantRoman"])
    marks = report["reading"]
    marks["inDoubt"], marks["correctPerMinute"] = marks.pop("in_doubt"), marks.pop("correct_per_minute")
    return report


def _typed(r: "dict[str, Any]", ms: int, usage: "Optional[dict[str, Any]]") -> Report:
    words = []
    for w in r["words"]:
        s = w.get("slip")
        words.append(Word(
            w["meant"], w["meantRoman"], w["heard"], w["heardRoman"], w["verdict"], w["start"], w["end"],
            Slip(s["kind"], s["at"], s["tip"], s.get("meantMeaning"), s.get("heardMeaning")) if s else None,
            [Akshara(a["text"], a["roman"], a["ok"]) for a in w["aksharas"]],
            w.get("plain"), w.get("plainRoman"), w.get("proof"),
        ))
    m = r.get("reading")
    reading = Reading(
        m["correct"], m["inDoubt"], m["skipped"], m["changed"],
        [Added(a["text"], a["at"], a["start"], a["end"]) for a in m["added"]], m["seconds"], m["correctPerMinute"],
    ) if m else None
    used = Usage(usage["calls"], usage["seconds"], usage["rupees"], usage.get("lost", 0)) if usage else None
    made = r.get("listens")
    listens = None if made is None else [
        Listen(m["words"], m["from"], m["to"], m["mode"], m["text"], m.get("roman", ""), m.get("wrote", []), m.get("failed", False)) for m in made
    ]
    return Report(r["lang"], r["meant"], r["heard"], r["score"], words, ms, reading, used, r.get("plain"), r.get("plainRoman"), r.get("measured", True), listens)


def _sarvam_error(status, body, retry_after):
    body = body if isinstance(body, dict) else {}
    why = body["error"].get("message") if isinstance(body.get("error"), dict) else body.get("detail")
    if status in (401, 403):
        return EarError("key", "Sarvam refused this key: it is missing or wrong. Copy it again from https://dashboard.sarvam.ai", status)
    if status == 402:
        return EarError("credit", "the Sarvam wallet is empty", status)
    if status == 429:
        return EarError("busy", "this Sarvam key is over its rate limit (150 requests a minute on a new account). Wait a few seconds, then try again", status, retry_after)
    if status >= 500:
        return EarError("server", f"Sarvam had a fault ({status})", status, retry_after)
    return EarError("input", f"Sarvam refused the listen: {why or status}", status)


def _endpoint_error(status, body, retry_after):
    text = f": {body}" if isinstance(body, str) and body else ""
    body = body if isinstance(body, dict) else {}
    code = body.get("error")
    if code not in ("audio", "input", "busy", "budget", "server"):
        code = "busy" if status == 429 else "input" if status < 500 else "server"
    why = body.get("detail") or body.get("message") or f"the endpoint answered with status {status}{text}"
    return EarError(code, why, status, body.get("retryAfter") or retry_after)
