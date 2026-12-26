#!/usr/bin/env python3
"""Dub a film or its narrator into Indian languages with Sarvam Content Studio.

    python3 agents/dub.py clip.mp4 hi-IN,ta-IN,te-IN,mr-IN,bn-IN          shows the price, sends nothing
    python3 agents/dub.py clip.mp4 hi-IN,ta-IN,te-IN,mr-IN,bn-IN --yes    makes and pays the job

One narrator in English is expected. A preset voice speaks, so no person's voice is copied. The files go next to the clip.
If it stops, run `--job ID` with the same clip and languages: it goes on with the paid job and pays nothing again.
"""

import argparse
import json
import math
import mimetypes
import os
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

BASE = os.environ.get("SARVAM_DUBBING", "https://api.sarvam.ai/dubbing")
RUPEES_A_MINUTE = 40
# A sound clip gives the new voice alone, so the film can mix it with its own street.
FILM, SOUND = ["video", "srt"], ["audio_vocals", "srt"]
KINDS = {"video": "mp4", "audio_vocals": "wav"}
OVER = {"completed", "partial_failure", "failed", "deleted"}


def call(method, path, body=None):
    headers = {"api-subscription-key": os.environ["SARVAM_API_KEY"], "Content-Type": "application/json"}
    data = None if body is None else json.dumps(body).encode()
    with urllib.request.urlopen(urllib.request.Request(BASE + path, data, headers, method=method), timeout=60) as answer:
        return json.load(answer)["data"]


def wait(ask, done, pause):
    end = time.monotonic() + 3600
    while time.monotonic() < end:
        value = ask()
        if done(value):
            return value
        time.sleep(pause)
    sys.exit("Not ready after an hour. Run it again with --job.")


def main():
    args = argparse.ArgumentParser()
    args.add_argument("clip", type=Path)
    args.add_argument("languages", type=lambda s: s.split(","))
    args.add_argument("--voice", default="ishita", help="a preset voice")
    args.add_argument("--source", default="en-IN")
    args.add_argument("--job", help="go on with a job that was paid before")
    args.add_argument("--yes", action="store_true", help="pay for it")
    args.add_argument("--pause", type=float, default=15)
    args.add_argument("--register", default="common-indic", help="how the translation sounds")
    a = args.parse_args()
    formats = SOUND if a.clip.suffix in (".wav", ".mp3", ".m4a") else FILM

    probe = ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(a.clip)]
    seconds = math.ceil(float(subprocess.check_output(probe)))
    price = seconds / 60 * RUPEES_A_MINUTE * len(a.languages)
    print(f"{seconds} s in {len(a.languages)} languages: {price:.2f} rupees")
    job = a.job
    if not job:
        if not a.yes:
            return print("Nothing was sent. Add --yes to pay for it.")
        made = call("POST", "/jobs", {
            "src_lang": a.source, "target_langs": a.languages, "export_options": formats, "num_speakers": 1,
            "voice_cloning": False, "voice_id": a.voice, "register": a.register, "model_tier": "plus", "disable_watermark": True, "job_name": a.clip.stem})
        job = made["job_id"]
        print("job", job, flush=True)
        # The signed address takes no key.
        kind = mimetypes.guess_type(a.clip.name)[0] or "video/mp4"
        put = urllib.request.Request(made["upload_url"], a.clip.read_bytes(), {"Content-Type": kind, "x-ms-blob-type": "BlockBlob"}, method="PUT")
        urllib.request.urlopen(put, timeout=600).close()
        call("POST", f"/jobs/{job}/start", {})

    end = wait(lambda: call("GET", f"/jobs/{job}/live-status"), lambda s: s["status"] in OVER, a.pause)
    if end["status"] in ("failed", "deleted"):
        sys.exit(f"{end['status']}: {end.get('error_message')}")
    # In a partial failure some languages never get a file, so there we take what is ready after a while.
    wanted = len(a.languages) * len(formats)
    tries = iter(range(10**6 if end["status"] == "completed" else 8))
    settled = lambda files: sum(f["status"] in ("completed", "failed") for f in files) >= wanted or next(tries, None) is None
    files = wait(lambda: call("GET", f"/jobs/{job}/export-status?limit=100").get("exports") or [], settled, a.pause)
    ready = [f for f in files if f["status"] == "completed"]
    for f in ready:
        to = a.clip.with_name(f"{a.clip.stem}.{f['target_language']}.{KINDS.get(f['export_type'], f['export_type'])}")
        urllib.request.urlretrieve(f["download_url"], to)
        print(to)
    if len(ready) < wanted:
        sys.exit(f"Only {len(ready)} of {wanted} files are ready.")


main()
