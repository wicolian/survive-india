import json,os,sys,subprocess,concurrent.futures as cf,re
KEY=os.environ['SARVAM_API_KEY']; OUT=sys.argv[1]
st=json.load(open(OUT+"/set.json")); jobs=[]
def strip(t): return re.sub(r"[.,?!\s]","",t or "")
for s in st:
    okw=s["ok"].split()[s["word"]]; badw=s["bad"].split()[s["word"]]
    for v in "ABC":
        for kind in ("ok","bad"):
            name=f"{s['id']}_{v}_{kind}"; words=json.load(open(f"{OUT}/wav/{name}.stt.json")).get("words") or []
            n=len(s["ok"].split())
            if len(words)!=n:   # merged words: fall back to share of time
                dur=float(subprocess.run(["soxi","-D",f"{OUT}/wav/{name}.wav"],capture_output=True,text=True).stdout)
                a=dur*s["word"]/n; b=dur*(s["word"]+1)/n
            else:
                a=words[s["word"]]["start"]; b=words[s["word"]]["end"]
            a=max(a-0.06,0); b=b+0.06; cutp=f"{OUT}/cut/{name}.wav"
            subprocess.run(["sox",f"{OUT}/wav/{name}.wav",cutp,"trim",f"{a:.3f}",f"={b:.3f}","pad","0.25","0.25"],check=False)
            jobs.append((name,cutp,okw,badw,kind,v))
def run(j):
    name,p,okw,badw,kind,v=j
    r=subprocess.run(["curl","-s","--max-time","60","https://api.sarvam.ai/speech-to-text","-H","api-subscription-key: "+KEY,
      "-F","model=saaras:v4","-F","mode=verbatim","-F","language_code=kn-IN","-F",f"file=@{p};type=audio/wav"],capture_output=True)
    try: t=json.loads(r.stdout).get("transcript","")
    except Exception: t="ERR "+r.stdout[:80].decode("utf8","ignore")
    return j,t
with cf.ThreadPoolExecutor(5) as ex: res=list(ex.map(run,jobs))
tab={}
for (name,p,okw,badw,kind,v),t in res:
    h=strip(t); lab="OKWORD" if h==strip(okw) else ("BADWORD" if h==strip(badw) else "other")
    tab.setdefault(kind,[]).append(lab); print(name.ljust(10),kind.ljust(4),"want",okw,"| planted",badw,"| heard:",t,"->",lab)
import collections
for k in tab: print(k,collections.Counter(tab[k]))
