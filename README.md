# Survive India

**Say it wrong and a lizard lands on the auto. Practise a spoken Indian language with an auto driver who acts on the word he really heard.**

### [Play it now](https://survive.kelashik.in), no sign-up &nbsp; | &nbsp; [Watch the film](https://survive.kelashik.in/demo/), 2 minutes &nbsp; | &nbsp; [See three friends try it](https://survive.kelashik.in/site/three-friends.mp4)

<img src="docs/media/lizard.gif" width="600" alt="The player means village and says it with a flat tongue. Manju hears lizard, and a lizard with sunglasses sits in his auto. The player says the same line again with the tongue curled, and the card turns green: Yes, haLLi.">

You want to say *haLLi*, village. With the tongue flat it comes out as *halli*, lizard. Speech to text writes "village" for both, so nobody tells you. This driver does: "There is no seat for a lizard in my auto."

**Speech to text forgives you. The street does not.**

Built from scratch for the Sarvam Year-End Hackathon, 25 to 29 Dec 2026. Track: Learn a New Skill.

## Try it in one minute

1. Open [Street Stories](https://survive.kelashik.in/majestic/) on a phone or a laptop and pick Bengaluru.
2. Tap once and allow the microphone. After that you only talk.
3. Say the line on the card, then offer the price on the card. Say it wrong and a lizard sits in the auto. Win, and Manju sings.
4. Then ride for real: [the full ride](https://survive.kelashik.in/play/?ride&story=bengaluru-auto), where you can say anything.

Cannot talk now? Tap **I can't talk now** in the street, or [watch a ride](https://survive.kelashik.in/play/?watch=1) in about a minute. The player in the moving picture above is a computer voice. The answers are the ones that the live site gave.

## Street Stories

[Street Stories](https://survive.kelashik.in/majestic/) is the first lesson before a ride. One tap opens the microphone. After that you only talk, for about a minute, and the page moves on by itself.

| He asks, you offer | He heard the other word | The bill at the end |
|---|---|---|
| ![Selvam in Chennai listens. The card shows the offer of 90 rupees in Tamil](docs/media/streets-offer.webp) | ![Manju in Bengaluru heard halli, lizard, and a lizard sits in his auto](docs/media/streets-heard.webp) | ![The bill at the end: paid 100, asked 200, and three lines that were said](docs/media/streets-bill.webp) |

Each of the 12 streets has one word that is easy to say wrong, and one bargain. You hear both words, say the line, offer a low price, offer again with less help, and say the word from memory. The last street you finish leads to the next one.

- The page says "Yes" only when the ear heard the word. In Kannada and Bengali it can also say which other word it heard. In the other languages it only asks again.
- Cannot talk now, or no microphone? The same five steps work by tapping, and the stamp says so.
- Insult the driver and he snaps back, and the ride costs 10 rupees more until you say sorry in his language. A second insult, and he sends you away.
- Then "Level 2: the full ride" opens a longer talk with the same person, where you can say anything.

How it is made: [web/majestic/README.md](web/majestic/README.md).

## One ride

| He asks too much | You say a word wrong | You say it right and settle |
|---|---|---|
| ![An auto driver at Majestic in the evening. His meter shows 300 rupees](web/public/site/ride-ask.webp) | ![A low red stool stands next to the auto, because the word for house was said like the word for low stool](web/public/site/ride-stool.webp) | ![The driver smiles. His meter shows 170 rupees](web/public/site/ride-fair.webp) |
| You bargain out loud, in Kannada | *mane* is a house, *maNe* is a low stool. The wrong one appears on the street, and you say that one word again. The card shows what you need and what he heard, sound under sound, and marks the one sound to fix | The receipt compares his first price with what you paid |

He answers about 2 to 3 seconds after you stop talking: on the live site half of 25 turns came back within 2.0 seconds, and his voice starts about half a second later ([how we measured](docs/results.md)). Bargain in English and he says "Ask me in Kannada and it costs less!" Be rude and he gets angry. Say sorry and he calms down.

**Ride again and it is another day.** It rains, or India won the match, or there is a long petrol queue. His mood and his first price change with it, and the word you missed is now a gap in a line that you need. Say it from memory, or tap **Show me**. It comes back the next day too, until you get it right three times in a row.

![The same auto on five days: rain, sunrise with the first customer, cricket flags after India won, a petrol queue, and late at night on the way home](docs/media/days.webp)

There are 12 scenes in 10 languages: Kannada, Hindi, Tamil, Telugu, Malayalam, Marathi, Bengali, Gujarati, Punjabi and Odia.

## Who it is for

You moved to a new city in India. You can read a phrase list, but the auto driver, the shop and the landlord do not talk like a list, and nobody corrects you.

- **[Practise the talk you need tomorrow](https://survive.kelashik.in/play/#talk).** Say, in a language you know: "ask my landlord to repair the tap". You get three lines, and a landlord who answers what you really said. No mic? [Hear a recorded talk](https://survive.kelashik.in/play/#talk/example).
- **[Let the driver phone you](https://survive.kelashik.in/play/#manju).** Manju is at the metro and cannot find you. Talk him in, live, in Kannada, Hindi or Tamil. Or [watch a recorded call](https://survive.kelashik.in/site/manju-call.mp4), 37 seconds.
- **[Ask "How do I say this?"](https://survive.kelashik.in/play/#say)** or [read a sign from a photo](https://survive.kelashik.in/play/#sign).

**Real people played it.** [Three friends of the maker](https://survive.kelashik.in/site/three-friends.mp4) played on camera, on their own phones and a tablet. A first-time player bargained in Kannada from 220 to 160 rupees, alone, on a first try. The line to say stood on the screen, as it does for everybody.

What they ran into, and what we changed the same day:

| What happened | What it does now |
|---|---|
| "Too many words." One player stopped halfway | The ride shows one thing to read at a time |
| Two Tamil speakers landed in a Kannada street | The first visit asks what you speak and which city you are in |
| One said hello five times before the mic heard it | The mic adjusts to how quiet the room is |
| The driver heard "rice" for "brother", and part of that was our mistake: the word ran into the next one | A word that runs into the next one is no longer blamed |

## Why you can trust the ear

A teacher who blames you for a right word is worse than no teacher. So we tested it on 1,200 Kannada words that 126 real people said right:

| Way to check | Right words called wrong |
|---|---|
| Compare the transcript letter by letter | 173 (14.4%) |
| **Our strict ear** | **18 (1.5%)** |

It works like this. Sarvam Saaras listens again to many shorter pieces of the same recording, where it has less context to repair your mistake with. Rust compares the answers. A word is a slip only when three listens agree. If they do not agree, the ear says "not sure" and blames nobody.

What it catches. In 24 recordings with one planted slip, in computer voices, plain speech to text wrote the right word for 17, so the learner would never know. The ear named 10 at once and asked for the word again on 4. We knew these 24 while we built it.

The price of being careful: it lets some slips pass. We also put 28 slips into real voices. It caught all 12 with a wrong sound, and a plain transcript also showed 10 of those 12. It caught none of the 16 where only the length of the last vowel is wrong: it forgives those by rule. And of 150 whole lines that people said right, 17 (11.3%) got at least one wrong blame. No native speaker has checked our lines yet. [All numbers, the method and the limits](docs/how-it-works.md) | [Check the claim yourself](packages/strict-ear/examples/clips/README.md) with two clips

## Sarvam at the heart

The ear cannot exist without Saaras, and the street cannot talk without Bulbul. The model writes what people say. Rust decides the fare, the score and the money limits.

| Sarvam product | Its job here | Why it is needed |
|---|---|---|
| Saaras (speech-to-text) | The ear: many narrow listens for each line. Also: which language did you speak? | The whole method stands on it |
| Bulbul (text-to-speech) | The voice of each character, and of each line you must say. Seven of the 12 characters speak with Sarvam's latest TTS model on the live site ([who](docs/sarvam-products.md#bulbul-text-to-speech)). If it is late, Bulbul v4 flash says the line | You learn a sound by hearing it |
| Sarvam 105B | What the driver, the seller and the landlord say next. In "Practise your own talk": the person, the goal and the three lines | A talk, not a script. It never sets a fare |
| Token Factory | [Sarvam's model service](https://docs.sarvam.ai/api/token-factory). It serves every one of those chats, on [`/v2/chat/completions`](crates/sarvam/src/client.rs#L15-L16), and every Prism decision, on `/v2/systemone` | The talk, and an answer in a fixed JSON shape when Rust needs one |
| Sarvam Prism | Decisions with no free text: what a photo shows, what a caller wants, how a talk went | A choice with a probability, not a paragraph |
| Voice Agents | "Manju phones you": a live call where he cannot find you and you talk him in | Both can talk at any time, and you can cut in, like on a real phone |
| Document AI | "Read the street": a photo of a sign or a menu becomes lines to say | The street is full of text you cannot read yet |
| Mayura (translate) | The meaning of a sign and of a line | In the player's own language |
| Content Studio (dubbing) | Our [30-second film](https://survive.kelashik.in/demo/?film=hi#film) in Hindi, Bengali, Telugu, Marathi, Tamil and Malayalam | The people who need this do not all read English |
| Dictate | "How do I say this?" | Turns a spoken request into a line you can practise in [the app](web/src/screens/Say.tsx) |
| Cowork | Ask in a chat: "help me tell my landlord to fix the tap". Our [connector](docs/cowork.md) gives three lines and a link that opens the same talk | You plan the talk where you already work, then say it out loud here |

Costs, tests and what did not work: [`docs/sarvam-products.md`](docs/sarvam-products.md). Faults we found on the way: [the list](docs/how-it-works.md#what-we-found-in-the-sarvam-products). Not used: live speech-to-text (not built).

## Run it yourself

**The ear in your own code.** You need a [Sarvam key](https://docs.sarvam.ai).

```bash
export SARVAM_API_KEY=your-key
git clone --depth 1 https://github.com/wicolian/survive-india
cd survive-india/packages/strict-ear && npm install
node bin/strict-ear.js check examples/clips/lizard.wav "ನಮ್ಮ ಹಳ್ಳಿ ತುಂಬಾ ದೂರ ಇದೆ" --lang kn-IN
```

Python and MCP start the same way: [`packages/strict-ear-py`](packages/strict-ear-py), [`packages/strict-ear-mcp`](packages/strict-ear-mcp). The HTTP contract is [`docs/ear/openapi.yaml`](docs/ear/openapi.yaml).

**The whole game on your machine.** No key, no cost: a stand-in plays Sarvam. You need Rust, Node 22 or newer and Python 3.

```bash
rustup target add wasm32-unknown-unknown && cargo install worker-build
git clone --depth 1 https://github.com/wicolian/survive-india && cd survive-india
(cd web && npm ci && npm run build)
crates/edge/dev.sh mock      # then open http://localhost:8820
```

With the real Sarvam, and every check that we run: [`crates/edge/README.md`](crates/edge/README.md).

## Limits

- No native speaker has checked the lines, the near words or the tips yet.
- Only Kannada and Bengali pass our [test with real speakers](lab/proof/README-TABLE.md). In the other eight languages the driver asks again before he counts a slip.
- We have no recordings of real adult learners yet, and no evidence that a beginner keeps the sound the next day.
- The live service has daily limits, because we pay Sarvam: about one rupee a ride. When the money for the day is used up, it says so, and the recordings still play. Or use your own Sarvam key: we do not store it and do not log it.

[Every limit we know](docs/how-it-works.md#limits) | [Privacy](https://survive.kelashik.in/privacy/)

## For reviewers

- Start with [`crates/ear/README.md`](crates/ear/README.md) (the method and its slip kinds), then [`crates/edge/README.md`](crates/edge/README.md) (the server), then [`lab/human/REPORT.md`](lab/human/REPORT.md) (the proof on real voices).
- The layout of the repo and who owns which path: [`AGENTS.md`](AGENTS.md).
- Each Rust crate has its own tests: `cargo test -p strict-ear`, `-p engine`, `-p account`, `-p reach`. They run on a mock Sarvam and on kept answers, so no key is needed.
- This repo was built in the open by one person with AI coding agents. The [lab tables](lab/proof/README-TABLE.md) name the version of the ear they measured.

## An honest note

Before the hackathon I built a private practice prototype of a street voice game. The rule here is that projects start from scratch, so nothing from it is in this repo: no code, no content, no assets. This repo started empty on 25 Dec 2026.

MIT licence. Voices, photos, sounds and fonts of other people keep their own: [`CREDITS.md`](CREDITS.md).
