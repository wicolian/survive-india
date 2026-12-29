# Bulbul and prices in digits

Made by `digits.py`. Text to speech: `bulbul:v4-flash`, 16 kHz WAV, pace 1.0, temperature 0.4. Speech to text: `saaras:v4`, mode
`verbatim`. Prices: 50, 80, 100, 120, 150, 180, 200, 220, 250, 300, 350, 500. Two voices for each language.

The same price is also spoken from words, as a control. "Voice at fault" counts the prices where the words came back
right and the digits did not. No native speaker has listened to the clips.

## The fault, ready to send

**Kannada, `bulbul:v4-flash` and `bulbul:v3`: the tens of a price are lost when the text holds digits.**

- Text given: `150 ರೂಪಾಯಿ`, language `kn-IN`. Expected: "ನೂರ ಐವತ್ತು ರೂಪಾಯಿ". Heard: "ನೂರು ರೂಪಾಯಿ", which is 100 rupees.
- It happens for 110, 120, 130, 150, 160, 170, 190, 220, 250 and 350. It does not happen for 125, 140, 180, 1500 and 2500.
- It happens with "₹150" and inside a whole sentence too.
- The same price in words is always right (24 of 24). So the listener is not the cause.
- Hear it: [digits-150-kn.mp3](digits-150-kn.mp3), made on 28 December 2026. First `150 ರೂಪಾಯಿ`, then `ನೂರ ಐವತ್ತು ರೂಪಾಯಿ`.
- The nine other languages said all of their digit prices right (24 of 24 each).
- Sarvam's latest TTS model has the same fault (29 December 2026, the same two voices and 12 prices): 120, 150, 220, 250 and 350 were wrong with both
  voices, 10 of 24. In words 24 of 24 were right. Hear it: [digits-150-kn-latest.mp3](digits-150-kn-latest.mp3), first in digits, then in words.
- Why it matters: a voice agent tells a Kannada customer 100 rupees when the bill is 150.
- What we do until it is fixed: we write every price in words before we send it to the voice.

## All languages

| Language | Digits right | Words right | Voice at fault |
|---|---|---|---|
| Kannada | 14 of 24 | 24 of 24 | 10 |
| Hindi | 24 of 24 | 24 of 24 | 0 |
| Tamil | 24 of 24 | 24 of 24 | 0 |
| Telugu | 24 of 24 | 23 of 24 | 0 |
| Malayalam | 24 of 24 | 24 of 24 | 0 |
| Marathi | 24 of 24 | 24 of 24 | 0 |
| Bengali | 24 of 24 | 24 of 24 | 0 |
| Gujarati | 24 of 24 | 24 of 24 | 0 |
| Punjabi | 24 of 24 | 24 of 24 | 0 |
| Odia | 24 of 24 | 23 of 24 | 0 |

## Each fault

| Language | Voice | Text given | Text heard | Price heard | Same price in words, heard |
|---|---|---|---|---|---|
| kn-IN | `chetan_kn_conversation` | 120 ರೂಪಾಯಿ | ನೂರು ರೂಪಾಯಿ | 100 | ನೂರ ಇಪ್ಪತ್ತು ರೂಪಾಯಿ |
| kn-IN | `chetan_kn_conversation` | 150 ರೂಪಾಯಿ | ನೂರು ರೂಪಾಯಿ | 100 | ನೂರ ಐವತ್ತು ರೂಪಾಯಿ |
| kn-IN | `chetan_kn_conversation` | 220 ರೂಪಾಯಿ | ಇನ್ನೂ ರೂಪಾಯಿ | none | ಇನ್ನೂರ ಇಪ್ಪತ್ತು ರೂಪಾಯಿ |
| kn-IN | `chetan_kn_conversation` | 250 ರೂಪಾಯಿ | ಇನ್ನೂರು ರೂಪಾಯಿ | 200 | ಇನ್ನೂರ ಐವತ್ತು ರೂಪಾಯಿ |
| kn-IN | `chetan_kn_conversation` | 350 ರೂಪಾಯಿ | ಮುನ್ನೂರು ರೂಪಾಯಿ | 300 | ಮುನ್ನೂರ ಐವತ್ತು ರೂಪಾಯಿ |
| kn-IN | `chaitra_kn_conversation` | 120 ರೂಪಾಯಿ | ನೂರು ರೂಪಾಯಿ | 100 | ನೂರ ಇಪ್ಪತ್ತು ರೂಪಾಯಿ |
| kn-IN | `chaitra_kn_conversation` | 150 ರೂಪಾಯಿ | ನೂರು ರೂಪಾಯಿ | 100 | ನೂರ ಐವತ್ತು ರೂಪಾಯಿ |
| kn-IN | `chaitra_kn_conversation` | 220 ರೂಪಾಯಿ | ಇನ್ನೂರು ರೂಪಾಯಿ | 200 | ಇನ್ನೂರ ಇಪ್ಪತ್ತು ರೂಪಾಯಿ |
| kn-IN | `chaitra_kn_conversation` | 250 ರೂಪಾಯಿ | ಇನ್ನೂರು ರೂಪಾಯಿ | 200 | ಇನ್ನೂರ ಐವತ್ತು ರೂಪಾಯಿ |
| kn-IN | `chaitra_kn_conversation` | 350 ರೂಪಾಯಿ | ಮುನ್ನೂರು ರೂಪಾಯಿ | 300 | ಮುನ್ನೂರ ಐವತ್ತು ರೂಪಾಯಿ |

