"""How many questions does a line get, when every slip is a question first ("say that one word once more")?
Free: it reads the cached answers of the bench only. Computer voices.

    BENCH_OFFLINE=1 python3 questions.py hi-IN kn-IN
"""
import concurrent.futures as cf, sys
import measure, sarvam

print("lang  right lines: words, questions, questions in 5 words, lines asked | lines with a slip: questions on the slip, on the right words | not sure in 5 right words | left out")
for lang in sys.argv[1:]:
    rows, out = [], 0
    with cf.ThreadPoolExecutor(4) as ex:
        for f in [ex.submit(measure.run, c) for c in measure.clips(lang, 15, 0)]:
            try:
                rows.append(f.result())
            except (RuntimeError, sarvam.OutOfMoney):
                out += 1
    slips = lambda ws: sum(w["verdict"] == "slip" for w in ws)
    right = [c for c in rows if not c["slip"]]
    wrong = [c for c in rows if c["slip"] and c["spoken"]]
    rest = [w for c in wrong for i, w in enumerate(c["report"]) if i != c["word"]]
    words = [w for c in right for w in c["report"]]
    unsure = sum(w["verdict"] == "unsure" for w in words)
    q = slips(words)
    print(lang, f"{len(words)} {q} {5 * q / len(words):.2f} {sum(slips(c['report']) > 0 for c in right)} of {len(right)} |",
          f"{slips([c['report'][c['word']] for c in wrong])} of {len(wrong)}, {slips(rest)} of {len(rest)} | {5 * unsure / len(words):.2f} | {out}")
