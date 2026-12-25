"""The outside judge: an open phone recogniser that has nothing to do with Sarvam.

    ~/.cache/survive-india/phones/venv/bin/python judge.py kn-IN

Model: facebook/wav2vec2-lv-60-espeak-cv-ft (run on this machine). For each clip it scores two
sound sequences for the whole line, one with the meant word and one with the planted word, and keeps
the difference (above 0: the planted word fits better). Bulbul often says a planted slip as the
correct word; a slip counts as really spoken when its clip leans more to the planted word than the
clean clip of the same voice does. Answers go to cache/judge-<lang>.json.
"""
import json, os, re, sys, time
import torch
import ear, sarvam

HOME = os.path.expanduser("~/.cache/survive-india/phones/espeak")
IPA = {"aa": "aː", "ii": "iː", "uu": "uː", "ee": "eː", "oo": "oː", "ai": "aɪ", "au": "aʊ", "a": "a", "i": "i", "u": "u", "e": "eː", "o": "oː",
       "Th": "ʈʰ", "Dh": "ɖʰ", "T": "ʈ", "D": "ɖ", "N": "ɳ", "L": "ɭ", "R": "ɽ", "Sh": "ʂ", "zh": "ɻ", "sh": "ʃ", "chh": "tʃʰ", "ch": "tʃ",
       "jh": "dʒ", "j": "dʒ", "kh": "kʰ", "gh": "ɡʰ", "th": "tʰ", "dh": "dʰ", "ph": "pʰ", "bh": "bʰ", "ng": "ŋ", "ny": "ɲ", "k": "k", "g": "ɡ",
       "t": "t̪", "d": "d̪", "n": "n", "p": "p", "b": "b", "m": "m", "y": "j", "r": "ɾ", "l": "l", "v": "ʋ", "s": "s", "h": "h", "f": "f"}
KEYS = sorted(IPA, key=len, reverse=True)
SOUTH = ("kn-IN", "ta-IN", "te-IN", "ml-IN")


def ipa(word, lang, vocab):
    r = ear.ask(op="roman", meant=word, lang=lang)
    # Doubled signs of a held puff ("ddh", "cch") read as the consonant and its puffed form.
    out = []
    while r:
        k = next((k for k in KEYS if r.startswith(k)), None)
        if k is None:
            r = r[1:]
            continue
        sign = IPA[k]
        if k in ("e", "o") and lang in SOUTH:
            sign = k
        out.append(vocab[sign] if sign in vocab else vocab[sign.replace("ʰ", "").replace("̪", "")])
        r = r[len(k):]
    return out


def main(lang):
    torch.set_num_threads(3)
    from transformers import Wav2Vec2ForCTC
    vocab = json.load(open(os.path.join(HOME, "vocab.json")))
    model = Wav2Vec2ForCTC.from_pretrained(HOME).eval()
    path = os.path.join(sarvam.HERE, "cache", f"judge-{lang}.json")
    known = json.load(open(path)) if os.path.exists(path) else {}
    rows = json.load(open(os.path.join(sarvam.HERE, "cache", f"explore-{lang}.json")))
    stop = time.time() + float(os.environ.get("JUDGE_SECONDS", "50"))
    for r in rows:
        key = "|".join([r["text"], r["voice"], r["meant"], r["said"]])
        if key in known or time.time() > stop:
            continue
        x = torch.tensor(sarvam.speak(r["text"], lang, r["voice"]).copy())
        x = (x - x.mean()) / (x.std() + 1e-5)
        with torch.no_grad():
            logp = torch.log_softmax(model(x[None]).logits[0], -1)
        score = []
        for word in (r["meant"], r["said"]):
            toks = r["line"].split()
            toks[r["word"]] = word
            seq = torch.tensor([i for t in toks for i in ipa(t, lang, vocab)])
            score.append(-float(torch.nn.functional.ctc_loss(logp[:, None], seq[None], torch.tensor([len(logp)]), torch.tensor([len(seq)]),
                                                             blank=model.config.pad_token_id, reduction="sum")))
        known[key] = round(score[1] - score[0], 3)
    with open(path, "w") as f:
        json.dump(known, f, ensure_ascii=False, indent=0)
    print(lang, len(known), "of", len(rows), "clips judged")
    pairs = {}
    for r in rows:
        key = "|".join([r["text"], r["voice"], r["meant"], r["said"]])
        if key in known:
            pairs.setdefault((r["meant"], r["said"], r["voice"]), {})[r["truth"]] = known[key]
    for k, v in pairs.items():
        print(*k, v)


if __name__ == "__main__":
    main(sys.argv[1])
