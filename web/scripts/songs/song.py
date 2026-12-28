"""song.py SCENE[:FIRST-LAST] ...   The hook, really sung: ElevenLabs Music with the lines of the scene as lyrics. Keeps sung/<scene>-<n>.mp3 and .json (the words and their times)."""
import concurrent.futures as cf, email, email.policy, json, os, re, sys, urllib.request, urllib.error
from hooks import hooks
KEY = os.environ["ELEVENLABS_API_KEY"]
BAND = {
 "bengaluru": "Karnataka street celebration, tamate frame drums and a punchy modern kick, a cheeky nadaswaram riff on two notes",
 "chennai": "Chennai street kuthu, parai and thavil drums, urumi, a bold brass stab, a cheeky nadaswaram riff",
 "hyderabad": "Hyderabad teenmaar street band, dappu drums, snare rolls, a cheeky clarinet riff",
 "delhi": "Delhi wedding brass band, dhol, bright trumpets playing a cheeky short riff, tambourine",
 "kolkata": "Kolkata festival, dhak drums with a kansar bell, harmonium and dotara playing a cheeky short riff",
 "mumbai": "Mumbai street procession, dholki and tasha drums, lezim shakers, a cheeky banjo riff in Koli style",
 "kochi": "Kerala festival, chenda drums and elathalam cymbals with a modern kick, a cheeky kombu horn riff",
 "ahmedabad": "Gujarati garba, dhol and dandiya stick clicks, a cheeky shehnai riff, hand claps",
 "amritsar": "Punjabi bhangra, big dhol, tumbi playing a cheeky short riff, hand claps, sub bass",
 "bhubaneswar": "Odisha Sambalpuri folk dance, dhol, nisan and tasa drums, a cheeky mahuri riff, hand cymbals",
}
SPEAKS = {"kn-IN": "Kannada", "ta-IN": "Tamil", "te-IN": "Telugu", "hi-IN": "Hindi", "bn-IN": "Bengali", "mr-IN": "Marathi", "ml-IN": "Malayalam", "gu-IN": "Gujarati", "pa-IN": "Punjabi", "od-IN": "Odia"}
WHO = {"kolkata-taxi": "male lead singer about sixty years old, warm grainy voice", "bengaluru-fruit": "female lead singer about forty, bright strong folk voice", "bengaluru-flowers": "young male lead singer, bright cheeky voice", "amritsar-auto": "male lead singer, big open Punjabi folk voice"}
BPM = 125; BEAT = 60000 / BPM; H = hooks()
def plan(scene):
    h = H[scene]; L = SPEAKS[h["lang"]]; city = scene.split("-")[0]
    words = "\n".join(l["text"].rstrip("!") for l in h["lines"])
    style = [f"{L} film folk dance song", f"catchy {L} pallavi that everybody sings along to", WHO.get(scene, "male lead singer about forty, warm playful chest voice"), "real melodic singing with small ornaments, long open vowels, big smile in the voice",
             BAND[city], "exactly 125 BPM, straight 4/4", "D major", "one short line in each bar, sung on the beat", "very danceable, funny, joyful", "voice loud and clear in front of the drums"]
    no = ["spoken word", "talking", "rap", "chanting on one note", "robotic", "vocoder", "autotune", "extra words", "ad libs", "English", "long intro", "slow", "sad"]
    c = lambda t, beats, more=(): {"text": t, "duration_ms": round(beats * BEAT), "positive_styles": [*style, *more], "negative_styles": no}
    return {"chunks": [c("[Intro]\n{drum fill and the riff, no voice}", 8, ["instrumental"]), c("[Chorus]\n" + words, 16), c("[Chorus]\n" + words, 16, ["bigger, a small group sings with the lead"]), c("[Outro]\n{one last hit of the whole band, then silence}", 8, ["instrumental"])]}
def make(scene, n):
    out = f"sung/{scene}-{n}"
    if os.path.exists(out + ".mp3"): return out, "kept"
    body = {"composition_plan": plan(scene), "model_id": "music_v2_5", "seed": 1000 + n * 77, "with_timestamps": True}
    ask = urllib.request.Request("https://api.elevenlabs.io/v1/music/detailed?output_format=mp3_48000_192", json.dumps(body).encode(), {"xi-api-key": KEY, "content-type": "application/json"})
    for again in range(7):
        try:
            with urllib.request.urlopen(ask, timeout=240) as r: raw, kind = r.read(), r.headers["content-type"]
            break
        except urllib.error.HTTPError as e:
            why = (out, e.code, e.read()[:300].decode())
            if e.code < 500 and e.code != 429: return why
            import time; time.sleep(9 + 6 * again)
    else: return why
    m = email.message_from_bytes(b"content-type: " + kind.encode() + b"\r\n\r\n" + raw, policy=email.policy.HTTP); meta = sound = None
    for p in m.iter_parts():
        if "json" in p.get_content_type(): meta = json.loads(p.get_payload(decode=True))
        else: sound = p.get_payload(decode=True)
    json.dump(meta, open(out + ".json", "w"), ensure_ascii=False); open(out + ".mp3", "wb").write(sound)
    return out, "made", len(sound)
if __name__ == "__main__":
    os.makedirs("sung", exist_ok=True); jobs = []
    for a in sys.argv[1:]:
        s, _, r = a.partition(":"); lo, hi = map(int, (r or "0-2").split("-")); jobs += [(s, n) for n in range(lo, hi + 1)]
    with cf.ThreadPoolExecutor(2) as p:
        for r in p.map(lambda j: make(*j), jobs): print(*r, flush=True)
