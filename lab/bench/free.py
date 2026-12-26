"""Free speech: which cuts of a known word, and which rule, find a slip and leave right people alone?

    python3 free.py collect        hears each candidate cut once and keeps the raw answer (costs money, says how much before)
    python3 free.py collect --yes  the same, and really pays
    python3 free.py rules          compares the rules on the kept answers. Free

Build the helper first: cargo build -p edge --example free_cuts. FREE_CUTS names another place for it.
LAB_SOUND is the checkout that holds the caches with the sound (lab/human/cache, lab/bench/cache), because none of it is in git.

The clips, all of them old:
  right-dev    real people who read a line with a known word: OpenSLR 79, the people that the ear is tuned on
  right-test   the same from OpenSLR 126 and FLEURS (known.py of lab/human), and Bengali from Common Voice and OpenSLR
  splice       a real voice with a word of another line of the same person in it (lab/human/splice.py)
  demo         our own samples of "namma haLLi tumbaa duura ide" with the lizard, and one with the village
  voice        computer voices that read a line with the near word in it, or the right one (measure.py)
Each one is taken as free speech: nobody tells the ear the line. `mic`: the clip after Opus at 32 kbit/s and 48 kHz with room noise.
"""
import argparse, collections, concurrent.futures as cf, functools, hashlib, itertools, json, math, os, re, subprocess, sys, threading
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HERE))
SOUND = os.environ.get("LAB_SOUND", REPO)
import sarvam  # noqa: E402  (its cache is in this checkout)

RATE = sarvam.RATE
HUMAN, BENCH = (os.path.join(SOUND, "lab", x, "cache") for x in ("human", "bench"))
OUT = os.path.join(sarvam.CACHE, "free.jsonl")
CODES = {"kn": "kn-IN", "bn": "bn-IN"}
EXTRA = [p for p in os.environ.get("FREE_EXTRA", "").split(":") if p]  # more clips of the lizard line: *slip.wav and *right.wav
_lock, _pipe = threading.Lock(), None


def ask(**q):
    global _pipe
    with _lock:
        if _pipe is None:
            _pipe = subprocess.Popen([os.environ.get("FREE_CUTS", os.path.join(REPO, "target", "debug", "examples", "free_cuts"))], stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True)
        _pipe.stdin.write(json.dumps(q, ensure_ascii=False) + "\n")
        _pipe.stdin.flush()
        return json.loads(_pipe.stdout.readline())


def kept(x, lang, mode, times):
    """An old answer of any lab for exactly this request."""
    key = dict(audio=hashlib.sha256(sarvam.wav_bytes(x)).hexdigest(), lang=lang, mode=mode, keyterms=[], times=times)
    h = hashlib.sha256(json.dumps(key, sort_keys=True, ensure_ascii=False).encode()).hexdigest()[:24]
    for root in (sarvam.CACHE, HUMAN, BENCH):
        p = os.path.join(root, "stt", h[:2], h + ".json")
        if os.path.exists(p):
            with open(p, "rb") as f:
                v = json.loads(f.read())
            return dict(text=v.get("transcript") or "", words=[dict(text=w["text"], start=w["start"] or 0.0, end=w["end"] or 0.0) for w in v.get("words") or []])


def price(x):
    return max(1, math.ceil(len(x) / RATE)) * sarvam.STT_PER_SECOND


def wav(path):
    with open(path, "rb") as f:
        return sarvam.samples(f.read())


def exact(path):
    """A spliced clip was heard before it went to a file. This gives samples that go into the same bytes again, so the old answers fit."""
    v = np.round(wav(path) * 32768)
    return (v + np.sign(v) * 0.5) / 32767


def mic(x, seed):
    """As a browser sends it: room noise 25 dB below the voice, 48 kHz, Opus at 32 kbit/s, and back to 16 kHz as the app does."""
    noise = np.cumsum(np.random.default_rng(seed).standard_normal(len(x)))
    noise -= np.convolve(noise, np.ones(800) / 800, "same")
    noise *= np.sqrt(np.mean(x ** 2) / max(1e-12, np.mean(noise ** 2))) * 10 ** (-25 / 20)
    run = lambda *a, data: subprocess.run(["ffmpeg", "-v", "error", *a, "-"], input=data, capture_output=True, check=True).stdout
    opus = run("-f", "f32le", "-ar", str(RATE), "-ac", "1", "-i", "-", "-ar", "48000", "-c:a", "libopus", "-b:a", "32k", "-application", "voip", "-f", "webm", data=(x + noise).astype("<f4").tobytes())
    return np.frombuffer(run("-i", "-", "-ar", str(RATE), "-ac", "1", "-f", "f32le", data=opus), "<f4")


