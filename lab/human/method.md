## Method

1. **Recordings.** Open sets that need no login: OpenSLR 79, 65, 66, 63, 64, 78 and 37, Common Voice, FLEURS. `ATTRIBUTION.md` has each licence and citation.
   No recording is in this repository.
2. **Choice of clips.** `sample.py` chooses by rule before any listen: 3 to 7 words (Kannada 3 to 12), 1.5 to 6.5 seconds, speakers and sexes take turns,
   lines with a word of a near-word pair first. The ids are in `clips/`.
3. **The ear.** The same loop as the product, through the `ear_jsonl` example of `crates/ear`: the whole line once with word times, then each word with its
   neighbour, then the words in doubt alone. Each cut gets 0.25 seconds of silence at both ends, as in the server.
4. **False alarm.** The text of the set is taken as the truth. Every word that the ear calls a slip is a false alarm.
5. **Planted slips.** `plan_splices.py` finds two lines of one speaker that hold the two words of a near pair (`content/pairs` or `mined-pairs/`).
   `splice.py` cuts at the word times, moves each cut to the quietest 10 ms close by and to a zero crossing, and joins with an 8 ms crossfade.
   Pairs that are two spellings of one word are left out (`variants.json`, chosen by a model before the results).
6. **Baseline.** The plain transcript of the whole line. It forgives a slip when it writes the word that should be there.

## Limits

- These people read aloud in quiet places, and most are native speakers. Players are learners on a phone in a street. We have no number for them.
- The text of a set can be wrong, and a reader can slip. We did not check by hand, so the false alarm rate can be a little too high.
- Many false alarms are two spellings of one word, or the more common form that speech-to-text likes. `FINDINGS.md` lists each one.
- A splice has the wrong word in a real voice, but the melody of the sentence does not fit, and the seams can help or hurt the ear.
- Common Voice sentences and voices may be in the training data of a speech-to-text model. We cannot check that.
- Punjabi and Odia come mostly from Common Voice with few women, and from FLEURS with no speaker names. OpenSLR 64 (Marathi) has women only, so the
  Marathi men come from Common Voice.

## Run it again

The tables, from the stored answers. No key, no money, about a minute:

```
lab/human/build_ear.sh $(cat lab/human/EAR_VERSION) && python3 lab/human/report.py
```

From the sound. It downloads about 1 GB and needs a Sarvam key:

```
cd lab/human && SARVAM_API_KEY=... ./run_all.sh
```

Your own voice: read the lines of `record.md`, then `./run.sh score_recordings.py path/to/folder`.
