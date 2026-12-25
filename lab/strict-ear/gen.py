import json,os,sys,urllib.request,concurrent.futures as cf,subprocess
KEY=os.environ['SARVAM_API_KEY']; OUT=sys.argv[1]
S=[("s1","ಇಲ್ಲಿ ನಿಲ್ಲಿಸಿ ಅಣ್ಣ","ಇಲಿ ನಿಲ್ಲಿಸಿ ಅಣ್ಣ",0,"illi (here) -> ili (rat)"),
   ("s2","ನನಗೆ ಒಂದು ಲೋಟ ಹಾಲು ಬೇಕು","ನನಗೆ ಒಂದು ಲೋಟ ಹಲ್ಲು ಬೇಕು",3,"haalu (milk) -> hallu (tooth)"),
   ("s3","ನಮ್ಮ ಹಳ್ಳಿ ತುಂಬಾ ದೂರ ಇದೆ","ನಮ್ಮ ಹಲ್ಲಿ ತುಂಬಾ ದೂರ ಇದೆ",1,"haLLi (village) -> halli (lizard)"),
   ("s4","ಎರಡು ಬಾಳೆ ಹಣ್ಣು ಕೊಡಿ","ಎರಡು ಬಾಲೆ ಹಣ್ಣು ಕೊಡಿ",1,"baaLe (banana) -> baale (girl)"),
   ("s5","ಮೆಜೆಸ್ಟಿಕ್ ಗೆ ಎಷ್ಟು ಆಗುತ್ತೆ","ಮೆಜೆಸ್ಟಿಕ್ ಗೆ ಎಸ್ಟು ಆಗುತ್ತೆ",2,"eSHTu -> esTu"),
   ("s6","ಮನೆ ಹತ್ತಿರ ಬಿಡಿ ಸರ್","ಮಣೆ ಹತ್ತಿರ ಬಿಡಿ ಸರ್",0,"mane (house) -> maNe (stool)"),
   ("s7","ನನಗೆ ಕನ್ನಡ ಸ್ವಲ್ಪ ಬರುತ್ತೆ","ನನಗೆ ಕನಡ ಸ್ವಲ್ಪ ಬರುತ್ತೆ",1,"kannada -> kanada"),
   ("s8","ಮೀಟರ್ ಹಾಕಿ ಸರ್","ಮೀಟರ್ ಹಕಿ ಸರ್",1,"haaki -> haki")]
V={"A":"chetan_kn_conversation","B":"darshan_kn_customer","C":"chaitra_kn_conversation"}
json.dump([dict(id=a,ok=b,bad=c,word=d,note=e) for a,b,c,d,e in S],open(OUT+"/set.json","w"),ensure_ascii=False,indent=1)
jobs=[]
for sid,ok,bad,_,_ in S:
    jobs.append((f"{sid}_A_ref",ok,"A",1.0)); jobs.append((f"{sid}_A_ok",ok,"A",0.85)); jobs.append((f"{sid}_A_bad",bad,"A",0.85))
    for v in "BC":
        jobs.append((f"{sid}_{v}_ok",ok,v,1.0)); jobs.append((f"{sid}_{v}_bad",bad,v,1.0))
def run(j):
    name,text,v,pace=j; p=f"{OUT}/wav/{name}.raw.wav"; q=f"{OUT}/wav/{name}.wav"
    if os.path.exists(q): return name,"cached"
    body=json.dumps({"text":text,"language_code":"kn-IN","model":"bulbul:v4-flash","speaker":V[v],"pace":pace,"output_audio_codec":"wav"}).encode()
    r=urllib.request.Request("https://api.sarvam.ai/text-to-speech/stream",data=body,headers={"api-subscription-key":KEY,"content-type":"application/json"})
    try:
        d=urllib.request.urlopen(r,timeout=60).read()
    except Exception as e:
        return name,"ERR "+str(e)[:120]
    open(p,"wb").write(d)
    subprocess.run(["ffmpeg","-v","error","-y","-i",p,"-ac","1","-ar","16000","-sample_fmt","s16",q],check=False)
    return name,len(d)
with cf.ThreadPoolExecutor(5) as ex:
    res=list(ex.map(run,jobs))
bad=[r for r in res if isinstance(r[1],str) and r[1].startswith("ERR")]
print(len(res),"clips; errors:",bad[:5]); print(sum(len(j[1]) for j in jobs),"chars")
