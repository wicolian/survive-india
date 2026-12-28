"""ship.py [SCENE ...]   The chosen cuts of pick.json to web/public/songs: one small mp3 and one json for each scene."""
import json, os, subprocess, sys
from hooks import hooks, ROOT
from own import OWN
TO = f"{ROOT}/web/public/songs"; os.makedirs(TO, exist_ok=True); H = hooks(); PICK = json.load(open("pick.json"))
js = "import{readFileSync}from'node:fs';const w=await import('" + ROOT + "/packages/strict-ear/wasm/ear.js');await w.default({module_or_path:readFileSync('" + ROOT + "/packages/strict-ear/wasm/ear_bg.wasm')});console.log(JSON.stringify(JSON.parse(readFileSync(0,'utf8')).map(([t,l])=>t.split(' ').map(x=>w.roman(x,l)).join(' '))))"
for s in sys.argv[1:] or PICK:
    words = OWN.get(s, H[s]["lines"]); o = json.load(open(f"cut/{PICK[s]}.json"))
    roman = json.loads(subprocess.run(["node", "--input-type=module", "-e", js], input=json.dumps([[l["text"], H[s]["lang"]] for l in words]), capture_output=True, text=True, check=True).stdout)
    lines = [{"text": l["text"], "roman": r, "at": t["words"], "end": t["end"], "meaning": l["meaning"]} for l, r, t in zip(words, roman, o["lines"], strict=True)]
    for l in lines: assert len(l["text"].split()) == len(l["roman"].split()) == len(l["at"]) and len(l["meaning"]) == 11, (s, l)
    json.dump({"long": o["long"], "bpm": o.get("bpm", 125), "first": o.get("first", .96), "hit": o.get("hit", 16), "level": o["level"], "lines": lines}, open(f"{TO}/{s}.json", "w"), ensure_ascii=False, separators=(",", ":"))
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", f"cut/{PICK[s]}.wav", "-map_metadata", "-1", "-c:a", "libmp3lame", "-b:a", "80k", "-joint_stereo", "1", "-ar", "44100", f"{TO}/{s}.mp3"], check=True)
    print(s, os.path.getsize(f"{TO}/{s}.mp3"), os.path.getsize(f"{TO}/{s}.json"), [l["roman"] for l in lines])
