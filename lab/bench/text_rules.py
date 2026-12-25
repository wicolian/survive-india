"""The "one sound" rules of the twelve later languages, tried on TEXT only. No sound, no call, no money.

    EAR_BIN=... python3 text_rules.py path/to/lab/languages/cache/index.json

lab/languages asked Saaras v4 to write clips of real people and kept the text of the clip next to it. Where the two differ in one word,
this asks the ear: one sound (the rule of this language, or a rule that Hindi or Bengali has too), near, or far? It says if the rules know
how Saaras spells. It says nothing about how often the ear blames a right word: only listens to single words can.
"""
import json, os, collections, re, difflib, subprocess, sys
import ear


def ask(q):
    return [json.loads(x) for x in subprocess.run([ear.BIN], input="\n".join(map(json.dumps, q)) + "\n", capture_output=True, text=True, check=True).stdout.splitlines()]


E8='ne kok mai doi brx sa as sd sat mni ur ks'.split()
P=re.compile(r"[।॥.,?!\"“”‘:;()\-\u2013\u2014…᱾᱿꯫۔،؟_]+")
pairs=[]; n=collections.Counter()
for x in json.load(open(sys.argv[1])):
    l=x['lang'].split('-')[0]
    if l not in E8 or x.get('status')!=200: continue
    ref,he=[P.sub(' ',t).split() for t in (x['reference'],x['heard'])]
    if l=='sd' and not re.search('[\u0900-\u097f]',x['reference']): n[l,'skipped']+=1; continue
    n[l,'clips']+=1;n[l,'words']+=len(ref)
    for tag,a,b,c,d in difflib.SequenceMatcher(None,ref,he,autojunk=False).get_opcodes():
        if tag=='equal': n[l,'equal']+=b-a
        elif tag=='replace' and b-a==d-c: pairs+=[(l,p,q) for p,q in zip(ref[a:b],he[c:d])]
own=ask([dict(op='compare',meant=p,heard=q,lang=l+'-IN') for l,p,q in pairs])
asl=ask([dict(op='compare',meant=p,heard=q,lang=('bn' if l=='as' else 'hi')+'-IN') for l,p,q in pairs])
L=collections.defaultdict(lambda:collections.defaultdict(list))
for (l,p,q),o,h in zip(pairs,own,asl):
    k='own rule' if o['same'] and not h['same'] else 'same anyway' if o['same'] else 'near' if o['near'] else 'far'
    L[l][k].append((p,q))
for l in E8:
    print(l,{k[1]:v for k,v in n.items() if k[0]==l},{k:len(v) for k,v in L[l].items()})
    print('   own ',' '.join(f'{a}={b}' for a,b in L[l]['own rule'])); print('   near',' '.join(f'{a}~{b}' for a,b in L[l]['near'][:40]))
