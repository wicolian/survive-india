# Free speech: which cuts, and which rule?

When the player reads our line, the ear knows the words and listens many times. When they say something of their own, nobody knows
what they meant. So the ride only listens again to a word that has a known near word (village and lizard), and what it finds is a
question: "say it once more". It never blames here.

Measured on 27 Dec 2026 with `free.py` on Saaras v4. The sound and the raw answers are not in git.

## Why a new rule

The old rule heard the word alone, then two cuts more, and **one** cut that wrote the right word was enough to stay silent. In our own
sample ("our lizard is very far") the tight cut writes the village and all five other cuts write the lizard. In the ride it was asked 0 of 3 times.

## The rules, side by side

Questions: clips of real people who said the word right, where fewer is better. Caught: clips with a planted slip.

| Rule | Questions, 79 right clips | Caught, 38 slips | Listens to a right word |
|---|---|---|---|
| Old: alone, then tight and plain, all three agree | 1 | 28 | 1 |
| First alone, then 2 of alone, tight, wide | 1 | 33 | 1 |
| First tight, then 2 of alone, tight, wide | 1 | 34 | 1 |
| **First plain, then 2 of plain, tight, wide (in use)** | **1** | **34** | **1** |
| First plain, then 2 of plain, alone, tight, wide | 1 | 34 | 1 |
| 2 of plain, tight, wide, all at the same time | 1 | 35 | 3 |
| 2 of alone, tight, wide, all at the same time | 1 | 36 | 3 |

- `plain`: 0.06 s more at both ends, mode `transcribe`. `alone`: the same cut in `verbatim`. `wide`: 0.12 s more, `verbatim`.
  `tight`: nothing more, `verbatim`.
- "First tight" misses our own sample, so it is not in use. All cuts at the same time catch 1 or 2 slips more, and each right word then costs
  three listens. A test of the ride holds a right word at one.
- The one question is Bengali: বাসা (home) came back as ভাষা (language) in all four cuts. No rule here can help it, and the old one asked too.

## Where the numbers come from

| Set | Clips | Old | In use |
|---|---|---|---|
| Right, Kannada, the people that the ear is tuned on (OpenSLR 79) | 24 | 0 questions | 0 questions |
| Right, Kannada, other people (OpenSLR 126, FLEURS). Heard only after the choice was down to these rules | 49 | 0 questions | 0 questions |
| Right, Bengali | 6 | 1 question | 1 question |
| Slip, computer voices, Kannada | 18 | 16 | 18 |
| Slip, computer voices, Bengali | 9 | 3 | 5 |
| Slip, our samples of the lizard line, computer voices | 4 | 3 | 4 |
| Slip, spliced into a real voice, Kannada | 1 | 1 | 1 |
| Slip, spliced into a real voice, Bengali | 6 | 5 | 6 |

**As a browser sends it.** Room noise 25 dB below the voice, then Opus at 32 kbit/s and 48 kHz, then back: 22 of the 22 Kannada computer voice
slips are caught, and 0 of 8 right clips get a question (6 real people, 2 computer voices). In 3 of the 22 the tight cut wrote the right word, so the old rule could catch 19 at most.

## Time

A right word costs one listen as before, and a slip has two rounds as before. The real server on our machine, `server-timing` of single turns:

| Clip | Before: turns, `listen`, `near`, `total` | After: turns, `listen`, `near`, `total` | Asked, before and after |
|---|---|---|---|
| `lizard.wav` | 3 turns: 114 to 158, 200 to 274, 363 to 701 ms | 2 turns: 322 and 369, 209 and 485, 1072 and 1852 ms | 0 of 3, 2 of 2 |
| `village.wav` | 3 turns: 123 to 189, 78 to 84, 338 to 427 ms | 2 turns: 270 and 275, 121 and 127, 747 and 1554 ms | 0 of 3, 0 of 2 |

**The two columns cannot be compared as they are.** A build ran on the same machine during the second one, so `listen`, which did not change, took twice as long too.
`near` did not grow more than `listen` did. A clean second measurement is still to do.

## Limits

- 1 question on 79 right clips is 1.3%, but the set is small: the 95% interval goes to 6.9%. For Bengali there are only 6 clips.
- 31 of the 38 slips are computer voices, and the other 7 are splices. None is a learner. The 7 splices are of pairs that are not on our lists, and were heard as if they were.
- The 38 are the slips that at least one cut could hear. 17 more were heard by no cut. In 69 more plain speech-to-text wrote the
  near word itself: without a trap in the scene the driver takes that word as it is.
- The rule was chosen on these same slips, so the number of caught slips is a little too kind.
- The noise and the codec are made by a program. Nobody held a phone.

## Run it again

```
cargo build -p edge --example free_cuts
export SARVAM_API_KEY=... LAB_SOUND=<the checkout that has the caches with the sound>
python3 lab/bench/free.py collect          # what is missing, and its price
python3 lab/bench/free.py collect --yes    # hears it, once
python3 lab/bench/free.py rules            # all rules on the kept answers, free
```
