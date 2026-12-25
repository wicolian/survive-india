## Run it again

The tables, from the stored answers. No key and no money:

```
lab/human/build_ear.sh $(cat lab/human/EAR_VERSION) && python3 lab/compare/report.py
```

From the sound. It needs `SARVAM_API_KEY` and `ELEVENLABS_API_KEY`, and the clips of `../human`:

```
cd lab/compare
./run.sh learners.py            # makes the ElevenLabs clips
./run.sh listen.py right
./run.sh listen.py splices
./run.sh listen.py learners
./run.sh listen.py day1         # the clips come from ../strict-ear/gen.py: put them in cache/day1
```

## How the listeners were called

- **Saaras:** `mode=transcribe`, the language given, word times on. It is the first listen of the ear.
- **Scribe:** `scribe_v3`, the language given, word times on, audio events off, temperature 0, no key terms. The docs list all ten languages.
- **Strict ear:** the loop of the product: the whole line, each word with a neighbour, then the words in doubt alone. It costs about 10 listens for a line, the others cost 1.

## Not checked

- Learners. Every slip here is spliced or comes from a computer voice.
- The strict ear on top of Scribe. The ear was tuned on Saaras, so this table says nothing about which company has the better speech-to-text in general.
- Scribe with `no_verbatim`, Scribe v3 Live, and key terms on the real recordings.
- Common Voice, FLEURS and OpenSLR sentences may be in the training data of either company.
