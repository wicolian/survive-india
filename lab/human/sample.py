"""Chooses the clips of the false-alarm test and writes clips/<lang>-IN.json. No audio, no cost.

    python3 sample.py kn ta      some languages (default: all)

The rules, fixed before any clip was heard:
  - the line has 3 to 7 words (Kannada, chosen first: 3 to 12), all in the script of the language: no digits, no Latin letters;
  - the clip is 1.5 to 6.5 seconds long (when the list gives the length);
  - Common Voice: at least 2 people voted that the clip matches its text, and nobody voted against;
  - each line is used once;
  - speakers take turns, women and men take turns, so no voice fills the test;
  - for each speaker, lines that hold a word of content/pairs or of mined-pairs come first (and before them the lines that
    splice.py needs). The rest is in the order of a hash.
"""
import collections, hashlib, json, os, re, sys
import client, corpora, strict

HERE = os.path.dirname(os.path.abspath(__file__))
WANT = 150
# Each word costs one or two paid listens. Kannada was chosen with 12; the others stop at 7 to stay inside the budget.
MOST_WORDS = dict(kn=12)
SCRIPT = dict(kn="\u0c80-\u0cff", ta="\u0b80-\u0bff", te="\u0c00-\u0c7f", ml="\u0d00-\u0d7f", mr="\u0900-\u097f", hi="\u0900-\u097f",
              gu="\u0a80-\u0aff", bn="\u0980-\u09ff", pa="\u0a00-\u0a7f", od="\u0b00-\u0b7f")

# Lines about sex or rape: tune.py leaves them out. In the test they stay, because the choice was fixed, but the public list has no text for them.
SKIP = ("मैथुन गैंगरेप सेक्स बलात्कार दुष्कर्म यौन लैंगिक रेप गे பாலியல் கற்பழி செக்ஸ் అత్యాచార లైంగిక సెక్స్ ലൈംഗിക ബലാത്സംഗ സെക്സ് ধর্ষণ যৌন সেক্স "
        "ਬਲਾਤਕਾਰ ਜਿਨਸੀ ਸੈਕਸ ବଳାତ୍କାର ଯୌନ ଦୁଷ୍କର୍ମ બળાત્કાર જાતીય સેક્સ").split()


def rude(text):
    return any(w.strip(".,!?।").startswith(bad) if len(bad) > 2 else w == bad for w in text.split() for bad in SKIP)


def fits(r, lang, most=None, longest=6.5, votes=2):
    # Letters of the script, the danda, joiners, spaces and plain punctuation.
    if not re.fullmatch(rf"[{SCRIPT[lang]}\u0964\u0965\u200c\u200d\s.,;:!?'\"‘’“”()\-–—…]+", r["text"]):
        return False
    if any(c.isdigit() for c in r["text"]):
        return False
    if "votes" in r and not (r["votes"][0] >= votes and r["votes"][1] == 0):
        return False
    if "seconds" in r and not 1.5 <= r["seconds"] <= longest:
        return False
    return 3 <= len(strict.words(r["text"], corpora.CODES[lang])) <= (most or MOST_WORDS.get(lang, 7))


def pair_words(lang):
    out = set()
    for where in (os.path.join(strict.REPO, "content", "pairs"), os.path.join(HERE, "mined-pairs")):
        path = os.path.join(where, f"{corpora.CODES[lang]}.json")
        if os.path.exists(path):
            with open(path) as f:
                out |= {p[k] for p in json.load(f)["pairs"] for k in "ab"}
    return out


def rank(r, pw, lang):
    n = len(pw.intersection(strict.words(r["text"], corpora.CODES[lang])))
    return (-min(n, 1), hashlib.sha256(r["id"].encode()).hexdigest())


def choose(lang):
    rows = [r for r in corpora.lines(lang) if fits(r, lang)]
    pw = pair_words(lang)
    # The two lines of each planned splice come first: their word times are then known, and a splice costs less.
    import plan_splices
    first = {m[k]["id"] for m in plan_splices.meetings(lang)[0] for k in ("one", "two")}
    queues = collections.defaultdict(list)
    for r in sorted(rows, key=lambda r: (r["id"] not in first, *rank(r, pw, lang))):
        # FLEURS gives no speaker ids: there the lines take turns.
        queues[(r["sex"], r["speaker"] or f"line {r['sentence']}")].append(r)
    by_sex = collections.defaultdict(list)
    for key in sorted(queues, key=lambda k: hashlib.sha256(k[1].encode()).hexdigest()):
        by_sex[key[0]].append(queues[key])
    sexes = [s for s in ("female", "male", "") if by_sex.get(s)]
    # Clips with no sex in the list are used only when one of the two is too small.
    if len(sexes) == 3 and min(sum(map(len, by_sex[s])) for s in sexes[:2]) >= WANT / 2:
        sexes.remove("")
    turn, out, lines = {s: 0 for s in sexes}, [], set()
    people = collections.Counter()
    while len(out) < WANT and any(q for s in sexes for q in by_sex[s]):
        for s in sexes:
            for _ in range(len(by_sex[s])):
                q = by_sex[s][turn[s] % len(by_sex[s])]
                turn[s] += 1
                while q and q[0]["text"] in lines and people[q[0]["text"]] >= (3 if q[0]["source"] == "fleurs" else 1):
                    q.pop(0)
                if q:
                    r = q.pop(0)
                    lines.add(r["text"])
                    people[r["text"]] += 1
                    r["pair"] = bool(pw.intersection(strict.words(r["text"], corpora.CODES[lang])))
                    out.append(r)
                    break
            if len(out) == WANT:
                break
    return out, len(rows)


def path_of(lang):
    """The line list of a set. The lists that mile.py makes stay in the private folder."""
    return os.path.join(client.CLEAN if lang in corpora.SETS else HERE, "clips", f"{corpora.file_of(lang)}.json")


def load(lang, texts=True):
    with open(path_of(lang)) as f:
        clips = json.load(f)["clips"]
    if texts and any(c["text"] is None for c in clips):  # left out of the public list: the text comes from the set itself, by id
        full = {r["id"]: r["text"] for r in corpora.lines(lang)}
        clips = [dict({k: v for k, v in c.items() if k != "note"}, text=c["text"] or full[c["id"]]) for c in clips]
    return clips


def save(lang, clips):
    public = [dict(r, text=None, note="Not a line to print here. sample.load gets the text from the set by the id.") if rude(r["text"]) else r for r in clips]
    rows = ",\n".join(json.dumps(r, ensure_ascii=False) for r in public)
    with open(os.path.join(HERE, "clips", f"{corpora.CODES[lang]}.json"), "w") as f:
        f.write(f'{{"lang": "{corpora.CODES[lang]}", "clips": [\n{rows}\n]}}\n')


def main():
    os.makedirs(os.path.join(HERE, "clips"), exist_ok=True)
    for lang in sys.argv[1:] or corpora.CODES:
        got, fit = choose(lang)
        save(lang, got)
        n = [len(strict.words(r["text"], corpora.CODES[lang])) for r in got]
        print(lang, len(got), "of", fit, "that fit;", len({r["speaker"] for r in got}), "speakers;", dict(collections.Counter(r["sex"] for r in got)),
              sum(n), "words;", sum(r["pair"] for r in got), "with a pair word;", round(sum(r.get("seconds", 0) for r in got)), "s")


if __name__ == "__main__":
    main()
