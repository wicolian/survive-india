"""Reads the collected number words back with the crate. Prints where the two do not agree."""
import json, os, sys
import ear, sarvam

data = json.load(open(os.path.join(sarvam.HERE, "cache", "numbers.json")))
for lang, said in data.items():
    wrong = [(n, t, ear.ask(op="rupees", meant=t, lang=lang)) for n, t in said.items()]
    wrong = [w for w in wrong if w[2] != int(w[0])]
    print(lang, f"{len(said) - len(wrong)}/{len(said)}", " ".join(f"{n}:{t}={v}" for n, t, v in wrong))