def known_words(code):
    return {w for q in known_pairs() if q[0] == code for w in q[1:]}


@functools.lru_cache(maxsize=None)
def known_pairs():
    with open(os.path.join(REPO, "crates", "ear", "src", "known.txt")) as f:
        return frozenset(tuple(l.split()) for l in f)


def clips():
    demo = [("packages/strict-ear/examples/clips/lizard.wav", True), ("packages/strict-ear/examples/clips/village.wav", False),
            ("crates/edge/eval/lizard-ride.wav", True), ("crates/edge/eval/lizard-chaitra.wav", True), *((p, p.endswith("slip.wav")) for p in EXTRA)]
    for p, slip in demo:
        yield dict(id=os.path.basename(p), set="demo", lang="kn-IN", path=os.path.join(REPO, p), slip=["ಹಳ್ಳಿ", "ಹಲ್ಲಿ"] if slip else None)
    lab = os.path.join(REPO, "lab", "human")
    load = lambda p: (lambda d: d if isinstance(d, list) else d["clips"])(json.load(open(p)))
    seen = set()
    for lang, code in CODES.items():
        lists = [(os.path.join(lab, "tune", lang, "lines.json"), "right-dev"), (os.path.join(lab, "clips", code + ".json"), "right-dev" if lang == "kn" else "right-test"),
                 (os.path.expanduser(f"~/.cache/survive-india/proof-clean/clips/{code}-known.json"), "right-test")]
        for path, name in lists:
            for c in load(path) if os.path.exists(path) else []:
                p = os.path.join(HUMAN, "audio", c["source"], f"{c['id']}.wav")
                # The whole line of many Bengali clips was never heard. Pay only for those with a word of our lists in the text.
                if lang == "bn" and not known_words(code) & set(re.findall(r"[^\s.,?!।\"']+", c["text"])):
                    continue
                if c["id"] not in seen and os.path.exists(p):
                    seen.add(c["id"])
                    yield dict(id=str(c["id"]), set=name, lang=code, path=p, slip=None)
        for path in (os.path.join(lab, "tune", lang, "slips.json"), os.path.join(lab, "splice-plan", code + ".json")):
            for m in load(path):
                for h, at, d, meant, said in ((m["one"], m["one_at"], m["two"], m["a"], m["b"]), (m["two"], m["two_at"], m["one"], m["b"], m["a"])):
                    name = f"{h['id']}+{d['id']}+{at}"
                    p = os.path.join(HUMAN, "splices", lang, name + ".wav")
                    if name not in seen and os.path.exists(p):
                        seen.add(name)
                        yield dict(id=name, set="splice", lang=code, path=p, slip=[meant, said])
        for k, p in enumerate(json.load(open(os.path.join(REPO, "content", "pairs", code + ".json")))["pairs"]):
            from voices import VOICES
            for (meant, said, line), v in itertools.product(((p["a"], p["b"], p.get("aCarrier")), (p["b"], p["a"], p.get("bCarrier"))), VOICES[code]):
                ws = (line or "").split()
                at = next((i for i, w in enumerate(ws) if w.strip(".,?!।") == meant), None)
                if at is None:
                    continue
                for slip in (False, True):
                    text = " ".join(ws[:at] + [said] + ws[at + 1:]) if slip else line
                    key = dict(text=text, language_code=code, speaker=v, pace=1.0, model="bulbul:v4-flash", temperature=0.4, output_audio_codec="wav", speech_sample_rate=RATE)
                    h = hashlib.sha256(json.dumps(key, sort_keys=True, ensure_ascii=False).encode()).hexdigest()[:24]
                    path = os.path.join(BENCH, "tts", h[:2], h + ".wav")
                    if os.path.exists(path):
                        yield dict(id=f"{k}-{meant}-{v}-{'slip' if slip else 'right'}", set="voice", lang=code, path=path, slip=[meant, said] if slip else None)


