import json,os,sys,subprocess,concurrent.futures as cf,glob
KEY=os.environ['SARVAM_API_KEY']; OUT=sys.argv[1]
files=sorted(f for f in glob.glob(OUT+"/wav/*.wav") if not f.endswith(".raw.wav"))
def run(f):
    o=f.replace(".wav",".stt.json")
    if os.path.exists(o) and os.path.getsize(o)>20: return
    r=subprocess.run(["curl","-s","--max-time","60","https://api.sarvam.ai/speech-to-text","-H","api-subscription-key: "+KEY,
      "-F","model=saaras:v4","-F","mode=transcribe","-F","language_code=kn-IN","-F","timestamp_granularity=word","-F",f"file=@{f};type=audio/wav"],capture_output=True)
    open(o,"wb").write(r.stdout)
with cf.ThreadPoolExecutor(5) as ex: list(ex.map(run,files))
st=json.load(open(OUT+"/set.json"))
for s in st:
    print(s["id"],"|",s["note"])
    for tag in ["A_ref","A_ok","A_bad","B_ok","B_bad","C_ok","C_bad"]:
        try: t=json.load(open(f"{OUT}/wav/{s['id']}_{tag}.stt.json")).get("transcript")
        except Exception as e: t="ERR"
        print("   ",tag.ljust(6),t)
