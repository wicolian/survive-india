"""Puts the real speakers of lab/proof/real-clips.json on the ear page: web/public/samples/people/

  python3 web/scripts/people.py http://127.0.0.1:8832 <folder with the wav files>

Each clip goes to the ear once. Its answer is kept as the saved answer, for a day when the ear is out of reach.
"""
import json, os, subprocess, sys, time
import requests

REPO = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "../.."))
OUT = os.path.join(REPO, "web/public/samples/people")
base, folder = sys.argv[1:3]
os.makedirs(OUT, exist_ok=True)
people, rows, rupees = {}, [], 0.0
for c in json.load(open(os.path.join(REPO, "lab/proof/real-clips.json")))["clips"]:
    wav = os.path.join(folder, c["file"])
    mp3 = c["file"].replace(".wav", ".mp3")
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", wav, "-ac", "1", "-b:a", "64k", os.path.join(OUT, mp3)], check=True)
    for _ in range(4):
        with open(wav, "rb") as f:
            r = requests.post(base + "/v1/ear", data={"lang": c["lang"], "text": c["text"], "ui": "en-IN"}, files={"audio": f}, timeout=60)
        if r.status_code != 503:
            break
        time.sleep(r.json().get("retryAfter", 5))
    r.raise_for_status()
    rupees += float(r.headers.get("x-sarvam-rupees", 0))
    report = r.json()
    print(c["file"], [w["verdict"] for w in report["words"]])
    people.setdefault(c["lang"], []).append({
        "text": c["text"], "said": c["text"], "audio": f"people/{mp3}", "report": report,
        "credit": {"text": c["credit"].replace("Changed to 16 kHz.", "Changed to 16 kHz and MP3."), "url": c["link"]},
    })
    rows.append(f"- `{mp3}`: {c['source']}, {c['link']}, recording {c['clip']}")
json.dump(people, open(os.path.join(OUT, "people.json"), "w"), ensure_ascii=False, indent=1)
with open(os.path.join(OUT, "LICENCE.md"), "w") as f:
    f.write("# Licence of the recordings in this folder\n\nThe recordings are from the crowdsourced speech sets of Google. Their licence is Creative Commons\n"
            "Attribution-ShareAlike 4.0 (CC BY-SA 4.0): https://creativecommons.org/licenses/by-sa/4.0/\n\n"
            "Changed: 16 kHz, one channel, MP3. The words are as they were said. The same licence holds for these files.\n\n" + "\n".join(rows) + "\n")
print("rupees", round(rupees, 2))