def cuts(x, w):
    """The candidates: name -> (sound, mode). The places are those of the product: silence of 0.25 s at both ends."""
    n = np.zeros(int(0.25 * RATE), np.float32)
    part = lambda a, b: x[max(0, int(a * RATE)): int(b * RATE)]
    one = lambda a, b: np.concatenate([n, part(a, b), n])
    s, e = w["at"]
    out = {"alone": (one(s - 0.06, e + 0.06), "verbatim"), "tight": (one(s, e), "verbatim"), "plain": (one(s - 0.06, e + 0.06), "transcribe"), "wide": (one(s - 0.12, e + 0.12), "verbatim")}
    if w["before"] and s - w["before"][1] < 0.8:
        out["before"] = (one(w["before"][0] - 0.06, e + 0.06), "verbatim")
    if w["after"] and w["after"][0] - e < 0.8:
        out["after"] = (one(s - 0.06, w["after"][1] + 0.06), "verbatim")
    return out


def collect(pay, sets, most, noisy, names, langs, only):
    pool = cf.ThreadPoolExecutor(6)
    # The way through the microphone is paid again in full, so only clips that can say something: slips that some cut heard.
    useful = {r["id"] for r in load() if not r["slip"] or can_be_caught(r)} if noisy else None

    def hear(x, lang, mode, times=False):
        old = kept(x, lang, mode, times)
        if old or not pay:
            return old
        a = sarvam.listen(x, lang, mode, (), times)
        return dict(text=a["text"], words=[dict(text=t, start=s, end=e) for t, s, e in a["words"]])

    def one(c):
        x = (exact if c["set"] == "splice" else wav)(c["path"])
        if noisy:
            x = mic(x, int(hashlib.sha256(c["id"].encode()).hexdigest()[:8], 16))
        whole = hear(x, c["lang"], "transcribe", True)
        if whole is None:
            return dict(c, need=[price(x)], words=[])
        # A planted slip of a pair that is not in our lists is heard as if it were, or the few real voices would tell nothing.
        listed = not c["slip"] or any((c["lang"], *q) in known_pairs() for q in (c["slip"], c["slip"][::-1]))
        pair = [] if listed else c["slip"]
        words, need = ask(lang=c["lang"], whole=dict(whole, id=0), pair=pair)["words"], []
        if c["slip"]:
            words = [w for w in words if w["meant"] in c["slip"]]
        for w in words[:2]:
            w["wrote"] = {}
            for name, (y, mode) in ((n, c_) for n, c_ in cuts(x, w).items() if n in names) if w["at"] else ():
                a = hear(y, c["lang"], mode)
                if a is None:
                    need.append(price(y))
                else:
                    w["wrote"][name] = a["text"]
        return dict(c, listed=listed, whole=whole, words=words[:2], need=need)

    rows = list(pool.map(one, [c for c in clips() if c["set"] in sets and c["lang"] in langs and (not only or bool(c["slip"]) == (only == "slip")) and (useful is None or c["id"] in useful)][:most]))
    count = collections.defaultdict(lambda: [0, 0, 0, 0.0])
    for r in rows:
        k = count[(r["set"], r["lang"], "slip" if r["slip"] else "right", "listed" if r.get("listed", True) else "not listed")]
        k[0], k[1], k[2], k[3] = k[0] + 1, k[1] + bool(r["words"]), k[2] + len(r["need"]), k[3] + sum(r["need"])
    for k, (n, w, calls, rupees) in sorted(count.items()):
        print(*k, f"{n} clips, {w} with a known word, {calls} listens missing, {rupees:.2f} rupees")
    print(f"missing: {sum(k[3] for k in count.values()):.2f} rupees")
    path = OUT.replace(".jsonl", "-mic.jsonl") if noisy else OUT
    if os.path.exists(path):
        old = {r["id"]: r for r in map(json.loads, open(path))}
        rows = list({**old, **{r["id"]: r for r in rows}}.values())
    with open(path, "w") as f:
        for r in rows:
            f.write(json.dumps(r, ensure_ascii=False) + "\n")


CUTS = ("alone", "tight", "plain", "wide", "before", "after")


def answers(r, w):
    """cut -> right, near or other, and the near word itself."""
    pair = r["slip"] if r["slip"] and not r["listed"] else []
    key = (r["lang"], w["meant"])
    return {n: reads_pair(*key, t, tuple(pair)) for n, t in w["wrote"].items()}


