"""Prints the clips where one listen did not read as it should: python3 show.py kn-IN cut120 [clean|slip]"""
import sys
import study
lang, name = sys.argv[1:3]
for r in study.load([lang]):
    lab, planted = study.reads(r).get(name, ("", False))
    good = lab == "same" if r["truth"] == "clean" else planted
    if not good and (len(sys.argv) < 4 or sys.argv[3] == r["truth"]):
        print(r["truth"], r["voice"][:9], r["meant"], "/", r["said"], "|", r["text"], "|", lab, "|", r["listens"][name]["text"])
