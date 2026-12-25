# Cost and speed

Measured on 25 December 2026 with Saaras v4, on a server in Hyderabad, with the JavaScript package and our own key.

| What is checked | Clip | Speech-to-text calls | Rupees | Time of the check | A plain transcript |
|---|---|---|---|---|---|
| One word | 1.0 s | 2 | 0.033 | 0.26 s (0.19 to 0.40) | 0.14 s |
| A line of 5 words, one of them wrong | 1.9 s | 7 | 0.114 | 0.47 s (0.38 to 0.54) | 0.16 s |
| A passage of 19 words, with 3 mistakes | 10.8 s | 18 | 0.376 | 0.73 s (0.65 to 0.93) | 0.32 s |

The time is the middle one of 6, 10 and 4 runs, with the fastest and the slowest in brackets. The last column is the first listen of the same check: that is what you wait for a transcript alone.

So 1,000 checks of a 5-word line cost about 114 rupees.

The numbers are in [measured.json](measured.json). Make them again with your key, for about 3 rupees:

```bash
cd packages/strict-ear && npm install && cd ../..
SARVAM_API_KEY=your-key node docs/ear/measure.mjs
```

## Why a check takes these calls

One call hears the whole line. Then each pair of neighbours is one call: 4 pairs in a line of 5 words. A word in doubt takes two more. So a line that is said right costs less than a line with a slip. [How it works](how-it-works.md) has the plan.

The calls of one round run at the same time. That is why 18 calls take less than twice the time of 7.

## How the rupees are counted

The price list of Sarvam says 0.49 rupees for one minute of Saaras v4, billed by the second. We round each call up to a full second and add the seconds. It is an estimate: we did not compare it with a bill. `report.usage` gives you the same count for each check: `calls`, `seconds` and `rupees`.

## The rate limit

A new Sarvam account may send 150 speech-to-text calls a minute, for the whole account. That is about 21 checks of a 5-word line, or 8 passages of 19 words.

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

- **A busy account.** Runs in which Sarvam refused a call do not count in the time (2 of the runs of the 5-word line). At the rate limit a check takes seconds, not half a second.
- **Your network.** The server stood close to Sarvam. From a phone, add the time to send the clip.
- **More languages and more voices.** All three clips are Kannada and a computer voice.
