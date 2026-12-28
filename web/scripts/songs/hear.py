"""hear.py CUT ...   What an independent transcriber writes for the whole song, for example: hear.py delhi-auto~4a"""
import concurrent.futures as cf, json, os, re, subprocess, sys, unicodedata
from hooks import hooks
KEY = os.environ["ELEVENLABS_API_KEY"]
L3={"kn-IN":"kan","ta-IN":"tam","te-IN":"tel","hi-IN":"hin","bn-IN":"ben","mr-IN":"mar","ml-IN":"mal","gu-IN":"guj","pa-IN":"pan","od-IN":"ori"}
DIR="cut"; KINDS=("",); H=hooks(); clean=lambda t:"".join(c for c in t if c.isalnum() or unicodedata.category(c) in("Mn","Mc") or c==" ").split()
def dist(a,b):
    d=list(range(len(b)+1))
    for i,x in enumerate(a,1):
        p,d[0]=d[0],i
        for j,y in enumerate(b,1): p,d[j]=d[j],min(d[j]+1,d[j-1]+1,p+(x!=y))
    return d[-1]
def go(j):
    a,kind=j; s=a.split("~")[0]; f=f"{DIR}/{a}{kind}.wav"; m=f"/tmp/ws-{a}{kind}.mp3"
    subprocess.run(["ffmpeg","-y","-v","error","-i",f,"-ac","1","-b:a","128k",m],check=True)
    r=subprocess.run(["curl","-s","-m","90","-K","-","https://api.elevenlabs.io/v1/speech-to-text","-F","model_id=scribe_v1","-F",f"language_code={L3[H[s]['lang']]}","-F","tag_audio_events=false","-F",f"file=@{m}"],input=f'header = "xi-api-key: {KEY}"\n',capture_output=True,text=True).stdout
    try: t=json.loads(r)["text"]
    except Exception: t="ERR "+r[:200]
    return a,s,kind or " mix",t
with cf.ThreadPoolExecutor(3) as p: got=list(p.map(go,[(s,k) for s in(sys.argv[1:]) for k in KINDS]))
# Both sides in Roman letters, without the length of a vowel, so another script is no mistake
SCRIPT=[(0x900,"hi-IN"),(0x980,"bn-IN"),(0xA00,"pa-IN"),(0xA80,"gu-IN"),(0xB00,"od-IN"),(0xB80,"ta-IN"),(0xC00,"te-IN"),(0xC80,"kn-IN"),(0xD00,"ml-IN")]
def lang(t,d): 
    c=[l for x in t for a,l in SCRIPT if a<=ord(x)<a+128]; return max(set(c),key=c.count) if c else d
SELL=("bengaluru-fruit","bengaluru-flowers")
ask=[[" ".join(clean(" ".join([l["text"] for l in H[s]["lines"]]+([H[s]["lines"][0 if s in SELL else 1]["text"]])))),H[s]["lang"]] for a,s,k,t in got]+[[" ".join(clean(t)),lang(t,H[s]["lang"])] for a,s,k,t in got]
from hooks import ROOT as R
js="import{readFileSync}from'node:fs';const w=await import('"+R+"/packages/strict-ear/wasm/ear.js');await w.default({module_or_path:readFileSync('"+R+"/packages/strict-ear/wasm/ear_bg.wasm')});console.log(JSON.stringify(JSON.parse(readFileSync(0,'utf8')).map(([t,l])=>w.roman(t,l))))"
ro=json.loads(subprocess.run(["node","--input-type=module","-e",js],input=json.dumps(ask),capture_output=True,text=True,check=True).stdout)
flat=lambda t:re.sub(r"(.)\1+",r"\1",re.sub(r"[^a-z]","",t.lower())).replace("ch","c").replace("sh","s").replace("w","v")
for (a,s,k,t),x,y in zip(got,ro,ro[len(got):]): x,y=flat(x),flat(y); print(f"{a:22} {k:6} {max(0,100*(1-dist(x,y)/len(x))):3.0f}%  {t}")
