"""Asks Sarvam-Translate what the survival phrases of content/gentle mean in English. A second opinion, never a source.

One call for each language, all ten phrases in it, one on each line. Answers stay in cache/, a second run costs nothing.
Translate costs 2 rupees for 1,000 characters (docs.sarvam.ai pricing page, 23 December 2026).

    python3 -I second_opinion.py
"""
import hashlib, json, os, time
import requests

HERE = os.path.dirname(os.path.abspath(__file__))
COST, CACHE = os.path.join(HERE, "cost.json"), os.path.join(HERE, "cache", "english")
GENTLE = os.path.join(HERE, "..", "..", "content", "gentle")
CAP = 14.5
os.makedirs(CACHE, exist_ok=True)
for name in sorted(os.listdir(GENTLE)):
    d = json.load(open(os.path.join(GENTLE, name)))
    text = "\n".join(p["text"] for p in d["phrases"])
    path = os.path.join(CACHE, hashlib.sha256((d["lang"] + text).encode()).hexdigest()[:24] + ".json")
    if not os.path.exists(path):
        ledger, rupees = json.load(open(COST)), round(len(text) * 0.002, 5)
        if sum(x["rupees"] for x in ledger) + rupees > CAP:
            raise SystemExit("the cap is reached")
        r = requests.post("https://api.sarvam.ai/translate", headers={"api-subscription-key": os.environ["SARVAM_API_KEY"]}, timeout=60,
                          json=dict(input=text, source_language_code=d["lang"], target_language_code="en-IN", model="sarvam-translate:v1"))
        if r.status_code != 200:
            print(d["lang"], r.status_code, r.text[:200]); time.sleep(6); continue
        json.dump(r.json(), open(path, "w"), ensure_ascii=False)
        ledger.append(dict(at=time.strftime("%Y-%m-%d %H:%M"), what="translate sarvam-translate:v1", lang=d["lang"], characters=len(text), rupees=rupees))
        with open(COST, "w") as f:
            f.write("[\n" + ",\n".join(json.dumps(x, ensure_ascii=False) for x in ledger) + "\n]\n")
        time.sleep(6)
    said = json.load(open(path))["translated_text"].split("\n")
    print(f"## {d['lang']}  {len(said)} lines")
    for p, e in zip(d["phrases"], said + ["?"] * 10):
        print(f"  {p['id']:15}{p['line']:10}{p['text']}  =  {e}")
print("rupees so far: %.2f" % sum(x["rupees"] for x in json.load(open(COST))))
