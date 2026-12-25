import json,sys,wave,numpy as np
OUT=sys.argv[1]
def load(p):
    w=wave.open(p); x=np.frombuffer(w.readframes(w.getnframes()),dtype=np.int16).astype(np.float32)/32768; return x
def melfb(nfft=512,sr=16000,n=40):
    def m(f): return 2595*np.log10(1+f/700)
    def im(m_): return 700*(10**(m_/2595)-1)
    pts=im(np.linspace(m(60),m(7600),n+2)); b=np.floor((nfft+1)*pts/sr).astype(int); fb=np.zeros((n,nfft//2+1))
    for i in range(n):
        a,c,d=b[i],b[i+1],b[i+2]
        fb[i,a:c]=(np.arange(a,c)-a)/max(c-a,1); fb[i,c:d]=(d-np.arange(c,d))/max(d-c,1)
    return fb
FB=melfb()
DCT=np.cos(np.pi/40*(np.arange(40)+0.5)[None,:]*np.arange(13)[:,None])
def feats(x):
    x=np.append(x[0],x[1:]-0.97*x[:-1]); hop,win=160,400
    n=1+(len(x)-win)//hop; idx=np.arange(win)[None,:]+hop*np.arange(n)[:,None]
    fr=x[idx]*np.hamming(win); P=np.abs(np.fft.rfft(fr,512))**2
    lm=np.log(P@FB.T+1e-8); e=lm.mean(1)
    c=(lm@DCT.T)[:,1:]                      # 12 cepstra, no energy
    d=np.zeros_like(c); d[1:-1]=(c[2:]-c[:-2])/2
    f=np.hstack([c,d]); f=(f-f.mean(0))/(f.std(0)+1e-6)
    return f,e
def trim(f,e):
    th=e.max()-np.log(10)*3.0; on=np.where(e>th)[0]; return f[on[0]:on[-1]+1],on[0]
def dtw(a,b):
    D=np.sqrt(((a[:,None,:]-b[None,:,:])**2).sum(-1)); n,m=D.shape
    C=np.full((n+1,m+1),np.inf); C[0,0]=0
    for i in range(1,n+1):
        for j in range(1,m+1):
            C[i,j]=D[i-1,j-1]+min(C[i-1,j-1],C[i-1,j],C[i,j-1])
    i,j=n,m; path=[]
    while i>0 and j>0:
        path.append((i-1,j-1)); k=np.argmin([C[i-1,j-1],C[i-1,j],C[i,j-1]])
        if k==0: i,j=i-1,j-1
        elif k==1: i-=1
        else: j-=1
    return D,path[::-1]
def score(ref,att,words):
    fr,er=feats(load(ref)); fa,ea=feats(load(att)); fr,o=trim(fr,er); fa,_=trim(fa,ea)
    D,path=dtw(fr,fa); n=len(fr)
    loc=np.zeros(n); cnt=np.zeros(n)
    for i,j in path: loc[i]+=D[i,j]; cnt[i]+=1
    loc=loc/np.maximum(cnt,1); med=np.median(loc)
    ratio=len(fa)/len(fr); out=[]
    for w in words:
        a=max(int(w["start"]*100)-o,0); b=min(int(w["end"]*100)-o,n)
        if b-a<3: out.append(0.0); continue
        spec=loc[a:b].mean()/med-1
        js=[j for i,j in path if a<=i<b]; dur=(max(js)-min(js)+1)/((b-a)*ratio)
        out.append(float(max(spec,0)+abs(np.log(dur))))
    return out,loc,o
st=json.load(open(OUT+"/set.json")); res={}
tot={v:dict(loc=0,det=0,n=0,okmax=[],badmax=[]) for v in "ABC"}
for s in st:
    words=json.load(open(f"{OUT}/wav/{s['id']}_A_ref.stt.json"))["words"]
    k=s["word"]
    if len(words)!=len(s["ok"].split()):   # STT merged words: map by time share
        print(s["id"],"word count differs:",[w["text"] for w in words]); 
    res[s["id"]]={}
    for v in "ABC":
        ok,_,_=score(f"{OUT}/wav/{s['id']}_A_ref.wav",f"{OUT}/wav/{s['id']}_{v}_ok.wav",words)
        bad,loc,o=score(f"{OUT}/wav/{s['id']}_A_ref.wav",f"{OUT}/wav/{s['id']}_{v}_bad.wav",words)
        kk=min(k,len(words)-1)
        hit=int(np.argmax(bad)==kk); det=int(max(bad)>max(ok))
        t=tot[v]; t["loc"]+=hit; t["det"]+=det; t["n"]+=1; t["okmax"].append(max(ok)); t["badmax"].append(max(bad))
        res[s["id"]][v]=dict(ok=ok,bad=bad,hit=hit,det=det)
        print(s["id"],v,"ok",np.round(ok,2),"bad",np.round(bad,2),"target",kk,"hit" if hit else "MISS","det" if det else "nodet")
print()
for v,name in zip("ABC",["same voice (pace changed)","other male voice","female voice"]):
    t=tot[v]; ok=np.array(t["okmax"]); bad=np.array(t["badmax"])
    auc=np.mean([(b>o)+0.5*(b==o) for b in bad for o in ok])
    print(f"{name:28s} right word flagged {t['loc']}/{t['n']}  bad>own-ok {t['det']}/{t['n']}  AUC(all pairs) {auc:.2f}  ok max mean {ok.mean():.2f} bad max mean {bad.mean():.2f}")
json.dump(res,open(OUT+"/res.json","w"))
