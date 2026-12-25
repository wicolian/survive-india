# Sarvam products: what each one does for a newcomer

Checked on 25 Dec 2026 against https://docs.sarvam.ai and with real calls on our own key. Prices are the pay-as-you-go list, without GST.

A product is marked **used** only when a real call from our code did a real job. "Tested" means one real call by hand. No native speaker has checked any language result here.

## Summary

| Product | The job here | Status | Cost |
|---|---|---|---|
| Document AI | Read a sign, menu or bus board from a photo | **Used**: Read the street | 1.50 rupees a photo |
| Sarvam Prism | Choose what a photo shows, drop a senseless line, say what a caller wants, judge a talk | **Used**: street, phone, review | About 0.005 rupees a question set |
| Mayura | Meaning of a sign, and of the line that Dictate made | **Used**: street, How do I say this | 2 rupees for 1,000 characters |
| Sarvam 105B | The characters, the lines to say, the landlord's words | **Used**: game, street, phone | 10 in, 25 out, for a million tokens |
| Token Factory | Serves 105B and Prism | **Used**: every chat goes to it | In the lines above |
| Saaras | The ear. Also: which language did you speak? | **Used**: game, language habit, phone | 0.49 rupees a minute |
| Bulbul | Says each line; the landlord's voice | **Used**: game, phone | 2 rupees for 1,000 characters |
| Dictate | How do I say this? | **Used**: How do I say this, proven inside the Worker. No screen yet | 0.11 to 0.18 rupees a line |
| Voice Agents | The landlord, hosted by Sarvam | **Not used**: our key is refused. The call works on the products above | 3.50 rupees a minute |
| Content Studio | The demo clip in 5 languages | **Not used**: waits for the clip and a yes | About 100 rupees for 30 s |
| Live speech-to-text | A faster turn | **Not used**: not built | 0.49 rupees a minute |
| Cowork | None found | **Not used**: app only, no API | |
| Managed Agents | None | **Not used**: our key is refused | |
| Mulyankan | None that is honest | **Not used** | |

