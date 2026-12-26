# Kannada listening rounds

Made 26 December 2026 with Sarvam Bulbul `bulbul:v4-flash`, one computer voice
(`chetan_kn_conversation`) for all 12 clips. No native speaker has listened to
them or reviewed the sentences or translations. Each pair changes just one word.

Each file is mono MP3, 24 kHz, 64 kbps. For each check we decoded that MP3
to mono 16 kHz PCM WAV and ran `packages/strict-ear/bin/strict-ear.js check`
with the exact text below and `--lang kn-IN --json` (Saaras v4). The last
column is the target word in the ear's word report. All 12 were `ok` and
each whole line scored 100. This is a model check, not human confirmation.

| File | Text sent | Meaning | Ear heard |
|---|---|---|---|
| look-village.mp3 | ಆ ಹಳ್ಳಿ ನೋಡಿ | Look at that village. | ಹಳ್ಳಿ |
| look-lizard.mp3 | ಆ ಹಲ್ಲಿ ನೋಡಿ | Look at that lizard. | ಹಲ್ಲಿ |
| photo-village.mp3 | ಈ ಫೋಟೋದಲ್ಲಿ ಹಳ್ಳಿ ಇದೆ | There's a village in this photo. | ಹಳ್ಳಿ |
| photo-lizard.mp3 | ಈ ಫೋಟೋದಲ್ಲಿ ಹಲ್ಲಿ ಇದೆ | There's a lizard in this photo. | ಹಲ್ಲಿ |
| like-village.mp3 | ನನಗೆ ಈ ಹಳ್ಳಿ ಇಷ್ಟ | I like this village. | ಹಳ್ಳಿ |
| like-lizard.mp3 | ನನಗೆ ಈ ಹಲ್ಲಿ ಇಷ್ಟ | I like this lizard. | ಹಲ್ಲಿ |
| whose-house.mp3 | ಈ ಮನೆ ಯಾರದು | Whose house is this? | ಮನೆ |
| whose-stool.mp3 | ಈ ಮಣೆ ಯಾರದು | Whose low stool is this? | ಮಣೆ |
| new-house.mp3 | ಹೊಸ ಮನೆ ಹೇಗಿದೆ | How's the new house? | ಮನೆ |
| new-stool.mp3 | ಹೊಸ ಮಣೆ ಹೇಗಿದೆ | How's the new low stool? | ಮಣೆ |
| old-house.mp3 | ಇದು ಹಳೆಯ ಮನೆ | This is an old house. | ಮನೆ |
| old-stool.mp3 | ಇದು ಹಳೆಯ ಮಣೆ | This is an old low stool. | ಮಣೆ |

We discarded three more pairs. For ಅಲ್ಲಿ ಹಲ್ಲಿ ಕಾಣುತ್ತಾ, ಎಷ್ಟು ದೊಡ್ಡ ಹಲ್ಲಿ
and ಇಲ್ಲಿ ಒಂದು ಹಲ್ಲಿ ಇದೆ the whole transcript said ಹಲ್ಲಿ, but the ear heard ಹಳ್ಳಿ.

Cost estimate including discarded clips, at [Sarvam's rates](https://docs.sarvam.ai/api/getting-started/pricing):
172 characters in the first batch and 116 in replacements, ₹0.576 at ₹2 per
1,000 characters. The ear reported 84 listens, 158 billed seconds at ₹0.49
per minute, about ₹1.29. Total about ₹1.87. Replays use these files for free.
