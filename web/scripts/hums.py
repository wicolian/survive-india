"""The short sounds that a driver or a seller makes while the answer is on its way: "hmm", "haa". Made once with Bulbul in the voice of
that person, and served as files. They say nothing about the price, and nothing about how the player spoke.

    SARVAM_API_KEY=... python3 web/scripts/hums.py          # all 36, about 0.1 rupees
    SARVAM_API_KEY=... python3 web/scripts/hums.py kochi-auto

Needs ffmpeg. The silence at both ends is cut off, because the sound has to start at once and must not be long.
No native speaker has checked them.
"""
import concurrent.futures as cf, glob, json, os, subprocess, sys, urllib.request

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..")
SAYS = {
    "kn-IN": ["ಹ್ಮ್...", "ಹಾಂ...", "ಹೂಂ..."], "hi-IN": ["हम्म...", "हाँ...", "हूँ..."], "mr-IN": ["हम्म...", "हां...", "हं..."],
    "ta-IN": ["ம்ம்...", "ஆங்...", "ஹும்..."], "te-IN": ["హ్మ్...", "ఆఁ...", "ఊఁ..."], "ml-IN": ["ഹ്മ്...", "ആ...", "ഉം..."],
    "bn-IN": ["হুম...", "হ্যাঁ...", "হুঁ..."], "gu-IN": ["હમ્મ...", "હાં...", "હં..."], "pa-IN": ["ਹੰਮ...", "ਹਾਂ...", "ਹੂੰ..."],
    "od-IN": ["ହୁମ୍...", "ହଁ...", "ହୁଁ..."],
}
CUT = "silenceremove=start_periods=1:start_threshold=-38dB,areverse,silenceremove=start_periods=1:start_threshold=-38dB,areverse"


def make(scene, n, text):
    voice = scene["npc"]["voice"]
    talk = voice.get("acting", {}).get("talk", {})
    body = {"text": text, "language_code": scene["lang"], "model": voice["model"], "speaker": voice["speaker"], "pace": talk.get("pace", voice["pace"]),
            "output_audio_codec": "wav", **{k: talk[k] for k in ("pitch", "loudness", "temperature") if k in talk}}
    ask = urllib.request.Request("https://api.sarvam.ai/text-to-speech/stream", json.dumps(body).encode(),
                                 {"api-subscription-key": os.environ["SARVAM_API_KEY"], "content-type": "application/json"})
    sound = urllib.request.urlopen(ask, timeout=60).read()
    out = os.path.join(ROOT, "web/public/hums", scene["id"], f"{n}.mp3")
    os.makedirs(os.path.dirname(out), exist_ok=True)
    fade = "afade=t=in:d=0.01,areverse,afade=t=in:d=0.1,areverse,loudnorm=I=-19:TP=-2"
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", "-", "-af", f"{CUT},atrim=end=0.6,{fade}", "-ar", "24000", "-ac", "1", "-b:a", "48k", out], input=sound, check=True)
    long = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", out], capture_output=True, text=True).stdout.strip()
    return f"{scene['id']}/{n} {text} {float(long):.2f} s"


scenes = [json.load(open(f)) for f in sorted(glob.glob(os.path.join(ROOT, "content/scenes/*.json")))]
jobs = [(s, n, t) for s in scenes if len(sys.argv) < 2 or s["id"] in sys.argv[1:] for n, t in enumerate(SAYS[s["lang"]])]
with cf.ThreadPoolExecutor(4) as pool:
    for line in pool.map(lambda j: make(*j), jobs):
        print(line)
