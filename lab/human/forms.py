"""Letters that Unicode can store in two ways and that look the same (Bengali yya and rra, the dotted letters of Hindi, Punjabi and Odia).
Does the ear of EAR_VERSION take the two for two sounds? Counts only, by text, on the kept listens. No call, no key, no cost.

    python3 forms.py

"Two forms": the word of the line and the heard word are the same letters, stored in two ways. "Same form everywhere": the line and all kept listens
are first written in one form (Unicode NFC), and the same ear judges again. A word whose verdict then needs a new listen is "open".
"""
import collections, unicodedata
import corpora, sample, stats, strict, trial, tune

one = lambda s: unicodedata.normalize("NFC", s)


def main():
    for lang in [*corpora.SETS, *corpora.CODES]:
        rows = stats.answers(lang)
        if not rows:
            continue
        code, texts = corpora.code_of(lang), {c["id"]: c["text"] for c in sample.load(lang)}
        two, moved, letters, open_, forms = collections.Counter(), collections.Counter(), 0, 0, collections.Counter()
        for r in rows:
            line = texts[r["id"]]
            kept = [dict(h, text=one(h["text"]), words=[dict(w, text=one(w["text"])) for w in h["words"]]) for h in r["heard"]]
            forms["line"] += line != one(line)
            forms["listen"] += sum(a["text"] != b["text"] for a, b in zip(r["heard"], kept))
            forms["listens"] += len(kept)
            old = strict.report(line, code, r["heard"])["words"]
            heard, missing = tune.replay(one(line), code, kept)
            new, unheard = strict.report(one(line), code, heard)["words"], {i for m in missing for i in trial.listens(m)}
            assert len(old) == len(new), lang
            for i, (a, b) in enumerate(zip(old, new)):
                was, now = tune.what_of(a), "open" if i in unheard else tune.what_of(b)
                if a["heard"] and a["heard"] != a["meant"] and one(a["heard"]) == one(a["meant"]):
                    two[was] += 1
                if was != now:
                    moved[f"{was} to {now}"] += 1
        print(f"{lang}: {forms['line']} of {len(rows)} lines and {forms['listen']} of {forms['listens']} listens are not in NFC. Words in two forms: {dict(two) or 0}. Same form everywhere: {dict(moved) or 'no change'}")


if __name__ == "__main__":
    main()
