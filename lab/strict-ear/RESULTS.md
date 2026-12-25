# Strict ear, test 1 (25 Dec 2026)

Question: if a learner says a Kannada word wrong, does Sarvam speech-to-text (Saaras v4) show the wrong word, or does it fix it?

## Setup

- 8 short Kannada lines. Each has a second version with one planted slip that an outsider makes
  (for example `ಹಳ್ಳಿ` village to `ಹಲ್ಲಿ` lizard, `ಇಲ್ಲಿ` here to `ಇಲಿ` rat). See `set.json`.
- 3 Bulbul v4 Flash voices spoke each version: 24 clips with a slip, 24 clips without.
- Scripts: `gen.py` (make clips), `stt.py` (whole line), `iso.py` (one word alone), `analyze.py` (sound matching).
- The key is read from the `SARVAM_API_KEY` environment variable.

## Results

| Method | Slips caught (of 24) | Wrong word reported for a correct clip |
|---|---|---|
| Whole line, `mode=transcribe` | 7 | 0 |
| One word alone (cut at Saaras word times, `mode=verbatim`) | 11 exact, 14 with near forms | 0 |
| Sound matching (MFCC + DTW against a reference clip) | 6, same as chance | not usable |

- In a whole line the model wrote the correct word for 17 of 24 slips.
- One word alone: 4 of 24 correct clips came back garbled, because the cut was rough.
- Sound matching failed in this form.

## Limits

- Computer voices, not people. The voice may not always speak the planted slip clearly.
- Small set: 8 lines, one language.
- Two things changed between row 1 and row 2 (the cut and the mode).
