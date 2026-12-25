"""Writes record.md and script/<lang>-IN.json: 20 lines for one person to read into a phone, 8 of them with a planted slip.

The lines come from content/pairs. (number, side, slip): the pair, whose line, and whether the near word is said in it.
"""
import json, os
import corpora, strict

HERE = os.path.dirname(os.path.abspath(__file__))
PICK = {
    "kn": [(6, "a", 0), (0, "a", 1), (7, "a", 0), (1, "a", 1), (8, "a", 0), (10, "a", 0), (2, "a", 1), (11, "a", 0), (4, "a", 1), (13, "a", 0),
           (16, "a", 0), (9, "a", 1), (20, "a", 0), (12, "a", 1), (21, "a", 0), (0, "b", 0), (19, "a", 1), (24, "a", 0), (23, "a", 1), (25, "b", 0)],
    "hi": [(1, "a", 0), (0, "a", 1), (2, "a", 0), (5, "a", 1), (3, "b", 0), (6, "a", 0), (11, "a", 1), (8, "a", 0), (12, "a", 1), (9, "a", 0),
           (14, "b", 0), (18, "a", 1), (16, "b", 0), (20, "a", 1), (19, "b", 0), (21, "b", 0), (22, "a", 1), (23, "a", 0), (13, "a", 1), (25, "b", 0)],
    "ta": [(1, "b", 0), (0, "b", 1), (3, "a", 0), (2, "b", 1), (5, "b", 0), (8, "a", 0), (4, "b", 1), (9, "b", 0), (7, "a", 1), (10, "b", 0),
           (12, "a", 0), (11, "a", 1), (13, "b", 0), (16, "a", 1), (15, "a", 0), (18, "a", 0), (17, "a", 1), (20, "b", 0), (24, "a", 1), (25, "a", 0)],
}
HEAD = """# Record your own voice (3 minutes for each language)

Every number in [REPORT.md](REPORT.md) about slips comes from cut and joined recordings. This page tests the ear on a person who
really makes the slip. Any person can do it: a native speaker, or a learner.

1. Open the voice recorder of your phone. A quiet room is best, a street is a harder test.
2. Read each line once, at your normal speed. **One recording for each line.**
3. In the lines marked **SLIP**, say the word in the last column in place of the word in bold. Do it on purpose and say it clearly.
4. Name each file by its line: `kn01.m4a`, `kn02.m4a` and so on. Any sound format is fine.
5. Put the files in one folder and run:

```
export SARVAM_API_KEY=...
./build_ear.sh
./run.sh score_recordings.py path/to/folder
```

It costs about 3 rupees for 20 lines. The recordings stay on your machine, but each line is sent to Sarvam speech-to-text.
Lines that you leave out are skipped. If you made a mistake, record the line again: do not keep a wrong one.

The lines come from `content/pairs`. A model wrote them. If a line is not good language, leave it out and tell us.
"""


def main():
    os.makedirs(os.path.join(HERE, "script"), exist_ok=True)
    md = [HEAD]
    for lang, picks in PICK.items():
        code = corpora.CODES[lang]
        with open(os.path.join(strict.REPO, "content", "pairs", f"{code}.json")) as f:
            pairs = json.load(f)["pairs"]
        rows = []
        md += [f"\n## {corpora.NAMES[lang]}\n", "| File | Read this | In Latin letters | Say it this way |", "|---|---|---|---|"]
        for n, (i, side, slip) in enumerate(picks, 1):
            p, other = pairs[i], "b" if side == "a" else "a"
            line, meant, said = p[side + "Carrier"], p[side], p[other]
            ws = strict.words(line, code)
            assert ws.count(meant) == 1, (lang, i, line, meant)
            roman = lambda w: strict.ask(op="roman", meant=w, lang=code)
            row = dict(id=f"{lang}{n:02d}", line=line)
            if slip:
                row.update(word=ws.index(meant), meant=meant, said=said, kind=p["kind"])
            rows.append(row)
            shown = line.replace(meant, f"**{meant}**", 1) if slip else line
            how = f"**SLIP**: say {said} (*{roman(said)}*, {p[other + 'Meaning']}), not {meant} (*{roman(meant)}*, {p[side + 'Meaning']})" if slip else "as written"
            md.append(f"| {row['id']} | {shown} | {' '.join(roman(w) for w in ws)} | {how} |")
        with open(os.path.join(HERE, "script", f"{code}.json"), "w") as f:
            f.write(f'{{"lang": "{code}", "lines": [\n' + ",\n".join(json.dumps(r, ensure_ascii=False) for r in rows) + "\n]}\n")
    with open(os.path.join(HERE, "record.md"), "w") as f:
        f.write("\n".join(md) + "\n")


if __name__ == "__main__":
    main()
