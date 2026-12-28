"""Takes the finished films of the drivers into the lessons of Street Stories.

  python3 web/scripts/street-clips.py <folder with one folder for each lesson>

Each folder has the films, two spoken lines for the player and a clips.json with the words of each file. This script stops when a
price or a line of the player is not the one of the lesson, copies the files to web/public/majestic, writes
web/src/majestic/clips.json, and writes the checksums of all media again. It makes no sound and calls nobody.
"""
import hashlib, json, pathlib, shutil, sys

REPO = pathlib.Path(__file__).resolve().parents[2]
MEDIA, LIST = REPO / "web/public/majestic", REPO / "web/src/majestic/clips.json"
SPOKEN, SILENT = ["ask", "less", "deal", "hint"], ["listen", "nod"]
SORRY = REPO / "web/src/majestic/sorry.json"


def sorries():
    """What the player says to an angry driver, and what the driver says while his film is missing. From the lists of the street."""
    named = {lesson["id"]: lesson for name in ("site/literal/lines", "majestic/stalls") for lesson in json.loads((REPO / f"web/src/{name}.json").read_text())}
    out = {}
    for name in json.loads((REPO / "web/src/majestic/bargain.json").read_text()):
        tone = json.loads((REPO / f"content/tone/{named[name]['lang']}.json").read_text())
        kin, sorry = "sister" if named[name]["driver"] == "Savitha" else "brother", tone["sorry"][0]
        you = next(w for w in tone["polite"] if kin in w["en"])
        out[name] = {
            "sorry": {"own": f"{sorry['native']} {you['native']}", "roman": f"{sorry['roman']} {you['roman']}", "en": f"Sorry, {kin}", "number": len(sorry["native"].split())},
            "scold": {"own": tone["scold"][0]["native"], "roman": tone["scold"][0]["roman"], "en": tone["scold"][0]["en"]},
        }
    SORRY.write_text(json.dumps(out, ensure_ascii=False, indent=1) + "\n")


def checksums():
    files = sorted(p for p in MEDIA.rglob("*") if p.is_file())
    lines = [f"{hashlib.sha256(p.read_bytes()).hexdigest()}  ./{p.relative_to(MEDIA)}" for p in files]
    (REPO / "web/majestic/media.sha256").write_text("\n".join(lines) + "\n")
    print(len(lines), "files in media.sha256")


def main():
    lessons = json.loads((REPO / "web/src/majestic/bargain.json").read_text())
    out = json.loads(LIST.read_text())
    for folder in sorted(pathlib.Path(sys.argv[1]).iterdir()) if len(sys.argv) > 1 else []:
        if not (folder / "clips.json").exists() or folder.name not in lessons:
            continue
        made, lesson = json.loads((folder / "clips.json").read_text()), lessons[folder.name]
        want = {"ask": lesson["asked"], "less": lesson["less"], "deal": lesson["deal"], "say1": lesson["low"], "say2": lesson["deal"]}
        wrong = [f"{name}: {made[name]['price']} and not {price}" for name, price in want.items() if name in made and made[name].get("price") != price]
        wrong += [f"{name}: other words" for name, line in zip(("say1", "say2"), lesson["offers"]) if name in made and made[name]["own"] != line["own"]]
        if wrong:
            sys.exit(f"{folder.name}: {'; '.join(wrong)}")
        here = [name for name in SPOKEN + SILENT + ["say1", "say2"] if name in made and (folder / made[name]["file"]).exists()]
        said = lambda line: {key: line[key] for key in ("file", "own", "roman", "en")}
        anger = {}
        if "rage" in made:
            anger["rage"] = {"openings": {key: said(line) for key, line in made["rage"]["openings"].items()}, "ending": said(made["rage"]["ending"])}
        if "calm" in made:
            anger["calm"] = said(made["calm"])
        films = [*anger.get("rage", {}).get("openings", {}).values(), *(line for line in (anger.get("rage", {}).get("ending"), anger.get("calm")) if line)]
        extra = ["sorry.mp3"] if (folder / "sorry.mp3").exists() else []
        for file in [made[name]["file"] for name in here] + [line["file"] for line in films] + extra:
            shutil.copyfile(folder / file, MEDIA / folder.name / file)
        out[folder.name] = {
            "files": [made[name]["file"] for name in here] + extra,
            "says": {name: {key: made[name][key] for key in ("own", "roman", "en")} for name in SPOKEN if name in here},
            **anger,
        }
        print(folder.name, *here)
    LIST.write_text(json.dumps(dict(sorted(out.items())), ensure_ascii=False, indent=1) + "\n")
    sorries()
    checksums()


main()
