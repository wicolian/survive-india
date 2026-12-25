"""Scores what Saaras v4 wrote against the reference text of each clip, and writes report.json, one index file and the
error numbers in the table of REPORT.md.

    python3 -I score.py          (reads cache/, calls nobody, costs nothing)

Word error = (words changed + missing + added) / words in the reference, all clips of a set together. Letter error is
the same count over the letters, with the spaces left out: it forgives a word written as two, or two as one.
Before the count both sides lose what is not a word: Unicode NFC, punctuation of every script (danda, Arabic, Ol Chiki,
Meetei), brackets, zero width marks, capital letters. Arabic script also loses its vowel marks, and the two shapes of
yeh, kaf and heh count as one. Nothing else is forgiven: another spelling of the same word is an error here. A set whose reference text does not match
the sound (DOUBT below) gets no error number at all. A percent in REPORT.md comes from the counts, never from a number that is
already rounded.
"""
import collections, glob, json, os, re, statistics, unicodedata as U

HERE = os.path.dirname(os.path.abspath(__file__))
CACHE = os.path.join(HERE, "cache")
NAMES = dict(zip("as ur ne kok ks sd sa sat mni brx mai doi".split(),
                 "Assamese Urdu Nepali Konkani Kashmiri Sindhi Sanskrit Santali Manipuri Bodo Maithili Dogri".split()))
SAME = str.maketrans({"ي": "ی", "ى": "ی", "ك": "ک", "ه": "ہ", "ھ": "ھ", "ة": "ہ", "ۂ": "ہ", "أ": "ا", "إ": "ا", "ٱ": "ا"})


HF = "https://huggingface.co/datasets/"
SETS = {
    "diarbench": dict(title="Indic DiarBench", url=HF + "sarvamai/indic-diarbench", licence="CC BY 4.0", speech="free talk in online meetings", made_by_sarvam=True),
    "fleurs": dict(title="Google FLEURS, dev", url=HF + "google/fleurs", licence="CC BY 4.0", speech="read sentences"),
    "common-voice": dict(title="Mozilla Common Voice 22.0, test", url=HF + "fsicoli/common_voice_22_0", licence="CC0 1.0", speech="read sentences"),
    "sushrota": dict(title="Su-srota, in_the_wild_test", url=HF + "prathoshap/sushrota-sanskrit-asr-data", licence="CC BY 4.0", speech="recited lines"),
    "respin": dict(title="RESPIN, test", url=HF + "ayush-shunyalabs/Indic_ASR_Eval", licence="CC BY 4.0", speech="read sentences"),
    "omnilingual": dict(title="Meta Omnilingual ASR Corpus", url=HF + "facebook/omnilingual-asr-corpus", licence="CC BY 4.0", speech="answers in their own words"),
}
# The reference text does not match the sound, or not its spelling. Seen after the answers came back. No error is counted for these.
DOUBT = {
    ("ks-IN", "omnilingual"): "the reference of the first clip is another text than the speech",
    ("brx-IN", "omnilingual"): "the reference does not use the usual spelling of Bodo",
    ("kok-IN", "omnilingual"): "the reference spells many words another way than the books do",
    ("sd-IN", "fleurs"): "the reference is in Arabic script and Saaras writes Devanagari, so no word can be counted",
}


def words(s):
    s = U.normalize("NFC", s).casefold()
    arabic = bool(re.search(r"[\u0600-\u06ff]", s))
    if arabic:
        s = "".join(c for c in U.normalize("NFD", s) if not (U.category(c) == "Mn" and c not in "\u0653\u0654"))
        s = U.normalize("NFC", s).translate(SAME)
    # a mark of punctuation or a symbol is a gap between words; the avagraha and the apostrophe inside a word vanish
    s = re.sub(r"[\u200b-\u200f\u2060\ufeff'’ʼऽ]", "", s)
    return "".join(" " if U.category(c)[0] in "PSZC" else c for c in s).split()


def errors(a, b):
    row = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        last, row[0] = row[0], i
        for j, y in enumerate(b, 1):
            last, row[j] = row[j], min(row[j] + 1, row[j - 1] + 1, last + (x != y))
    return row[-1]


def script(s):
    n = collections.Counter(U.name(c, "?").split()[0].title() for c in s or "" if c.isalpha())
    n = {"Ol Chiki" if k == "Ol" else "Meetei Mayek" if k == "Meetei" else k: v for k, v in n.items()}
    return dict(sorted(n.items(), key=lambda x: -x[1]))


