# Cost and speed

Measured on 25 December 2026 with Saaras v4, on a server in Hyderabad, with the JavaScript package and our own key. The clips are Kannada, in a computer voice. The last column names the commit of the ear.

| What is checked | Clip | Speech-to-text calls | Rupees | Time of the check | A plain transcript | Ear |
|---|---|---|---|---|---|---|
| One word | 1.0 s | 2 | 0.033 | 0.25 s (0.22 to 0.50) | 0.13 s | `34b6deb` |
| A line of 5 words, one of them wrong | 1.9 s | 7 | 0.106 | 0.47 s (0.37 to 0.90) | 0.15 s | `84f7cf2` |
| A passage of 19 words, with 3 mistakes | 10.8 s | 11 | 0.253 | 0.60 s (0.55 to 0.73) | 0.34 s | `34b6deb` |
| A passage of 30 words, all right | 11.8 s | 16 | 0.343 | not measured | not measured | `34b6deb` |

The time is the middle one of 6, 10 and 4 runs, with the fastest and the slowest in brackets. "A plain transcript" is the first listen of the same check: that is what you wait for a transcript alone. Since `84f7cf2` each word with a known near word one small change away costs one call more in the first round, so the `34b6deb` rows can be a little too low.

So 1,000 checks of a 5-word line with a slip cost about 106 rupees.

A clean computer voice is the easy case. Real people leave more words in doubt, and each word in doubt costs two more calls. On 150 lines read by real Kannada speakers ([OpenSLR 79](../../lab/human), the lines that we tune on), a 5-word line needs 4.9 calls on average. From that rate we expect about 23 calls and 0.47 rupees for a passage of 30 words. That is an estimate.

The first three rows are in [measured.json](measured.json). The 30-word row is one run of the lab tool. Set `SARVAM_API_KEY` to your Sarvam key. Run from the repository root to repeat the first three for about 3 rupees.

```bash sarvam
cd packages/strict-ear && npm install && cd ../..
node docs/ear/measure.mjs
```

## Why a check takes these calls

One call hears the whole line. Then every two words are one call: words 1 and 2, words 3 and 4, and so on. A line of 5 words needs 3 of those. A word with a known near word that is one small change away, such as ಹಳ್ಳಿ (village) and ಹಲ್ಲಿ (lizard), is also heard alone at once: one call more. A known near word that is further away, such as పల్లె (village) and పల్లి (lizard), costs no call of its own. A word in doubt takes two more.

| A line of 5 words | Said right | With one slip |
|---|---|---|
| No word has a known near word that is one small change away | 4 | 6 |
| One word has such a near word, and the slip is there | 5 | 7 |
| The auto ride in the game, which is full of such words (average, 4 computer voices) | 6.2 | 8.5 |

The first two rows are the plan when no other word is in doubt. The third is measured at `84f7cf2`. [How it works](how-it-works.md) has the plan.

The calls of one round run at the same time, and there are at most three rounds. That is why 11 calls do not take twice the time of 7.

## How the rupees are counted

The price list of Sarvam says 0.49 rupees for one minute of Saaras v4, billed by the second. We round each call up to a full second and add the seconds. It is an estimate: we did not compare it with a bill. `report.usage` gives you the same count for each check: `calls`, `seconds` and `rupees`.

## The rate limit

A new Sarvam account may send 150 speech-to-text calls a minute, for the whole account. That is about 25 to 30 checks of a 5-word line, or 6 passages of 30 words, when real people speak. This is an estimate.

What the packages do when Sarvam says 429:

1. They wait, a little longer each time, and try again: up to 9 tries, for 12 seconds at most (20 seconds for the first listen).
2. If a listen of a word still gets no answer, the check goes on without it, and `usage.lost` counts it. A word with no close listen left is `unsure`, never wrong.
3. If the first listen gets no answer, you get an `EarError` with the code `busy`: "this Sarvam key is over its rate limit (150 requests a minute on a new account). Wait a few seconds, then try again".

What you can do:

- Look at `usage.lost`. More than 0 means that you are over the limit.
- Check long passages one after the other.
- Set `parallel` to a smaller number (it is 16) when many people use one key at the same time.
- Ask Sarvam for a higher limit.

## What was not measured

- **A busy account.** Runs in which Sarvam refused a call do not count in the time. At the rate limit a check takes seconds, not half a second.
- **Your network.** The server stood close to Sarvam. From a phone, add the time to send the clip.
- **More languages and more voices.** All clips are Kannada and a computer voice.