## Prices in words that did not come back

The voice, the listener or our number reader can be at fault here.

| Language | Voice | Text given | Text heard | Price read |
|---|---|---|---|---|
| te-IN | `srinath_te_customer` | వంద రూపాయలు | పందర రూపాయలు | none |
| od-IN | `ashis_or_customer` | ପାଞ୍ଚଶହ ଟଙ୍କା | ପାଞ୍ଚ ଟଙ୍କା | 5 |

## Kannada in detail

"Length" is the time from the first to the last loud sound. It needs no listener. "150 ರೂಪಾಯಿ" in digits is about as long as
"100 ರೂಪಾಯಿ", and shorter than the same price in words. So the tens are not spoken at all.

| Model | Voice | Text given | Text heard | Length |
|---|---|---|---|---|
| `bulbul:v4-flash` | `chetan_kn_conversation` | 100 ರೂಪಾಯಿ | ನೂರು ರೂಪಾಯಿ | 0.74 s |
| `bulbul:v4-flash` | `chetan_kn_conversation` | 120 ರೂಪಾಯಿ | ನೂರು ರೂಪಾಯಿ | 0.84 s |
| `bulbul:v4-flash` | `chetan_kn_conversation` | 150 ರೂಪಾಯಿ | ನೂರು ರೂಪಾಯಿ | 0.92 s |
| `bulbul:v4-flash` | `chetan_kn_conversation` | 200 ರೂಪಾಯಿ | ಇನ್ನೂರು ರೂಪಾಯಿ | 0.97 s |
| `bulbul:v4-flash` | `chetan_kn_conversation` | 250 ರೂಪಾಯಿ | ಇನ್ನೂರು ರೂಪಾಯಿ | 0.83 s |
| `bulbul:v4-flash` | `chaitra_kn_conversation` | 100 ರೂಪಾಯಿ | ನೂರು ರೂಪಾಯಿ | 1.02 s |
| `bulbul:v4-flash` | `chaitra_kn_conversation` | 120 ರೂಪಾಯಿ | ನೂರು ರೂಪಾಯಿ | 0.77 s |
| `bulbul:v4-flash` | `chaitra_kn_conversation` | 150 ರೂಪಾಯಿ | ನೂರು ರೂಪಾಯಿ | 0.90 s |
| `bulbul:v4-flash` | `chaitra_kn_conversation` | 200 ರೂಪಾಯಿ | ಇನ್ನೂರು ರೂಪಾಯಿ | 0.92 s |
| `bulbul:v4-flash` | `chaitra_kn_conversation` | 250 ರೂಪಾಯಿ | ಇನ್ನೂರು ರೂಪಾಯಿ | 0.68 s |
| `bulbul:v4-flash` | `chetan_kn_conversation` | ನೂರ ಇಪ್ಪತ್ತು ರೂಪಾಯಿ | ನೂರ ಇಪ್ಪತ್ತು ರೂಪಾಯಿ | 1.25 s |
| `bulbul:v4-flash` | `chetan_kn_conversation` | ನೂರ ಐವತ್ತು ರೂಪಾಯಿ | ನೂರ ಐವತ್ತು ರೂಪಾಯಿ | 1.23 s |
| `bulbul:v4-flash` | `chetan_kn_conversation` | ಇನ್ನೂರ ಐವತ್ತು ರೂಪಾಯಿ | ಇನ್ನೂರ ಐವತ್ತು ರೂಪಾಯಿ | 1.16 s |
| `bulbul:v4-flash` | `chaitra_kn_conversation` | ನೂರ ಇಪ್ಪತ್ತು ರೂಪಾಯಿ | ನೂರ ಇಪ್ಪತ್ತು ರೂಪಾಯಿ | 1.31 s |
| `bulbul:v4-flash` | `chaitra_kn_conversation` | ನೂರ ಐವತ್ತು ರೂಪಾಯಿ | ನೂರ ಐವತ್ತು ರೂಪಾಯಿ | 1.11 s |
| `bulbul:v4-flash` | `chaitra_kn_conversation` | ಇನ್ನೂರ ಐವತ್ತು ರೂಪಾಯಿ | ಇನ್ನೂರ ಐವತ್ತು ರೂಪಾಯಿ | 1.44 s |
| `bulbul:v4-flash` | `chetan_kn_conversation` | 110 ರೂಪಾಯಿ | ನೂರು ಪೈ | 2.97 s |
| `bulbul:v4-flash` | `chetan_kn_conversation` | 125 ರೂಪಾಯಿ | ನೂರಿಪ್ಪತ್ತೈದು ರೂಪಾಯಿ | 1.23 s |
| `bulbul:v4-flash` | `chetan_kn_conversation` | 130 ರೂಪಾಯಿ | ನೂರು ರೂಪಾಯಿ | 1.02 s |
| `bulbul:v4-flash` | `chetan_kn_conversation` | 140 ರೂಪಾಯಿ | ನೂರ ನಲವತ್ತು ರೂಪಾಯಿ | 1.39 s |
| `bulbul:v4-flash` | `chetan_kn_conversation` | 160 ರೂಪಾಯಿ | ನೂರು ರೂಪಾಯಿ | 0.78 s |
| `bulbul:v4-flash` | `chetan_kn_conversation` | 170 ರೂಪಾಯಿ | ನೂರು ರೂಪಾಯಿ | 0.69 s |
| `bulbul:v4-flash` | `chetan_kn_conversation` | 180 ರೂಪಾಯಿ | ನೂರೆಂಬತ್ತು ರೂಪಾಯಿ | 1.00 s |
| `bulbul:v4-flash` | `chetan_kn_conversation` | 190 ರೂಪಾಯಿ | ನೂರು ರೂಪಾಯಿ | 1.05 s |
| `bulbul:v4-flash` | `chetan_kn_conversation` | 1500 ರೂಪಾಯಿ | ಒಂದು ಸಾವಿರದ ಐನೂರು ರೂಪಾಯಿ | 1.47 s |
| `bulbul:v4-flash` | `chetan_kn_conversation` | 2500 ರೂಪಾಯಿ | ಎರಡು ಸಾವಿರದ ಐನೂರು ರೂಪಾಯಿ | 1.42 s |
| `bulbul:v4-flash` | `chetan_kn_conversation` | ₹150 | ನೂರು ರುಪೀಸ್ | 0.74 s |
| `bulbul:v4-flash` | `chetan_kn_conversation` | ಮೆಜೆಸ್ಟಿಕ್‌ಗೆ 150 ರೂಪಾಯಿ ಆಗುತ್ತೆ | ಮೆಜೆಸ್ಟಿಕ್ಗೆ ನೂರು ರೂಪಾಯಿ ಆಗುತ್ತೆ | 1.76 s |
| `bulbul:v3` | `shubh` | 120 ರೂಪಾಯಿ | ನೋಡಿ ಪೈ | 0.43 s |
| `bulbul:v3` | `shubh` | 150 ರೂಪಾಯಿ | ನು ಪೈ | 0.64 s |
| `bulbul:v3` | `shubh` | 250 ರೂಪಾಯಿ | ಇನ್ನು ರೂಪಾಯಿ | 0.68 s |
| `bulbul:v3` | `priya` | 120 ರೂಪಾಯಿ | ನೂರು ರೂಪಾಯಿ | 0.81 s |
| `bulbul:v3` | `priya` | 150 ರೂಪಾಯಿ | ನೂರು ರೂಪಾಯಿ | 0.88 s |
| `bulbul:v3` | `priya` | 250 ರೂಪಾಯಿ | ಇನ್ನು ರೂಪಾಯಿ | 0.81 s |