def answer(clip, lang):
    import hashlib
    data = open(os.path.join(CACHE, clip), "rb").read()
    p = os.path.join(CACHE, "answers", lang, hashlib.sha256(data + b"saaras:v4 transcribe " + lang.encode()).hexdigest()[:24] + ".json")
    return json.load(open(p)) if os.path.exists(p) else None


def percent(errors, all_of_them):
    """The nearest whole percent, a half goes up, in whole numbers only: 20 of 108 is 18.52, so 19."""
    return f"{(200 * errors + all_of_them) // (2 * all_of_them)}%"


def table(sets):
    """Writes the three error cells of each row of the table in REPORT.md. The words around the table are by hand."""
    path = os.path.join(HERE, "REPORT.md")
    lines, left = open(path).read().split("\n"), {(s["name"], s["title"]): s for s in sets}
    for i, line in enumerate(lines):
        cells = line.split(" | ")
        if len(cells) != 8 or not line.startswith("| ") or cells[0] == "| Language":
            continue
        s = left.pop((cells[0][2:], cells[2].rpartition(" (")[0].removesuffix(" **S**")))
        counted = s["word_error"] is not None
        cells[5:] = [percent(s["word_errors"], s["reference_words"]), percent(s["letter_errors"], s["reference_letters"]), f"{s['clips_without_a_word_error']} |"] if counted else ["not counted", "not counted", " |"]
        lines[i] = " | ".join(cells)
    assert not left, f"no row in REPORT.md for {list(left)}"
    open(path, "w").write("\n".join(lines))


def main():
    index, sets = [], []
    for p in sorted(glob.glob(os.path.join(CACHE, "clips", "*", "*", "clips.json"))):
        lang, kind = p.split(os.sep)[-3:-1]
        rows = []
        for c in json.load(open(p)):
            a = answer(c["clip"], lang)
            if a is None:
                continue
            ref, got = words(c["reference"]), words(a["text"] or "")
            r = dict(lang=lang, set=kind, **c, heard=a["text"], status=a["status"], call_seconds=a["seconds"], words=len(ref), word_errors=errors(ref, got),
                     letters=len("".join(ref)), letter_errors=errors("".join(ref), "".join(got)))
            rows.append(r)
        if not rows:
            continue
        index += rows
        heard = script(" ".join(r["heard"] or "" for r in rows))
        want = script(" ".join(r["reference"] for r in rows))
        same = next(iter(heard), 0) == next(iter(want), 1) and (lang, kind) not in DOUBT
        n, l = sum(r["words"] for r in rows), sum(r["letters"] for r in rows)
        bad, bad_letters = sum(r["word_errors"] for r in rows), sum(r["letter_errors"] for r in rows)
        people = {r.get("speaker") for r in rows}
        named = not any("not named" in str(x) for x in people)
        sets.append(dict(lang=lang, name=NAMES[lang[:-3]], set=kind, **SETS[kind], doubt=DOUBT.get((lang, kind)), clips=len(rows), people=len(people) if named else None,
                         wide=sum(bool(r.get("wide")) for r in rows), answered=sum(bool(r["heard"]) for r in rows),
                         letters_heard=heard, letters_reference=want, reference_words=n, reference_letters=l,
                         word_errors=bad if same else None, letter_errors=bad_letters if same else None,
                         word_error=round(bad / n, 4) if same else None, letter_error=round(bad_letters / l, 4) if same else None,
                         clips_without_a_word_error=sum(r["word_errors"] == 0 for r in rows) if same else None,
                         call_seconds_middle=round(statistics.median(r["call_seconds"] for r in rows), 2),
                         call_seconds_worst=max(r["call_seconds"] for r in rows)))
    with open(os.path.join(CACHE, "index.json"), "w") as f:
        f.write("[\n" + ",\n".join(json.dumps(r, ensure_ascii=False) for r in index) + "\n]\n")
    json.dump(dict(model="saaras:v4", mode="transcribe", rupees=round(sum(x["rupees"] for x in json.load(open(os.path.join(HERE, "cost.json")))), 2), sets=sets),
              open(os.path.join(HERE, "report.json"), "w"), ensure_ascii=False, indent=1)
    table(sets)
    for s in sets:
        print(f"{s['lang']:7}{s['set']:13}{s['clips']:3} clips {str(s['people']):>4} people  answered {s['answered']:2}  word {s['word_error']}  letter {s['letter_error']}  "
              f"clean {s['clips_without_a_word_error']}  {s['call_seconds_middle']} s, worst {s['call_seconds_worst']}  {s['letters_heard']} ref {s['letters_reference']}")


main()
