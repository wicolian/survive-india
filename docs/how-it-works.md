# How it works, in full

Back to [Survive India](../README.md). This page holds the long version: how the ear decides, every number, every place to play, and every limit.

## How often it blames you wrongly

It is careful about blame. 126 people read 1,200 Kannada words right ([the test](../lab/human/REPORT.md)). Right words that each way called wrong:

| Way | Right words called wrong |
|---|---|
| Match the plain transcript letter by letter | 173 (14.4%) |
| The same transcript, with our sound rules | 54 (4.5%) |
| The full strict ear | **18** (1.5%) |

The ear also said "not sure" about 68 words, and blames nobody for those. The 18 sit in 17 of 150 lines.

Of 28 slips spliced into real voices it caught 12. Those are all 12 where a sound it judges is wrong. A plain transcript also showed 10 of those 12. In the other 16 only the length of the last vowel differs, and it forgives that by rule, because native speakers vary it too. We have no evidence yet that a beginner keeps the sound the next day.

## Practise the talk you need tomorrow

Tap **[Practise a whole talk](https://survive.kelashik.in/play/#talk)** and say, in a language you know: "ask my landlord to repair the tap". The street plays the landlord. You get three lines to say, it listens to each word, and it answers what you really said. Say a sentence of your own, and it answers that too, while your line waits. The lines come back the next day under **Start**, until you know them. Your lines stay on your phone. It works in the ten languages of the streets, and no mic is needed for [the recorded talk](https://survive.kelashik.in/play/#talk/example).

## Bargain in Kannada

Free for a limited time: we pay Sarvam, about one rupee a ride. Or tap **Use your own Sarvam key** and play with no daily limit. We do not store the key and we do not log it.

You need an auto to Majestic. You mean *haLLi* (village) but it sounds like *halli* (lizard). Manju hears the difference. Try that one word again, then agree on a fare. The receipt compares his first quote with what you paid.

The recording uses saved answers and computer voices. Only **Recheck Before, live** spends live voice budget during Watch. Watching adds no ride to your progress.

On a Kannada receipt with no speaking exercise, tap **Listen to 3 Kannada lines**. Pick village or lizard, or say “Not sure”. Hear both versions after each answer. The next round pairs house and low stool. [The clips](../web/public/listen/README.md) use one computer voice. The score counts correct choices in that round only. It says nothing about your speaking or what you will remember tomorrow. Only the last score and date stay on this device, outside your account.

## A missed word comes back

A ride takes three minutes. A new sound takes days. So a slip is not the end of the lesson:

| When | What happens |
|---|---|
| In the ride | Manju hears *halli*, lizard. You say that one word again until he hears *haLLi*. |
| After the ride | The same word in a sentence that was not in the ride, with a gap where the word goes: you see only its meaning, and one tap shows the word. The same strict ear listens. |
| Tomorrow | If you tried the word again, the first screen asks for it by its meaning ("What was the word for village?"), in another sentence ([see it now](https://survive.kelashik.in/play/?watch=tomorrow), a demo with saved recordings). The game counts the days you said it right. With your yes, you can play the day you missed it next to the day you got it. [Those recordings](../web/src/takes/box.ts) stay in your browser and are never sent. |
| Right three times in a row | It stops coming back. A new slip starts it again. |

Rust picks the word and the day ([`progress.rs`](../crates/account/src/progress.rs)), not a model. "Not sure" blames nobody. All [79 words have three sentences](../content/again), written with a model. No native speaker has checked them. We cannot say yet how long people keep a sound.

## How the proof works

`strict-ear` ([`crates/ear`](../crates/ear), Rust) is the method. Sarvam Saaras is the engine.

1. **Plan.** For the line you were asked to say, plan many narrow listens: each word with a neighbour, so the model has little context to repair with.
2. **Listen.** Run the listens on Saaras, at the same time.
3. **Agree.** A word is a slip only when three listens agree, and only when the change is one a learner makes (a retroflex made flat, a long vowel made short, a lost breath). When the listens are split, the ear says "not sure": the first screen asks for the word again, and a ride marks the word "not sure" or asks. It never blames you on a doubt.
4. **Say the kind of proof.** If the whole line, or a listen that holds a neighbour, also wrote the near word, the slip is said at once. If only the word cut out alone sounded like the near word, the ear says so (`proof: alone`), and the app asks for that one word once more. Nobody is blamed until then: a right word said fast can sound the same.
5. **Show.** For each word you see three things: what you meant, what a normal ear wrote (plain Saaras), and what the street heard.

```text
ok      ನಮ್ಮ (namma)
slip    ಹಳ್ಳಿ (haLLi)  heard ಹಲ್ಲಿ (halli)  retroflex. Curl the tip of your tongue back and touch the roof of your mouth.
ok      ತುಂಬಾ (tumbaa)
ok      ದೂರ (duura)
ok      ಇದೆ (ide)

transcript of the whole line: ನಮ್ಮ ಹಳ್ಳಿ ತುಂಬಾ ದೂರ ಇದೆ.
```

That is real output for a clip in this repo ([`packages/strict-ear`](../packages/strict-ear)). The transcript says "village". The ear says "lizard".

In the game the model writes what the driver says, and labels what you meant: your offer, your intent, your tone. Rust decides the fare, the score and the money limits.

## What we measured

Saaras wrote the intended word for [17 of 24 planted slips](../lab/strict-ear/RESULTS.md) in computer voices. The false alarms on real voices are in the table at the top.

[Full results and limits](results.md) include the language tables, planted slips, false alarms and staging history.

## What we found in the Sarvam products

Things we found while building. They go to Sarvam in the feedback form:

- Bulbul in Kannada drops the tens of a price given in digits ("150 ರೂಪಾಯಿ" is spoken as 100) in 10 of 24 cases, and in 0 of 24 when the price is in words. The other 9 languages were right 24 of 24. ([`lab/bench/DIGITS.md`](../lab/bench/DIGITS.md))
- Saaras writes the likely word for a wrong one in `verbatim` mode too: 6 of 6 clips of our one word pair. ([`lab/human/VERBATIM.md`](../lab/human/VERBATIM.md))
- Saaras refuses a request when a key term is in the list twice.
- Saaras answers in about 0.1 s when our server stands in Mumbai. The slow part was the way there: a voice from Bengaluru went through Los Angeles or Singapore. Now the page picks the shorter way, and the check takes 0.6 s in place of 2.2 (median of 10 and 8 calls). ([table](../crates/edge/README.md))
- Sarvam 105B with an exact `minItems` in the schema writes spaces until the token limit.

## What you can try

| Where | What happens |
|---|---|
| [Play](https://survive.kelashik.in/play/) | 12 scenes in 10 languages. A polite request, a rude word and an apology can change the bargain. Rust decides the fare. [What happens on the street](street.md) |
| [Try the ear](https://survive.kelashik.in/play/#ear) | Say a line, upload a recording, hear a sample or read aloud. |
| [More languages](https://survive.kelashik.in/play/#gentle) | Read a phrase aloud and compare it with the text Saaras heard in 12 more languages. No driver or voice playback. |
| [How do I say this?](https://survive.kelashik.in/play/#say) | Say what you need in your own language. Get a line for the street and practise saying it. |
| [Practise your own talk](https://survive.kelashik.in/play/#talk) | Say which talk is coming, such as asking the landlord to repair the tap. You rehearse three lines with a person who answers out loud. Then the person says one more thing, you only hear it, and you choose what to do. You keep a card with your lines. No mic? [Hear a recorded talk](https://survive.kelashik.in/play/#talk/example), with computer voices. |
| [Read the street](https://survive.kelashik.in/play/#sign) and [landlord call](https://survive.kelashik.in/play/#call) | Read a sign from a photo or negotiate a deposit in the browser. |
| [Manju phones you](https://survive.kelashik.in/play/#manju) | A live call on Sarvam Voice Agents, in Kannada, [Hindi](https://survive.kelashik.in/play/#manju/hi-IN) or [Tamil](https://survive.kelashik.in/play/#manju/ta-IN). He is at the metro and cannot find you. After the call, say your line again and hear it next to the right one. A recorded call is there for each language. |
| [My progress](https://survive.kelashik.in/account/) and [Developers](https://survive.kelashik.in/developers/) | Guest progress, passkey sign-in and developer keys. Passkeys still need a real phone check. |

Kannada and Bengali meet the [strict threshold](../lab/human/languages.json). In the other eight spoken languages, the driver asks again before counting a slip. See [the language results](results.md#languages-what-works-where).

The live service has [daily limits](../wrangler.jsonc). You can still watch the recording when the voice budget runs out. See [privacy](https://survive.kelashik.in/privacy/) before sharing your voice.

## Limits

- No native speaker has checked the lines, the near words or the tips yet. Review sheets are in [`content/review`](../content/review).
- The tests with planted slips use computer voices or spliced clips. We have no recordings of real adult learners yet.
- The ear treats some pairs as one word by rule (for example only the length of the last vowel differs). It cannot catch those: 16 of the 28 Kannada splices.
- The ear still misses many [planted slips](results.md): of 24 in computer voices it caught 10 and asked again for 4. We chose few false alarms first.
- Only Kannada and Bengali pass our [test with real speakers](../lab/proof/README-TABLE.md), and the bar says nothing about missed slips: the ear caught 12 of 28 planted slips in Kannada and 10 of 20 in Bengali. Marathi and Punjabi are the weakest so far (4.5% of right words blamed at once; in Punjabi 11 of 40 right lines got a wrong blame). Seven of the ten tests have under 300 words, so their ranges are wide.
- Outside Kannada the picture of a slip (the lizard on the street) comes up less often: the ear answers "not sure" to many near words there, and then nothing appears. In Gujarati the ear of 25 December caught none of 5 near-word clips; the ear of 26 December catches at least one of them.
- Sarvam allows about 150 listens a minute for one account, so the whole site serves about 30 line checks a minute. When the site is full, or the daily money limit is reached, it says so. It never shows a sample as a real answer.
- The [street](../web/src/street/filmed.ts) is a set of short films of each driver, painted on one canvas. His voice is live, so his lips do not match each word. Until the films are there, his picture stands in their place. The [3D street](../web/src/street/index.ts) that we built first is still there with `?street=3d`. On 26 Dec one player in Chennai did not always see what to do next, and sometimes had to say a line twice. We changed both the same day. On 27 Dec [three friends of the maker played on camera](https://survive.kelashik.in/site/three-friends.mp4), on their own phones and a tablet. More phones and real strangers still need a check.
