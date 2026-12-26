# Does `mode=verbatim` keep a wrong word? (26 Dec 2026)

Sarvam's docs say `verbatim` gives an "Exact word-for-word transcription without normalization". So a wrong word should stay wrong. On our pair it does not, when Saaras hears the whole line.

The speaker wants ಹಳ್ಳಿ (haLLi, village) and says ಹಲ್ಲಿ (halli, lizard): "our lizard is very far away".

| Whole line, `saaras:v4`, `kn-IN` | Lizard clips written as "village" |
|---|---|
| `mode=transcribe` | 6 of 6 |
| `mode=verbatim` | 6 of 6 |
| Either mode, with `keyterms=["ಹಲ್ಲಿ"]`, on 3 of the clips | 0 of 6 listens |

The clips really say lizard. On the first 3 we cut the word out and sent it alone, and Saaras wrote ಹಲ್ಲಿ.

Try it (about 0.1 rupees):

```python
import base64, os
from sarvamai import SarvamAI
c = SarvamAI(api_subscription_key=os.environ["SARVAM_API_KEY"])
line = "ನಮ್ಮ ಹಲ್ಲಿ ತುಂಬಾ ದೂರ ಇದೆ"  # our LIZARD is very far away
wav = base64.b64decode(c.text_to_speech.convert(text=line, language_code="kn-IN", model="bulbul:v4-flash").audios[0])
for mode in ("transcribe", "verbatim"):
    print(mode, c.speech_to_text.transcribe(file=("line.wav", wav, "audio/wav"), model="saaras:v4", mode=mode, language_code="kn-IN").transcript)
```

**Why it matters.** Making a likely sentence is right for captions. It is wrong for a teacher, a reading test or a consent line: there you need the word that was said, and `verbatim` is the mode that you would pick.

**What we would like.** One line in the docs that says so, or a mode that keeps an unlikely word.

**Limits.** One word pair, one computer voice, 6 clips. Real people are in [HINTS.md](HINTS.md): in 157 lines with one wrong word cut in, plain `transcribe` hid 68. We did not run `verbatim` on those. A hint is no way out there: it wrote a wrong word in 10 of 157 lines that were said right.
