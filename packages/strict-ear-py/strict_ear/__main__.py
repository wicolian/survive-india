"""python -m strict_ear check clip.wav "the line" --lang kn-IN"""
import argparse
import dataclasses
import json
import os
import re
import shlex
import sys

from . import EarError, check, rivals, roman

COLORS = {"ok": 32, "slip": 31, "unsure": 33, "missing": 31}


def main():
    parser = argparse.ArgumentParser(prog="strict_ear", description="What was really said, word by word.")
    commands = parser.add_subparsers(dest="command", required=True)
    c = commands.add_parser("check", help="listen to a WAV file", description="Set SARVAM_API_KEY to your Sarvam key, or EAR_ENDPOINT to the URL of an ear.")
    c.add_argument("audio", help="a WAV file")
    c.add_argument("meant", help="the line that the speaker wanted to say")
    c.add_argument("--endpoint", help="the URL of an ear endpoint")
    r = commands.add_parser("rivals", help="the near words that a learner may say")
    r.add_argument("word")
    for p in (c, r):
        p.add_argument("--lang", "-l", required=True, help="for example kn-IN")
        p.add_argument("--json", action="store_true", help="print the answer as JSON")
    a = parser.parse_args()
    try:
        if a.command == "rivals":
            found = rivals(a.word, a.lang)
            print(json.dumps(found, ensure_ascii=False, indent=2) if a.json else "\n".join(f"{f['kind']:11} {f['text']} ({roman(f['text'], a.lang)})" for f in found))
            return 0
        report = check(a.audio, a.meant, a.lang, endpoint=a.endpoint)
    except (EarError, OSError) as e:
        if isinstance(e, FileNotFoundError):
            why = f"there is no file at {e.filename}"
        else:
            # The command to convert the clip, ready to paste.
            why = re.sub(r"-i in\.\w+", lambda _: "-i " + shlex.quote(a.audio), str(e))
        print(f"strict_ear: {why}" + (f" ({e.code})" if isinstance(e, EarError) else ""), file=sys.stderr)
        return 1
    if a.json:
        print(json.dumps(dataclasses.asdict(report), ensure_ascii=False, indent=2))
        return 0
    paint = sys.stdout.isatty() and "NO_COLOR" not in os.environ
    for w in report.words:
        verdict = f"\x1b[{COLORS[w.verdict]}m{w.verdict:7}\x1b[0m" if paint else f"{w.verdict:7}"
        heard = f"  heard {w.heard} ({w.heard_roman})" if w.verdict in ("slip", "unsure") else ""
        print(f"{verdict} {w.meant} ({w.meant_roman}){heard}" + (f"  {w.slip.kind}. {w.slip.tip}" if w.slip else ""))
        if w.proof == "alone":
            print("        only the word alone sounded like this. Say it once more, alone, to be sure.")
    print(f"\ntranscript of the whole line: {report.heard}")
    u = report.usage
    print(f"score {report.score} of 100   {report.ms / 1000:.1f} s" + (f", {u.calls} listens, about {u.rupees:.2f} rupees" if u else ""))
    return 0


if __name__ == "__main__":
    sys.exit(main())
