# Survive India

Practise a spoken Indian language by bargaining with an auto driver who acts on the word he really heard.

**[Play](https://survive.kelashik.in)**, no sign-up. **[Watch the film](https://survive.kelashik.in/demo/)**, 100 seconds, with captions, or [one live turn](https://survive.kelashik.in/site/live-turn.mp4), 15 seconds, no cuts. **[Let the driver phone you](https://survive.kelashik.in/play/#manju)**, or [watch a recorded call](https://survive.kelashik.in/site/manju-call.mp4), 37 seconds. **[Check the claim yourself](packages/strict-ear/examples/clips/README.md)** with two clips.

**Speech to text forgives you. The street does not.**

<img src="docs/media/lizard.gif" width="300" alt="Someone says: our village is very far away. Speech to text wrote village. The street heard lizard, so a big lizard lands on the auto. The driver says: there is no seat for a lizard in my auto.">

You say *haLLi*, village. With the tongue flat it comes out as *halli*, lizard. Speech to text writes "village" for both, so nobody tells you. This street does.

**[Say it to the street](https://survive.kelashik.in)**, no sign-up. No mic? Tap **Hear it**, then **Hear an example mistake**. Then try [Can you hear the difference?](https://survive.kelashik.in/#fool), [play a whole ride](https://survive.kelashik.in/play/) or [watch a recorded one](https://survive.kelashik.in/play/?watch=1) in 45 seconds. The moving picture above uses a computer voice, and the answers that our ear gave for it.

It is careful about blame. 126 people read 1,200 Kannada words right ([the test](lab/human/REPORT.md)). Right words that each way called wrong:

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

On a Kannada receipt with no speaking exercise, tap **Listen to 3 Kannada lines**. Pick village or lizard, or say “Not sure”. Hear both versions after each answer. The next round pairs house and low stool. [The clips](web/public/listen/README.md) use one computer voice. The score counts correct choices in that round only. It says nothing about your speaking or what you will remember tomorrow. Only the last score and date stay on this device, outside your account.

Built from scratch for the Sarvam Year-End Hackathon, 25 to 29 Dec 2026. Track: Learn a New Skill.

## A missed word comes back

A ride takes three minutes. A new sound takes days. So a slip is not the end of the lesson:

| When | What happens |
|---|---|
| In the ride | Manju hears *halli*, lizard. You say that one word again until he hears *haLLi*. |
| After the ride | The same word in a sentence that was not in the ride, with a gap where the word goes: you see only its meaning, and one tap shows the word. The same strict ear listens. |
| Tomorrow | If you tried the word again, the first screen asks for it by its meaning ("What was the word for village?"), in another sentence ([see it now](https://survive.kelashik.in/play/?watch=tomorrow), a demo with saved recordings). The game counts the days you said it right. With your yes, you can play the day you missed it next to the day you got it. [Those recordings](web/src/takes/box.ts) stay in your browser and are never sent. |
| Right three times in a row | It stops coming back. A new slip starts it again. |

Rust picks the word and the day ([`progress.rs`](crates/account/src/progress.rs)), not a model. "Not sure" blames nobody. All [79 words have three sentences](content/again), written with a model. No native speaker has checked them. We cannot say yet how long people keep a sound.

## How the proof works

`strict-ear` ([`crates/ear`](crates/ear), Rust) is the method. Sarvam Saaras is the engine.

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

That is real output for a clip in this repo ([`packages/strict-ear`](packages/strict-ear)). The transcript says "village". The ear says "lizard".

In the game the model writes what the driver says, and labels what you meant: your offer, your intent, your tone. Rust decides the fare, the score and the money limits.

## What we measured

Saaras wrote the intended word for [17 of 24 planted slips](lab/strict-ear/RESULTS.md) in computer voices. The false alarms on real voices are in the table at the top.

[Full results and limits](docs/results.md) include the language tables, planted slips, false alarms and staging history.

## Sarvam at the heart

The ear cannot exist without Saaras, and the street cannot talk without Bulbul. A product is listed as used only when a real call does a real job. For Cowork the call comes from Cowork to our server. Details, costs and what did not work: [`docs/sarvam-products.md`](docs/sarvam-products.md).

| Sarvam product | Its job here | Why it is needed |
|---|---|---|
| Saaras (speech-to-text) | The ear: many narrow listens for each line. Also: which language did you speak? | The whole method stands on it |
| Bulbul (text-to-speech) | The voice of each character, and of each line you must say | You learn a sound by hearing it |
| Sarvam 105B | What the driver, the seller and the landlord say next. In "Practise your own talk": the person, the goal and the three lines | A talk, not a script. It never sets a fare |
| Token Factory | [Sarvam's model service](https://docs.sarvam.ai/api/token-factory). It serves every one of those chats, on [`/v2/chat/completions`](crates/sarvam/src/client.rs#L15-L16), and every Prism decision, on `/v2/systemone` | The talk, and an answer in a fixed JSON shape when Rust needs one |
| Sarvam Prism | Decisions with no free text: what a photo shows, what a caller wants, how a talk went | A choice with a probability, not a paragraph |
| Voice Agents | "Manju phones you": a live call where he cannot find you and you talk him in | Both can talk at any time, and you can cut in, like on a real phone |
| Document AI | "Read the street": a photo of a sign or a menu becomes lines to say | The street is full of text you cannot read yet |
| Mayura (translate) | The meaning of a sign and of a line | In the player's own language |
| Content Studio (dubbing) | Our [30-second film](https://survive.kelashik.in/demo/?film=hi#film) in Hindi, Bengali, Telugu, Marathi, Tamil and Malayalam | The people who need this do not all read English |
| Dictate | "How do I say this?" | Turns a spoken request into a line you can practise in [the app](web/src/screens/Say.tsx) |
| Cowork | Ask in a chat: "help me tell my landlord to fix the tap". Our [connector](docs/cowork.md) gives three lines and a link that opens the same talk | You plan the talk where you already work, then say it out loud here |

In "Practise your own talk" the model only writes words. [Rust](crates/engine/src/talk.rs) checks the plan, Sarvam Prism drops a line that does not mean what you want to say, and Rust decides each turn and the end. For a doctor, the police or the law it teaches words and gives no advice. No native speaker has checked such a talk.

Not used: live speech-to-text (not built).

Things we found while building. They go to Sarvam in the feedback form:

- Bulbul in Kannada drops the tens of a price given in digits ("150 ರೂಪಾಯಿ" is spoken as 100) in 10 of 24 cases, and in 0 of 24 when the price is in words. The other 9 languages were right 24 of 24. ([`lab/bench/DIGITS.md`](lab/bench/DIGITS.md))
- Saaras writes the likely word for a wrong one in `verbatim` mode too: 6 of 6 clips of our one word pair. ([`lab/human/VERBATIM.md`](lab/human/VERBATIM.md))
- Saaras refuses a request when a key term is in the list twice.
- Saaras answers in about 0.1 s when our server stands in Mumbai. The slow part was the way there: a voice from Bengaluru went through Los Angeles or Singapore. Now the page picks the shorter way, and the check takes 0.6 s in place of 2.2 (median of 10 and 8 calls). ([table](crates/edge/README.md))
- Sarvam 105B with an exact `minItems` in the schema writes spaces until the token limit.

## Run it yourself

**The ear in your own code.** You need a [Sarvam key](https://docs.sarvam.ai).

```bash
export SARVAM_API_KEY=your-key
git clone --depth 1 https://github.com/wicolian/survive-india
cd survive-india/packages/strict-ear && npm install
node bin/strict-ear.js check examples/clips/lizard.wav "ನಮ್ಮ ಹಳ್ಳಿ ತುಂಬಾ ದೂರ ಇದೆ" --lang kn-IN
```

Python and MCP start the same way: [`packages/strict-ear-py`](packages/strict-ear-py), [`packages/strict-ear-mcp`](packages/strict-ear-mcp). The HTTP contract is [`docs/ear/openapi.yaml`](docs/ear/openapi.yaml).

**The whole game on your machine.** Steps, with a mock Sarvam that costs nothing: [`crates/edge/README.md`](crates/edge/README.md).

## What you can try

| Where | What happens |
|---|---|
| [Play](https://survive.kelashik.in/play/) | 12 scenes in 10 languages. A polite request, a rude word and an apology can change the bargain. Rust decides the fare. [What happens on the street](docs/street.md) |
| [Try the ear](https://survive.kelashik.in/play/#ear) | Say a line, upload a recording, hear a sample or read aloud. |
| [More languages](https://survive.kelashik.in/play/#gentle) | Read a phrase aloud and compare it with the text Saaras heard in 12 more languages. No driver or voice playback. |
| [How do I say this?](https://survive.kelashik.in/play/#say) | Say what you need in your own language. Get a line for the street and practise saying it. |
| [Practise your own talk](https://survive.kelashik.in/play/#talk) | Say which talk is coming, such as asking the landlord to repair the tap. You rehearse three lines with a person who answers out loud. Then the person says one more thing, you only hear it, and you choose what to do. You keep a card with your lines. No mic? [Hear a recorded talk](https://survive.kelashik.in/play/#talk/example), with computer voices. |
| [Read the street](https://survive.kelashik.in/play/#sign) and [landlord call](https://survive.kelashik.in/play/#call) | Read a sign from a photo or negotiate a deposit in the browser. |
| [Manju phones you](https://survive.kelashik.in/play/#manju) | A live call on Sarvam Voice Agents, in Kannada, [Hindi](https://survive.kelashik.in/play/#manju/hi-IN) or [Tamil](https://survive.kelashik.in/play/#manju/ta-IN). He is at the metro and cannot find you. After the call, say your line again and hear it next to the right one. A recorded call is there for each language. |
| [My progress](https://survive.kelashik.in/account/) and [Developers](https://survive.kelashik.in/developers/) | Guest progress, passkey sign-in and developer keys. Passkeys still need a real phone check. |

Kannada and Bengali meet the [strict threshold](lab/human/languages.json). In the other eight spoken languages, the driver asks again before counting a slip. See [the language results](docs/results.md#languages-what-works-where).

The live service has [daily limits](wrangler.jsonc). You can still watch the recording when the voice budget runs out. See [privacy](https://survive.kelashik.in/privacy/) before sharing your voice.

## Limits

- No native speaker has checked the lines, the near words or the tips yet. Review sheets are in [`content/review`](content/review).
- The tests with planted slips use computer voices or spliced clips. We have no recordings of real adult learners yet.
- The ear treats some pairs as one word by rule (for example only the length of the last vowel differs). It cannot catch those: 16 of the 28 Kannada splices.
- The ear still misses many [planted slips](docs/results.md): of 24 in computer voices it caught 10 and asked again for 4. We chose few false alarms first.
- Only Kannada and Bengali pass our [test with real speakers](lab/proof/README-TABLE.md), and the bar says nothing about missed slips: the ear caught 12 of 28 planted slips in Kannada and 10 of 20 in Bengali. Marathi and Punjabi are the weakest so far (4.5% of right words blamed at once; in Punjabi 11 of 40 right lines got a wrong blame). Seven of the ten tests have under 300 words, so their ranges are wide.
- Outside Kannada the picture of a slip (the lizard on the street) comes up less often: the ear answers "not sure" to many near words there, and then nothing appears. In Gujarati the ear of 25 December caught none of 5 near-word clips; the ear of 26 December catches at least one of them.
- Sarvam allows about 150 listens a minute for one account, so the whole site serves about 30 line checks a minute. When the site is full, or the daily money limit is reached, it says so. It never shows a sample as a real answer.
- The [3D street](web/src/stage/street.ts) uses WebGL 2. If it cannot run, the [drawn street](web/src/stage/Stage.tsx) stays in place. Few people have played so far. On 26 Dec one player in Chennai did not always see what to do next, and sometimes had to say a line twice. We changed both the same day. On 27 Dec [three friends of the maker played on camera](https://survive.kelashik.in/site/three-friends.mp4), on their own phones and a tablet. More phones and real strangers still need a check.

## How this maps to the judging criteria

| Criterion | Where to look |
|---|---|
| Does it work | Play a ride from the link at the top. On staging at `975d24a`, 53 of 54 [checks](crates/edge/eval/check.py) ran and passed. The daily limit stopped the last one from running. [Results](docs/results.md). [Three friends played it](https://survive.kelashik.in/site/three-friends.mp4) on their own phones and a tablet: a first-time player bargained in Kannada from 220 to 160 rupees with no help |
| Sarvam depth | Saaras listens again to shorter pieces of the same recording, and Rust compares what it heard. All 11 products do a job in [the table above](#sarvam-at-the-heart), with costs and what did not work in [`docs/sarvam-products.md`](docs/sarvam-products.md) |
| Usefulness | [The talk you need tomorrow](#practise-the-talk-you-need-tomorrow): your landlord, your boss, a shop. You say your lines out loud, he answers, and [a missed word comes back](#a-missed-word-comes-back) the next day. Start it from the game or from [a chat in Cowork](docs/cowork.md) |
| Originality | Manju answers the word the ear heard. The learner sees a lizard and can repair the sound on the spot. We measured how often it blames a right word: 18 of 1,200, against 173 for plain letter matching. Other apps can use the ear too: [JavaScript, Python and MCP packages](packages) |
| Polish | [The film](https://survive.kelashik.in/demo/), [a live phone call](https://survive.kelashik.in/play/#manju), a 3D street, 11 app languages, and the limits written down |

## For reviewers

- Start with [`crates/ear/README.md`](crates/ear/README.md) (the method and its slip kinds), then [`crates/edge/README.md`](crates/edge/README.md) (the server), then [`lab/human/REPORT.md`](lab/human/REPORT.md) (the proof on real voices).
- The layout of the repo and who owns which path: [`AGENTS.md`](AGENTS.md).
- Each Rust crate has its own tests: `cargo test -p strict-ear`, `-p engine`, `-p account`, `-p reach`. They run on a mock Sarvam and on kept answers, so no key is needed.
- This repo was built in the open by one person with AI coding agents. The [lab tables](lab/proof/README-TABLE.md) name the version of the ear they measured.

## An honest note

Before the hackathon I built a private practice prototype of a street voice game. The rule here is that projects start from scratch, so nothing from it is in this repo: no code, no content, no assets. This repo started empty on 25 Dec 2026.

MIT licence. Voices, photos, sounds and fonts of other people keep their own: [`CREDITS.md`](CREDITS.md).