"Used" means that our Rust code made the call and did the job. How it runs inside the Worker, with what came back: [see below](#inside-the-real-worker).

## Document AI

- **What it is.** Reads PDFs and photos in 22 Indian languages and English. Parse gives the text and the layout. Extract fills a JSON schema that you send.
- **API.** `POST /doc-ai/v1/job/parse` or `/extract` (multipart), then `GET /doc-ai/v1/job/{id}/status`, then `/results`. Header `api-subscription-key`. Parse 0.50 rupees a page, Extract 1 rupee (`basic`). Ask for `accept-encoding: identity`: without it the results came packed with gzip.
- **Status: used.** Job: "Read the street", `Reach::read_street` in `crates/reach`. The player takes a photo of a real sign, menu or board. We show each line, how it sounds and what it means, and give up to 3 lines to say there.
- **How well it reads.** 10 real photos from Wikimedia Commons (4 Kannada, 3 Tamil, 3 Hindi), 136 words, each photo read on 3 separate runs. A word is right only when every letter is right.

| Photos | Words | Right, run 1 | Run 2 | Run 3 | Prices and numbers |
|---|---|---|---|---|---|
| 9 signs and boards | 77 | 67 (87%) | 67 | 67 | 4 of 4, each run |
| 1 blurred menu of 34 lines | 59 | 41 (69%) | 41 | 2 | 34 of 34, 34, 2 |

- In run 3 the menu came back from its English column. The crate sees that and asks for another photo. It does not teach a wrong word.
- Extract gives a confidence for each line. Lines with 0.9 or more: 93% of the words were right (150 of 162, all runs). The other lines: 73% (138 of 190). The app gets this as `sure`, so it can show a line as a guess.
- The truth was written down from the photos by the AI agent that built this, before it scored the readings. **No native speaker has checked it.** Repeat the count, at no cost: `cargo run -p reach --example accuracy`.
- **What did not work.** Parse often describes a street photo in words of its own, so it cannot give the lines. A schema that asks only for the Kannada lines gave the menu back in Telugu letters. On the same photos two open vision models in Token Factory (`gemma4`, `glm5.3-flash`) invented many Kannada words.
- **Something to see after 1.5 s.** `Reach::read_street_live` sends Parse and Extract together and tells the app each part when it is ready. Two real signs, 25 Dec:

  | What the player gets | Seconds |
  |---|---|
  | First words and how they sound (Parse) | 1.5 |
  | The checked lines (Extract) | 3.4 and 4.2 |
  | Their meanings (Mayura) | 5.1 |
  | What to say there | 6.2 and 6.3 |

  The first look is a glance, not the lesson: over the kept answers 179 of the 227 words that it showed (79%) are on the sign. The checked lines take its place. A mixed-up menu table shows no first look.
- **Cost.** A sign: 1.30 to 1.37 rupees, or about 1.87 with the first look. The menu: about 25 s and 2.10 rupees, or 2.60. With Tamil meanings it was 32 s and 3.39 rupees: Mayura joined lines, so each line was asked again. A photo has a limit of 700 letters, so the highest price is 5 rupees.
- **When it cannot read.** Each error has a `reason` (`file`, `no_words`, `other_language`, `two_columns`, `silent`, `try_again`, `closed`) and one line of `advice`, such as "Hold the phone closer to the Kannada column."
- **Proof.** `cargo run -p reach --example street --features native -- hi-IN en-IN crates/reach/fixtures/photos/toilet-hi.jpg` read "पुरुष" on a wall and gave "पुरुष शौचालय कहाँ है?", "Where is the restroom for men?". Tests on kept real answers: `cargo test -p reach`.

## Sarvam Prism

- **What it is.** A decision model on Sarvam 105B. You send text and typed questions. It gives a probability for each option and writes no text. It does not take images, so it cannot read a sign.
- **API.** `POST /v2/systemone`, model `sarvam-prism`. 4 rupees for a million tokens in, 0 out.
- **Status: used, five jobs.**
  1. **What does the photo show?** 10 of 10 photos right in our eyes.
  2. **Could a visitor need to say this here?** We drop a line below 0.3. In a trial with 19 lines that we judged first, a limit of 0.5 kept 9 of 10 good lines and dropped 8 of 9 bad ones, such as "Bring the man's food" at a toilet.
  3. **What does the caller want?** Price, lower, an offer, yes, or something else. Rust then decides about the money.
  4. **How did the talk go?** `Reach::review`: does each line belong in the talk, and does it insult the other person. Rust counts and picks one tip. About 0.005 rupees for 12 turns.
  5. **Do two lines mean the same?** It checks the line of "How do I say this?".
- **The words of the question matter.** "Is this an answer to the question?" called a fair question of the player wrong. "Is it polite?" marked a plain short Hindi line down. The questions that we kept:

  | Question | Good lines | Bad lines | Limit |
  |---|---|---|---|
  | Does the line belong in this talk? | 0.80 and more | 0.07 and less | 0.35 |
  | Does it insult the other person? | 0.10 and less | 0.95 and more | 0.5 |
  | Do the two lines mean the same? | 0.43 and more | 0.06 and less | 0.3 |

  These are 10 lines or pairs for each question, with our own labels. It is a small trial.
- **Proof.** `cargo test -p reach --test talk`, on kept real answers.

## Mayura and Sarvam Translate

- **What it is.** Two translation models on one endpoint. `sarvam-translate:v1`: 22 languages, formal. `mayura:v1`: 11 languages and English, with everyday styles.
- **API.** `POST /translate`. 2 rupees for 1,000 characters.
- **Our key.** Works, about 0.6 s. Mayura, sign to English: "ವಾಹನ ನಿಲುಗಡೆ ನಿಷೇಧಿಸಲಾಗಿದೆ" gives "Parking vehicles banned". Mayura, `modern-colloquial`, "Please stop near the temple. How much?" gives "ದಯವಿಟ್ಟು temple ಹತ್ರ stop ಮಾಡಿ. ಎಷ್ಟು?", which mixes in English words.
- **Status: Mayura is used** for each meaning in "Read the street". On the menu it kept 34 of 34 lines apart. `sarvam-translate:v1` added a title, a greeting and bullets to the same text. Mayura joins sentences that end in a question mark, so each line to say gets a call of its own. Rust checks that each price is still on its own line.
- **Where it goes wrong.** In the phone call Mayura made "eighteen thousand" of "ಎಂಬತ್ತು ಸಾವಿರ" (eighty thousand), and "water fountain nearby" of "water comes every day". Sarvam 105B got such lines right in about 0.2 s, for about 0.006 rupees. So the meanings in the call come from 105B, and Rust shows no meaning when its sums differ from the line.

## Sarvam 105B and Token Factory

- **What it is.** Token Factory is Sarvam's model service: Sarvam 105B, Prism and open models, on the `/v2` endpoints.
- **API.** `POST /v2/chat/completions`. 105B: 10 rupees in, 25 out, for a million tokens.
- **Our key.** Works. `crates/sarvam` sends each chat to `/v2/chat/completions`, so the game's chat **is** served by Token Factory. No extra work is needed to say so.
- **Status: used** in the game, in "Read the street" and in the phone call. `sarvam-105b-conversations` finds the words. Rust throws away a line with digits, with letters of another script, that is too long, or that names a sum which Rust did not choose.
- **A trap for all of our calls: blanks.** With a JSON schema the model sometimes writes spaces until it has no tokens left. We saw it with `minItems` 4 and only 3 ideas, and in 3 of 6 answers with a schema of two plain strings. The same request as plain text: 6 of 6 good. Ask for plain text when you need one line. Treat a cut-off answer as a failure, not as data.

## Saaras (speech-to-text)

- **What it is.** 22 languages and English, with word times, key terms and five output modes.
- **API.** `POST /speech-to-text` (up to 30 s), a batch job with speaker separation (0.59 rupees a minute), and a live socket `/speech-to-text-realtime/ws`. 0.49 rupees a minute.
- **Status: used** as the ear of the game, and for the language habit.
- **Language habit.** A newcomer slips into Hindi or English. When we ask for Kannada, Saaras writes the foreign words in Kannada letters and gives no warning: "Brother, how much to go to Majestic?" came back as "ಬ್ರದರ್, ಹೌ ಮಚ್ ಟು ಗೋ ಟು ಮಜೆಸ್ಟಿಕ್?". So `Reach::which_language` listens with `language_code=unknown`. The character then notices it, kindly, in the language of the street.
- **Result.** 4 of 4 clips right (Kannada, Hindi, English, and Kannada with English words, which is no switch), in 163 to 320 ms, about 0.02 rupees each. The clips are Bulbul voices, not people. We say "you switched" only at 0.9 or more and with 3 words or more.
- **Proof.** `cargo run -p reach --example say --features native -- which kn-IN en-IN clip.wav`, `cargo test -p reach --test talk`.
- **Live socket: not used.** The words would appear while the player speaks. It needs a socket through the Worker and a change in the app, and nobody has built or measured it. The strict ear still needs the whole clip.
- **Speaker separation: not used.** Our turns have one speaker, and we make the character's voice.

## Bulbul (text-to-speech)

- **What it is.** 11 languages, 2 rupees for 1,000 characters (`bulbul:v4-flash`).
- **Status: used** in the game and as the landlord's voice.
- **Does the strict ear agree with this voice?** 18 lines from "Read the street", 77 words (Kannada, Hindi, Tamil): 71 passed, 1 unsure, **5 called a slip (6%)**: ವಡದ, फास्ट, कहाँ, சாலை, நேரம். The ear would blame a player who copies the teacher on these words. We do not know if the voice or the ear is wrong. No native speaker has listened. We measured this before the ear got its rule of three listens that agree, and did not repeat it.
- **Proof.** `cargo run -p reach --example voice --features native -- kn-IN chetan_kn_conversation < lines.txt`. 2.32 rupees for all 18 lines, with the ear.
- **Pronunciation dictionary: not used.** `POST /text-to-speech/pronunciation-dictionary`, at most 10 for one user. Make one only when we hear a wrong place name.

### A second voice for rides

Bulbul speaks first. Saaras still listens and Sarvam 105B still writes the reply. For a ride the server can use
[ElevenLabs v4 Turbo](https://elevenlabs.io/docs/overview/models) when the Bulbul allowance runs out or the greeting fails
with 402, 429 or 5xx. It supports all ten game languages, including Odia (`or`). The twelve ear-only languages stay silent.
Only the server's lines go to this voice. It never gets the player's recording. No native speaker has checked these voices.

The server picks one voice before it gives out the first links. Kept MP3s cost nothing. If a later line fails or hits a limit,
the words stay on screen and the voice does not change. After a Bulbul service failure, new rides use the second voice for
one minute. [v4 Turbo has no speed control](https://elevenlabs.io/docs/eleven-agents/customization/voice/speed-control),
so the player slows the same MP3 to 0.7x and keeps its pitch. The receipt names the voice and counts new ElevenLabs
characters separately from the Sarvam rupees.

**Small check, 26 Dec.** On a local Worker with a mock Sarvam at `59af2f6`, three four-turn rides each needed five fresh
driver lines. Hindi, Kannada and Tamil used 173, 198 and 202 characters. Bulbul was 56.6%, 60.6% and 63.5% of the
estimated cost. The mock uses fixed token counts and synthetic clips. Saved lines change the share.

Direct [streaming MP3](https://elevenlabs.io/docs/api-reference/text-to-speech/stream) calls from the build machine,
four normal greetings and goodbyes per language. Median first byte and complete file in ms were 328 and 720 for Hindi,
244 and 665 for Kannada, 288 and 690 for Tamil. These are network times. The game waits for the whole file.
Across 31 short requests, 1,084 characters used 532 credits by the response headers. The
[list price](https://elevenlabs.io/pricing/api) was $0.04 for 1,000 characters.

## Dictate

- **What it is.** Speech in, finished text out: no "um", the corrected version of what you said, in the form that you ask for.
- **API.** `POST /v2/dictate` (multipart, up to 30 s). 0.50 rupees a minute. The field `style` takes your rules.
- **Status: used** in `Reach::how_do_i_say`. The player talks in their own language, with all the "um". They get one short line in the language of the street, how it sounds, and what it means. Mayura translates the line back and Prism compares it with the player's own words. When they differ, `sure` is false.
- **Result.** 4 real answers, 1.1 to 1.5 s, 0.11 to 0.18 rupees each. "भैया, मैजेस्टिक जाना है, कितना लोगे?" gave "ಅಣ್ಣಾ, ಮೆಜೆಸ್ಟಿಕ್ ಹೋಗಬೇಕು, ಎಷ್ಟು ಆಗುತ್ತೆ?". The clips are Bulbul voices.
- **Proof.** `cargo run -p reach --example say --features native -- how kn-IN en-IN clip.wav`, `cargo test -p reach --test talk`.
- **Not for the ear.** Dictate repairs what you said. That is the opposite of what a strict ear needs.

## Voice Agents

- **What it is.** Calling agents that listen, think and talk, on a phone number or on a web page. 11 languages. 3.50 rupees a minute, each call rounded up to a whole minute.
- **Status: not used.** `GET https://apps.sarvam.ai/api/app-authoring/v1/orgs/.../deployments` with our key answers `401 Invalid API key format`. Voice Agents has its own keys, and the public API has no "create agent" endpoint. Somebody must sign in once. The 7 steps are in `agents/landlord-kn/README.md`. A call from a web page needs no phone number and no KYC.
- **What we built instead: the phone rings.** The same landlord on our own key, `Reach::answer_call`. Saaras hears the caller and the language, Prism says what they want, **Rust decides the deposit**, 105B finds the words, Bulbul speaks.
- **Result.** One call of 6 turns in Kannada. The deposit went from one lakh to 80,000 to 60,000. One turn was in Hindi: the landlord noticed and asked for Kannada. Each answer took 0.87 to 1.16 s, without the voice. Cost: 0.19 rupees, or 1.47 with all voices, the caller's too. The caller is a Bulbul voice, not a person, and no native speaker has checked the lines.
- **Proof.** `cargo run -p reach --example phone --features native -- agents/landlord-kn first-call`. The transcript is in `agents/landlord-kn/calls`. The same call inside the Worker: see below.

**Hosted agent or our own loop?** We have not run the hosted one: its side comes from Sarvam's docs.

1. **Speed.** Better, probably: it listens while you speak, with no upload after each line. Ours answers in 0.5 to 0.6 s after the clip is sent, and then the voice must load.
2. **Cutting in.** Better: the player can interrupt Uma, as in a real call. In ours the player holds a button and waits for their turn.
3. **A real phone number.** Better: it can call a real phone. That needs a rented number. Ours lives in the page.
4. **The money.** Worse: it can ask our server for the sum during the call, but the model then says what it likes. In ours, Rust picks the sum and throws away a line that names another one.
5. **The price and the lesson.** Worse: 3.50 rupees for each started minute, against about 1.10 for a whole call of ours. We also lose our own check of each line: the language switch, the meaning, the review.

## Content Studio (dubbing)

- **What it is.** Dubs a video or audio clip into 12 languages.
- **Status: not used.** There is no demo clip yet, and the lead decides about the price. No call was made.
- **Cost.** 40 rupees for each minute of the source, for each language: 30 s in 5 languages is 100 rupees. `editor_flow` doubles it, so we leave it off.
- **One command, when the clip exists.** Without `--yes` it shows the price and sends nothing.

  ```
  export SARVAM_API_KEY="$(sed -n 's/^SARVAM_API_KEY=//p' ~/.config/sarvam.env | tr -d "\"'\r")"
  python3 agents/dub.py demo.mp4 hi-IN,ta-IN,te-IN,mr-IN,bn-IN --yes
  ```

  It gives one MP4 and one SRT file for each language, next to the clip. If it stops, add `--job ID`: it goes on and does not pay again.
- **Tested** only against a stand-in server that answers in the shapes of the docs: a full run, a part failure and a failed job.
- **Two things to know first.** Dubbing translates **all** speech, so a Kannada line that the player should learn would turn into Hindi. Give it a clip with only the English narrator, and mix the game's sound in after. The script uses a preset voice and copies nobody's voice.

## Cowork

- **What it is.** An app where people work with AI on tasks, with connectors, skills and schedules.
- **API.** The docs describe none. It can take your own connector by a server address.
- **Verdict: not used.** A connector that lets a Cowork user call the strict ear is a possible job. The owner must add it in the app.

## Managed Agents

- **What it is.** Text agents that run at Sarvam. REST at `https://chat.sarvamclaw.sarvam.ai`.
- **Our key: refused.** `403 This API key has no Managed Agents identity`.
- **Verdict: not used.** The game needs one fast answer for each turn, and the docs themselves send that case to chat completions.

## Mulyankan

- **What it is.** Grades scanned, handwritten answer sheets against a teacher's answer key. A teacher decides the final marks.
- **API.** Base `https://education.sarvam.ai/api/mulyankan`, `Authorization: Bearer <key>`, plus a school id and a teacher id.
- **Our key.** Works: `GET /teachers` answers 200 with an empty list. We made no teacher and no assessment.
- **Verdict: not used.** Our player has no teacher and writes nothing by hand. It matters as a comparison: Mulyankan grades writing, and we found nothing in the Sarvam docs that grades speech.

## Small text endpoints

- **Language identification, `POST /text-lid`.** 0.35 rupees for 1,000 characters. Works: "Bhaiya Majestic chaloge kya" gives `hi-IN`, Latin script. Useful when we have text and no audio. For speech, Saaras already gives the language.
- **Transliteration, `POST /transliterate`.** 2 rupees for 1,000 characters. **Do not use it for the hints.** Kannada to Latin letters gave wrong words in our test:

  | Kannada | What it says | Sarvam gave |
  |---|---|---|
  | ಹಳ್ಳಿ | haLLi (village) | Halu |
  | ಹಲ್ಲಿ | halli (lizard) | Halle |
  | ತುಂಬಾ | tumbaa (very) | bahuta |
  | ನೂರ ಇಪ್ಪತ್ತು ರೂಪಾಯಿ | 120 rupees | Rs. 100. |

  A learner would say the wrong word because of our hint. `strict_ear::roman` writes the hints by rule.
- **Text analytics.** Removed by Sarvam. The docs list `/text-analytics` as removed.
- **Call analytics.** Not an endpoint. A recipe in the docs: batch speech-to-text, then 105B. We can do the same job for "how your talk went" with Prism, on the turns that we already have.

## Inside the real Worker

The five routes are in `crates/edge/src/worker_glue/reach.rs`. On 25 Dec we ran the Worker with `wrangler dev`, the real Sarvam and an empty database, in a private copy with the lines that mount the routes. The clips are Bulbul voices, not people. The guard counted **8.25 rupees** for all of it, voices too.

| What we ran | What came back | Time | Rupees |
|---|---|---|---|
| `/v1/call`, pick up | "ಹಲೋ, ಯಾರು ಮಾತಾಡ್ತಿರೋದು?" with its meaning | 0.03 s | 0 |
| `/v1/call`, 6 turns | Rent 20,000. Deposit 100,000, then 80,000, then 60,000, agreed. A Hindi turn was noticed and won nothing | 0.47 to 0.62 s each | 0.19, and the voice |
| The same call, with the deposit changed to 1 | **Refused**: 410 `hung_up`. The real call went on | 0.01 s | 0 |
| A turn after the end | Refused: 410 `hung_up` | 0.01 s | 0 |
| `/v1/review` of that call, for a Tamil speaker | 5 of 6 lines in Kannada, all 6 fit, all 6 polite, tip `stay`, from 100,000 to 60,000 | 0.17 s | 0.004 |
| `/v1/street`, in parts: a menu of 34 lines, Kannada to Tamil | First words at 3.9 s, lines at 23.9 s, meanings at 30.3 s, what to say at 32.2 s | 32.2 s | 3.39 |
| `/v1/street`, one answer: a road sign in Chennai | 3 lines, "Work is in progress", and 3 things to say | 5.8 s | 1.37 |
| The same sign in parts, and the phone goes away after the first words at 1.5 s | The reading ended by itself and the guard was free again after 17 s | | in the total |
| `/v1/say`: "um, tell the driver to stop near the uh near the temple, not the bus stand" | "ಬಸ್ ನಿಲ್ದಾಣದ ಹತ್ತಿರ ಅಲ್ಲ, ದಯವಿಟ್ಟು ದೇವಸ್ಥಾನದ ಹತ್ತಿರ ನಿಲ್ಲಿಸಿ.", with two sounds | 1.5 s | 0.18 |
| `/v1/habit`: Kannada with English words, then Hindi | No switch, then a switch to Hindi | 0.46 and 0.25 s | 0.025 each |
| A file that is no photo, a silent clip, no language, a wrong agent, 13 turns | 400, each with its reason and advice | | 0 |

What was not perfect: the menu is slow, because Document AI needs 20 s and more for it. One of the three lines to say at the road sign is clumsy: "How to go slowly while doing road work?". Some Tamil meanings of the menu are English words. The live site was not part of this test.

### The routes

| Route | Send | Comes back |
|---|---|---|
| `POST /v1/street?lang=&player=` | The photo, JPEG or PNG, 4 MB at most. `accept: application/x-ndjson` for parts | `glance`, `items`, `items` with meanings, `lesson`. Without that header, the lesson alone |
| `POST /v1/say` | Form: `audio`, `lang`, `ui` | The line, how it sounds, its meaning, `sure`, two sounds |
| `POST /v1/call` | Form: `agent`, `ui` to pick up. Then `call`, `audio`, `ui` | The landlord's line, the money, `over`, `turnsLeft`, and the signed `call` for the next turn |
| `POST /v1/habit` | Form: `audio`, `lang`, `ui` | The language that was spoken, and `switched` |
| `POST /v1/review` | JSON: `call`, `ui`. Or `lang`, `place`, `turns`, `ui` | Counts, the best turn, one tip, the money |

- **Rust decides the money, and a player cannot change it.** The whole call travels through the phone with a signature (HMAC-SHA256, 30 minutes). One changed letter and it is refused. The test is `a_player_cannot_set_their_own_deposit`.
- **What the signature does not stop.** A player can send an older `call` again and try that turn a second time, like an undo. They never get below the landlord's lowest price, which is in Rust.
- **A call has 12 turns.** A person who pays nothing cannot keep it open.
- **Each error** has a `reason` for the app and one line of `advice` in the player's language. The lines are in `agents/i18n`, in 11 languages. A model checked them by translating them back. No native speaker has.
- **The guard** takes the highest price before a call to Sarvam, and gives back what was not used. A photo: 5 rupees. A clip: 0.60. A review: 0.05.
- The photo goes to Sarvam. The app says so next to the button. We do not keep it.