@functools.lru_cache(maxsize=None)
def reads_pair(lang, meant, text, pair):
    a = ask(lang=lang, meant=meant, text=text, pair=list(pair))
    return a["what"], a["near"]


def votes(got, names):
    """How many of these cuts wrote one and the same near word, and how many wrote the right one. A cut that has no place (no neighbour) is no vote."""
    near = collections.Counter(got[n][1] for n in names if n in got and got[n][0] == "near")
    return max(near.values(), default=0), sum(got[n][0] == "right" for n in names if n in got)


def old(got):
    """The rule before: the word alone, and only when that is not right the tight and the plain cut. All three must agree."""
    return votes(got, ("alone", "tight", "plain"))[0] == 3


def together(names, need, most_right=9):
    return lambda got: (lambda v: v[0] >= need and v[1] <= most_right)(votes(got, names))


def after_first(first, more, need, most_right=9):
    """One cut first. When it writes the right word, that is the end. Else the others go, side by side."""
    rule = together((first, *more), need, most_right)
    return lambda got: got.get(first, ("other",))[0] != "right" and rule(got)


def every_rule():
    yield "old", old
    for n in range(2, 7):
        for names in itertools.combinations(CUTS, n):
            for need in range(2, n + 1):
                yield f"{need} of {'+'.join(names)}", together(names, need)
                for first in names:
                    rest = [x for x in names if x != first]
                    yield f"first {first}, then {need} of {'+'.join(names)}", after_first(first, rest, need)


def load(noisy=False):
    path = OUT.replace(".jsonl", "-mic.jsonl") if noisy else OUT
    rows = [json.loads(l) for l in open(path)] if os.path.exists(path) else []
    return [dict(r, got=[answers(r, w) for w in r["words"]]) for r in rows if r["words"]]


def can_be_caught(r):
    return any(w["meant"] == r["slip"][0] and any(a == ("near", r["slip"][1]) for a in g.values()) for w, g in zip(r["words"], r["got"]))


def rules(only, show, noisy):
    rows, table = [r for r in load(noisy) if not r["need"]], []
    groups = collections.defaultdict(list)
    for r in rows:
        if r["slip"] and all(w["meant"] == r["slip"][1] for w in r["words"]):
            # Plain speech-to-text wrote the near word itself, and the scene has no trap for it: he takes the word as it is.
            groups["written in the line", r["set"], r["lang"]].append(r)
        elif r["slip"] and not can_be_caught(r):
            groups["never heard", r["set"], r["lang"]].append(r)
        else:
            groups["slip" if r["slip"] else "right", r["set"], r["lang"]].append(r)
    print({" ".join(k): len(v) for k, v in groups.items()})
    for name, rule in every_rule():
        if only and not re.search(only, name):
            continue
        count = {k: sum(any(rule(g) for g in r["got"]) for r in v) for k, v in groups.items() if k[0] in ("right", "slip")}
        wrong = sum(n for k, n in count.items() if k[0] == "right" and k[1] != "voice")
        table.append((wrong, -sum(n for k, n in count.items() if k[0] == "slip"), len(name), name, count))
    for wrong, caught, _, name, count in sorted(table, key=lambda t: t[:4])[:show]:
        print(f"{wrong:3} questions, {-caught:3} caught | {name:60} | " + ", ".join(f"{' '.join(k)} {n}/{len(groups[k])}" for k, n in count.items()))


if __name__ == "__main__":
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument("what", choices=("collect", "rules"))
    a.add_argument("--yes", action="store_true")
    a.add_argument("--mic", action="store_true")
    a.add_argument("--sets", default="right-dev,right-test,splice,voice,demo")
    a.add_argument("--most", type=int, default=10**6)
    a.add_argument("--cuts", default="alone,tight,plain,wide,before,after")
    a.add_argument("--only", choices=("slip", "right"))
    a.add_argument("--langs", default="kn-IN,bn-IN")
    a.add_argument("--rule", help="rules: only names that match this")
    a.add_argument("--show", type=int, default=30)
    a = a.parse_args()
    collect(a.yes, a.sets.split(","), a.most, a.mic, a.cuts.split(","), a.langs.split(","), a.only) if a.what == "collect" else rules(a.rule, a.show, a.mic)
