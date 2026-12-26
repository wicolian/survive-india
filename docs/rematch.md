# The rematch

Does a beginner still have a sound the next day, in a sentence that is new to them? A few friends who speak no Kannada find
out. We show the result also if nobody got better.

| Who | Page | Opens with |
|---|---|---|
| A friend | `/rematch/#c=CODE` | the invitation. One code is for up to 12 people. Later: their own private link, `#me=...` |
| A person who speaks Kannada | `/rematch/judge/#k=KEY` | a code for each judge |
| We | `crates/edge/rematch.py result` | a third code |

No page of the site links to them, and search engines are asked to leave them out. A code comes after the `#`, so a browser
does not send it with the address. The page sends it in a header. The database has only the SHA-256 of it.

## The plan

| Part | When | What |
|---|---|---|
| Before | day one | 3 sentences |
| Practice | day one | hear ಹಳ್ಳಿ (haLLi, village) and ಹಲ್ಲಿ (halli, lizard), choose one time which it is, read where the tongue goes, say the word up to 5 times with the ear. They can stop at any time. |
| After | day one | 3 other sentences |
| The next day | from midnight in India, by the clock of the server | 3 sentences that they never saw, and no reminder first |

- **The help is the same in all three rounds.** They see the sentence in English letters and its meaning, hear it one time, and
  record it. If the recorder heard nothing they say it again, and they do not hear it again. They get no answer about how it
  was until the very end.
- **Two of the three sentences have the practised word.** The third has ಮಣೆ (maNe, low stool), with another hard sound that
  nobody practises. If both words get better, it was not the practice.
- **Each person starts with another set of sentences**, so no round has the easy ones for everybody.
- The sentences are in [`content/rematch/lines.json`](../content/rematch/lines.json). No native speaker has checked them.

## The judges

A judge hears every recording one time, in an order of their own. The server sends no person, no day, no score and nothing
about the ear. About one in five comes twice, to see if the judge agrees with themselves. Six lines of a computer voice, with
the right and the wrong word, are mixed in to see if the judge can hear the difference. Where the ear found the word, there is
a button that plays only the word. The two words change places on the screen.

Make the links for the judges after the second day. A judge who starts earlier can guess that a new recording is from day two.

## What the result can say

- It lists everybody: also who stopped, who did not come back, and how many deleted everything.
- It keeps the ear and each judge apart, and people who speak a language with the hard L apart.
- Five people are few. It is a story about five people, and no proof for everybody.
- Before and after are some minutes apart, so a part of the change can come from doing the same thing again. The word that nobody
  practises is there to show that.
- The friends know the person who asks them. A computer voice shows them the sentences, so this is about repeating and reading,
  and not about talking freely.

## Limits and money

12 people for each code, 9 recordings for each person, 8 seconds each, 120 requests a minute for one address and 600 for all.
The ear hears each recording once, after the answer, so a friend never waits for it or sees it fail. When it is away or the
money of the day is used up, the recording waits and is tried again: at the next request, or in the job of 00:10 in India.
The public money pays. A person costs about ₹1.60 by our estimate: 9 recordings of about 4 seconds and 5 tries of the word, at
₹0.49 a minute for each listen. The result adds up what the recordings really cost.

## How to run it

```sh
python3 web/scripts/rematch.py                                                      # the four sounds that are missing
npx wrangler@4.177.0 d1 migrations apply survive-india --remote                     # migrations/0004_rematch.sql
npx wrangler@4.177.0 deploy
crates/edge/rematch.py links friends                                                # prints the link one time
crates/edge/rematch.py links judges                                                 # after the second day
crates/edge/rematch.py links result
REMATCH_RESULT=... crates/edge/rematch.py result
REMATCH_RESULT=... crates/edge/rematch.py publish                                   # then build the site and deploy
```

The result is a file with no recordings in it. Do not put it in the repo before you decided what to show.

## The page of the result

`publish` writes `content/rematch/result.json`: counts, dates, and nothing about a person. The next build then has the page
`/rematch/result/` and one line on the first page. Without the file there is no page and no line. The words of both come from
[`web/src/site/make/result.ts`](../web/src/site/make/result.ts), and they say it when the next day was not better.

- **The first line counts the people who finished the second day and speak no language with the hard L.** The others have
  their own counts further down. With two judges, a recording is right when each judge who heard it heard the word.
- **A recording goes to `web/public/rematch/result/` only with the yes for the public site.** It must belong to the people of the
  first line. All their village recordings of the first round and of the next day go there, also the misses. The file name has a new number.
- **Git ignores that folder.** A friend can take a recording back, and git never forgets. So build and deploy from the checkout where
  `publish` ran. In any other checkout the build warns, and the page says that the recordings are not there.
- **It writes nothing** when no judge answered, when the judges did not hear both days, or when a recording has no yes in the
  database at that moment.
- When a friend deletes their recordings later, run `publish` again, build and deploy.
- After 31 January 2027, delete `web/public/rematch/result/`, build and deploy. The job of 00:10 cannot reach the site.
- Only the live test goes into the repo. From `--next` or `--local` it needs another folder: `publish FOLDER`.

The database deletes everything after 31 January 2027, by the job of 00:10. The rules are in
[`crates/account/src/rematch.rs`](../crates/account/src/rematch.rs), and its tests say what must stay true.
