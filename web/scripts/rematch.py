#!/usr/bin/env python3
"""Makes the four computer voice lines of the rematch that no other part of the site has: web/public/rematch/lines/*.mp3

    SARVAM_API_KEY=... python3 web/scripts/rematch.py

The same voice and model as web/public/listen, and the same kind of file: mono MP3, 24 kHz, 64 kbps. It costs about ₹0.17
for the voice. Then the ear of the live site checks each line, for about ₹0.60 together from the public money. A line where
the ear does not hear every word is not kept: run it again, or change the line in content/rematch/lines.json.
"""
import json, os, pathlib, subprocess, sys, tempfile, urllib.request

REPO = pathlib.Path(__file__).resolve().parents[2]
EAR = "https://survive.kelashik.in/v1/ear"
VOICE, MODEL = "chetan_kn_conversation", "bulbul:v4-flash"


def speak(text):
    ask = urllib.request.Request(
        "https://api.sarvam.ai/text-to-speech/stream", method="POST",
        headers={"api-subscription-key": os.environ["SARVAM_API_KEY"], "content-type": "application/json"},
        data=json.dumps({"text": text, "language_code": "kn-IN", "model": MODEL, "speaker": VOICE, "speech_sample_rate": 24000, "output_audio_codec": "wav"}).encode())
    return urllib.request.urlopen(ask, timeout=60).read()


def convert(wav, out, *how):
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", wav, "-ac", "1", *how, out], check=True)


def main():
    if not os.environ.get("SARVAM_API_KEY"):
        sys.exit("SARVAM_API_KEY is not set")
    bad = 0
    for name, line in json.loads((REPO / "content/rematch/lines.json").read_text())["lines"].items():
        out = REPO / "web/public" / line["audio"].lstrip("/")
        if not line["audio"].startswith("/rematch/") or out.exists():
            continue
        out.parent.mkdir(parents=True, exist_ok=True)
        with tempfile.TemporaryDirectory() as tmp:
            raw, mp3, wav = f"{tmp}/raw.wav", f"{tmp}/line.mp3", f"{tmp}/line.wav"
            pathlib.Path(raw).write_bytes(speak(line["text"]))
            convert(raw, mp3, "-ar", "24000", "-b:a", "64k")
            convert(mp3, wav, "-ar", "16000", "-c:a", "pcm_s16le")
            form = ["-F", f"audio=@{wav};type=audio/wav", "--form-string", f"text={line['text']}", "--form-string", "lang=kn-IN", "--form-string", "ui=en-IN"]
            run = subprocess.run(["curl", "-sS", "-m", "60", *form, EAR], capture_output=True, text=True)
            words = json.loads(run.stdout).get("words", []) if run.stdout.startswith("{") else []
            good = bool(words) and all(w["verdict"] == "ok" for w in words)
            print(f"{'ok ' if good else 'BAD'} {name}: {line['text']}", [(w["meant"], w["heard"], w["verdict"]) for w in words] or (run.stdout + run.stderr)[-300:])
            if good:
                out.write_bytes(pathlib.Path(mp3).read_bytes())
            bad += not good
    sys.exit(f"{bad} lines are missing" if bad else 0)


if __name__ == "__main__":
    main()
