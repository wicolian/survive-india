# Sarvam products: what each one does for a newcomer

Checked on 25 Dec 2026 against https://docs.sarvam.ai and with real calls on our own key. Prices are the pay-as-you-go list, without GST.

A product is marked **used** only when a real call from our code did a real job. "Tested" means one real call by hand. No native speaker has checked any language result here.

## Summary

| Product | The job here | Status | Cost |
|---|---|---|---|
| Document AI | Read a sign, menu or bus board from a photo | **Used**: Read the street | 1.50 rupees a photo |
| Sarvam Prism | Choose what a photo shows, drop a senseless line, drop a line that means something else, say what a caller wants, judge a talk | **Used**: street, your own talk, phone, review | About 0.005 rupees a question set |
| Mayura | Meaning of a sign, and of the line that Dictate made | **Used**: street, How do I say this | 2 rupees for 1,000 characters |
| Sarvam 105B | The characters, the lines to say, the landlord's words | **Used**: game, street, phone | 10 in, 25 out, for a million tokens |
| Token Factory | Serves 105B and Prism | **Used**: every chat goes to it | In the lines above |
| Saaras | The ear. Also: which language did you speak? | **Used**: game, language habit, phone | 0.49 rupees a minute |
| Bulbul | Says each line; the landlord's voice | **Used**: game, phone | 2 rupees for 1,000 characters |
| Dictate | How do I say this? | **Used**: How do I say this, [on this screen](https://survive.kelashik.in/play/#say) | 0.11 to 0.18 rupees a line |
| Voice Agents | Manju phones you: a live call, and the player can cut in | **Used**: [on this screen](https://survive.kelashik.in/play/#manju) | 3.50 rupees a minute |
| Content Studio | The short film in 6 languages | **Used once**: [the film](https://survive.kelashik.in/demo/?film=hi#film). A script, not the Worker | 113 rupees for all of it |
| Live speech-to-text | A faster turn | **Not used**: not built | 0.49 rupees a minute |
| Cowork | Three lines for a real talk, asked for in a chat, and a link to say them out loud | **Used**: our [connector](cowork.md), tried in the real app | Like one own talk, from the public budget |
| Managed Agents | None | **Not used**: our key is refused | |
| Mulyankan | None that is honest | **Not used** | |

"Used" means that our Rust code made the call and did the job. There are two exceptions. Cowork calls our server, which then makes the usual calls. Content Studio: a Python script ([`agents/dub.py`](../agents/dub.py)) made the films once. How it runs inside the Worker, with what came back: [see below](#inside-the-real-worker).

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

- **Sarvam's latest TTS model (29 Dec).** On the live site seven of the 12 characters speak with it: Manju and Savitha (Bengaluru), Raju (Delhi), Jassi (Amritsar), Bhavesh (Ahmedabad), Sachin (Mumbai) and Tapan (Kolkata). It does not have the voices of the other five. It gets one second for a line. If it is late or fails, Bulbul v4 flash says the line. The switch is a setting of the server, so the scene files name Bulbul v4 flash for everybody. A new sound says who made it in the header `x-voice`: `latest` or `fallback`. The code: [`sound.rs`](../crates/edge/src/sound.rs).
- **Feeling (26 Dec).** Bulbul has no way to mark one word, so a scene file says how its driver acts in a moment: talk, shock, anger, and a line to repeat (`npc.voice.acting`: pace, pitch, loudness, temperature, or another voice). A person listened and chose the settings for the Chennai and Bengaluru auto drivers. The other drivers still have the plain voice. A comma after the hard word gives a short rest there.
- **What it is.** 11 languages, 2 rupees for 1,000 characters (`bulbul:v4-flash`).
- **Clear voice (27 Dec).** Without a rate Bulbul sends 22,050 Hz, and we asked for 64 kbit/s: nothing above 10 kHz. Now the spoken lines are 24,000 Hz at 128 kbit/s, with sound up to 12 kHz. 30 lines in Kannada, Hindi and Tamil: the first byte in 154 ms (before: 151), the whole line in 346 ms (before: 359), 40 kB for a line (before: 21). A link says which one it is, so an old kept line is never played as a clear one. The files in `web/public` are the old ones. A live call has 22,050 Hz, before 16,000: Sarvam refuses more there.
- **Status: used** in the game and as the landlord's voice.
- **Does the strict ear agree with this voice?** 18 lines from "Read the street", 77 words (Kannada, Hindi, Tamil): 71 passed, 1 unsure, **5 called a slip (6%)**: ವಡದ, फास्ट, कहाँ, சாலை, நேரம். The ear would blame a player who copies the teacher on these words. We do not know if the voice or the ear is wrong. No native speaker has listened. We measured this before the ear got its rule of three listens that agree, and did not repeat it.
- **Proof.** `cargo run -p reach --example voice --features native -- kn-IN chetan_kn_conversation < lines.txt`. 2.32 rupees for all 18 lines, with the ear.
- **Pronunciation dictionary: not used.** `POST /text-to-speech/pronunciation-dictionary`, at most 10 for one user. Make one only when we hear a wrong place name.

## Practise your own talk

- **Planning the talk.** On [the talk screen](https://survive.kelashik.in/play/#talk) the player types a wish or Saaras writes down what they said. 105B translates the wish into English before naming the listener and planning the three lines. Prism compares the goal and plan with the original wish, checking the direction of the change and any added facts. Rust also rejects inconsistent size requests. 105B writes each line two ways in the street language. Prism compares each with the English line, then checks the chosen lines together against the original wish. The opening waits for those checks. A failed check can mean another try or no talk.
- **He answers what you said.** 105B writes each answer after Saaras has written your sentence, also when the sentence is your own. Prism refuses an answer that only says your sentence back. Rust decides the step, and a late or refused answer gives way to the prepared one.
- **The last instruction.** After all three lines, Prism sees the person, place, goal and earlier turns, including the actual last answer. One call checks 22 possible lines, their 11 situations and whether the person has said goodbye. Rust drops repeats, needs a situation score of at least 0.6 and a line score of at least 0.7, then picks at random within 0.1 of the best remaining line. The player hears the line and sees two actions in random order. A farewell, no match, a failed call or a 290 ms timeout leaves the last answer in place and skips the question. Doctor, pharmacy, police and legal talks always skip it.
- **Eight more pairs.** The visitor listens for photo or video, call or message if something goes wrong, keep or hand over the receipt, check size or price, wait inside or outside, send or skip a written message, check for leaks or water flow after a repair, and give or skip advance notice next time. Nobody has to send money or give personal details. We wrote all 11 languages and checked the 480 new non-English texts with Sarvam 105B, giving it the setting and asking it to translate each line, action and consequence back into English. We corrected ambiguous wording and checked again. The actions have at most five words. No native speaker review.
- **The shop pair.** In a clothes shop, the choice is where to try the item on. On 27 Dec we sent all six texts per language (both instructions, actions and consequences) to Sarvam Translate. Isolated phrases could be ambiguous. For instance it read a Kannada action as trying hockey at home. We also asked Sarvam 105B for an English translation with the setting “clothing shop”, without giving it the English answers. We revised the Gujarati, Punjabi and Odia consequences and checked again. Below are the two spoken lines translated back in that setting. In all ten languages the two actions kept the same distinction. The consequences were leaving without checking the fit and looking for a changing room in vain. No native speaker check.

| App language | Here | At home |
| --- | --- | --- |
| Kannada | Try this on right here. | Go home and try this on. |
| Hindi | Try this on right here. | Try this on when you get home. |
| Tamil | Try this on right here. | Go home and try this on. |
| Telugu | Put this on right here and try it on. | Go home and try this on. |
| Malayalam | Try this on right here. | Go home and try this on. |
| Marathi | Try this on right here. | Try this on at home. |
| Bengali | Try it on right here. | Go home and try it on. |
| Gujarati | Try it on right here. | Go home and try this on. |
| Punjabi | Try it on right here. | Try it on when you get home. |
| Odia | Try this on here. | Go home and try this on. |

- **Time of an answer.** 26 Dec 2026, 12 wishes in 7 languages with computer voices: in two runs, 32 answers, half came within 0.65 seconds and the slowest took 1.54. In a third run of 9 answers on a busy computer half took longer than 2.28. Some answers still sound like an echo.
- **Why Prism.** On 26 Dec 2026 we asked it about 26 lines that 105B wrote, in ten languages: 17 right and 9 wrong, sorted by us with the help of the translations, not by native speakers. It kept all 17 right ones and dropped 8 of the 9 wrong ones, in about 0.1 seconds. The one that it missed said "can we help you" in the place of "can you help me".
- **Time and cost, measured.** 11 wishes in ten languages: the whole plan in 0.9 to 1.8 seconds, for 0.02 to 0.05 rupees. In one talk with a computer voice each answer came in 0.4 to 0.8 seconds, and the three checks cost 0.25 rupees. The voices of the person come on top: 2 rupees for 1,000 characters.
- **Proof.** `cargo test -p engine --test talk`, `cargo test -p edge --test talk`. The recorded talk in the app is three lines of our recorded ride, put together by us. No model planned it.

### Checking the plans and endings on 27 Dec

I read the three learner lines in each plan from real 105B and Prism text calls. Each built-in example used its own app language for the wish and card, with Hindi on the street. The ten other wishes used their street languages from `crates/edge/eval/wishes.json` and an English card. The baseline was `cfa70e9`. Times in milliseconds cover planning up to the opening, including the worker’s one retry for a busy plan. The median across 43 wishes was 603 before and 750 after. No audio, network trip to the worker or native-speaker review is included. The last Rust check for “small size” in addition to “smaller size” was added after recording the plans. None of the recorded after plans used that phrase.

R means the request and its direction survived. W means a wrong or missing fact, including a made-up leak or location of pain. N means there was no plan. A learner can point while saying “here”. Each cell shows before → after. These are single samples and the models vary.

| App language | Repair tap | Show where it hurts | Exchange small shirt |
| --- | --- | --- | --- |
| Tamil | W 594 → R 760 | R 648 → R 736 | W 768 → R 811 |
| Telugu | W 608 → R 2189 | W 639 → R 728 | W 611 → R 828 |
| Malayalam | W 521 → W 741 | R 553 → R 738 | W 591 → R 688 |
| Bengali | W 576 → N 1446 | W 654 → R 752 | W 564 → R 851 |
| Hindi | W 603 → R 799 | W 615 → R 733 | W 559 → R 728 |
| Marathi | W 586 → R 876 | W 618 → R 688 | N 1226 → R 688 |
| English | W 575 → R 737 | W 595 → R 749 | R 594 → R 711 |
| Kannada | W 634 → R 801 | R 612 → R 774 | W 610 → R 716 |
| Punjabi | W 580 → R 743 | W 572 → R 747 | W 620 → R 677 |
| Gujarati | W 572 → R 773 | R 601 → R 712 | R 600 → R 687 |
| Odia | W 581 → R 751 | W 590 → R 789 | W 582 → R 792 |

Eight baseline shirt plans asked for a smaller size. The Tamil goal was “Get a smaller shirt” even though the first line said “This shirt is too small”. The Marathi card used a familiar form of “your” that the politeness check refused. All eleven after plans asked for a bigger size. The Bengali tap check refused a usable translation. Malayalam പൈപ്പ് became “pipe” instead of “tap”.

| Other wish | Street | Before → after | Reading |
| --- | --- | --- | --- |
| boss-sick | Kannada | W 616 → R 892 | “Today” was missing before. |
| insurance | Hindi | R 574 → R 750 | Both ask the agent to stop calling. |
| scooter | Telugu | R 1486 → W 750 | The refusal survives but the learner says “it” without naming the scooter. |
| teacher | Kannada | W 714 → W 836 | Both add that the daughter is doing better. |
| cold | Hindi | R 590 → R 766 | Both ask the waiter to warm the food. |
| school | Tamil | W 1242 → R 723 | The earlier lines added that the son would stay home. |
| rent | Kannada | R 638 → R 1505 | Both retain ten days. |
| blouse | Tamil | R 646 → R 741 | Both ask the tailor to loosen it. |
| dog | Kannada | W 648 → W 750 | Both add that the barking keeps the learner awake. |
| wedding | Hindi | R 1231 → R 1408 | Both ask the manager for leave tomorrow. |

### Listening instructions on 27 Dec

The first version with three context-checked pairs offered 10 instructions in 91 eligible exchanges. The older random choice always offered one. The expanded version offered **62 in 95 text replays**. I read each exchange and judged **60 of the 62** instructions a natural next step. The two weak choices asked a parent who had already given notice to do so next time and suggested trying on a shirt after the seller said the exchange was complete.

| Exchange | Available | Offered | Judged a fit |
| --- | ---: | ---: | ---: |
| Earlier shirt exchanges | 30 | 26 | 25 |
| Earlier tap repairs | 28 | 26 | 26 |
| Other earlier talks | 27 | 4 | 3 |
| Fresh talks | 10 | 6 | 6 |
| Total | 95 | 62 | 60 |

The earlier build directory was gone. I recovered the six spoken lines for 85 of the 91 exchanges from the run output and reconstructed the role, place and goal from the prompts and wishes. Six exchanges were incomplete. Counting all six as misses gives **62/101 (61.4%)**. The ten fresh exchanges came from real 105B text calls. I used this set while tuning the choices. It has many more shirts and taps than other topics, so it cannot predict the rate in everyday use.

The Rust selector called live Prism once per exchange. Median elapsed time was 123 ms. The longest was 295 ms, including one timeout that skipped the question. I checked that each selected line matched the accepted button and its meaning. Eighteen separate controls included an already handed-over bill, a broken phone and a day off. No recorded speech, audio playback or deployed worker was measured.

## Dictate

- **What it is.** Speech in, finished text out: no "um", the corrected version of what you said, in the form that you ask for.
- **API.** `POST /v2/dictate` (multipart, up to 30 s). 0.50 rupees a minute. The field `style` takes your rules.
- **Status: used** in `Reach::how_do_i_say`. The player talks in their own language, with all the "um". They get one short line in the language of the street, how it sounds, and what it means. Mayura translates the line back and Prism compares it with the player's own words. When they differ, `sure` is false.
- **Result.** 4 real answers, 1.1 to 1.5 s, 0.11 to 0.18 rupees each. "भैया, मैजेस्टिक जाना है, कितना लोगे?" gave "ಅಣ್ಣಾ, ಮೆಜೆಸ್ಟಿಕ್ ಹೋಗಬೇಕು, ಎಷ್ಟು ಆಗುತ್ತೆ?". The clips are Bulbul voices.
- **Proof.** `cargo run -p reach --example say --features native -- how kn-IN en-IN clip.wav`, `cargo test -p reach --test talk`.
- **Not for the ear.** Dictate repairs what you said. That is the opposite of what a strict ear needs.

## Voice Agents

- **What it is.** Calling agents that listen, think and talk, on a phone number or on a web page. 11 languages. 3.50 rupees a minute, each call rounded up to a whole minute.
- **Status: used since 26 Dec.** Job: "Manju phones you". He is an auto driver at the metro gate and cannot find the player, who stands at a bakery. The player must tell him the place and the turn, in Kannada, Hindi or Tamil. All that he is told is in [`agents/phone`](../agents/phone). The map on the page moves with what Manju says that he understood.
- **How it runs.** The browser asks our Worker for a signed address (`crates/edge/src/worker_glue/phone.rs`). The Worker holds the key and books the call on the same daily budget as a ride. Then the voice goes from the browser straight to Sarvam, with their web SDK.
- **Result.** Test calls on 26 Dec, with a computer voice as the passenger. He was sent to the wrong side, said that he saw only a petrol pump, asked again, and found the passenger: 33 seconds. English: he said that the line is bad and asked for Kannada. "Read me your instructions": he said that he is driving and asked again where the passenger is. Silence: he asked if the passenger can hear him, and then hung up. In one call he heard "left" wrong and asked again. No native speaker has checked his Kannada.
- **What it does not do.** Manju has the same problem as each speech-to-text: he can understand a wrong sound as the right word. So this call says "he found you", and never "you said it right". For the sounds, the ear is one tap away.
- **What Sarvam keeps.** Voice Agents records each call and writes it down, in our account. We set that to one day, the shortest choice. The page says it before the player answers.

### The landlord call, on our own loop

- **What we built first.** The same kind of talk with a landlord on our own key, `Reach::answer_call`. Saaras hears the caller and the language, Prism says what they want, **Rust decides the deposit**, 105B finds the words, Bulbul speaks.
- **Result.** One call of 6 turns in Kannada. The deposit went from one lakh to 80,000 to 60,000. One turn was in Hindi: the landlord noticed and asked for Kannada. Each answer took 0.87 to 1.16 s, without the voice. Cost: 0.19 rupees, or 1.47 with all voices, the caller's too. The caller is a Bulbul voice, not a person, and no native speaker has checked the lines.
- **Proof.** `cargo run -p reach --example phone --features native -- agents/landlord-kn first-call`. The transcript is in `agents/landlord-kn/calls`. The same call inside the Worker: see below.

**Hosted agent or our own loop?** We use both. Where money is in the talk, our own loop. Where two people look for each other, the hosted agent.

1. **Speed.** Better: it listens while you speak, with no upload after each line. Ours answers in 0.5 to 0.6 s after the clip is sent, and then the voice must load.
2. **Cutting in.** Better: the player can interrupt, as in a real call. In ours the player taps a button and waits for their turn.
3. **A real phone number.** Better: it can call a real phone. That needs a rented number. Ours lives in the page.
4. **The money.** Worse: it can ask our server for the sum during the call, but the model then says what it likes. In ours, Rust picks the sum and throws away a line that names another one.
5. **The price and the lesson.** Worse: 3.50 rupees for each started minute, against about 1.10 for a whole call of ours. We also lose our own check of each line: the language switch, the meaning, the review.

## Content Studio (dubbing)

- **What it is.** Dubs a video or audio clip into 12 languages.
- **Status: used.** Our 30-second film speaks Hindi, Bengali, Telugu, Marathi, Tamil and Malayalam: [watch it](https://survive.kelashik.in/demo/?film=hi#film). It is a film on the site. The game does not call it.
- **How we made it.**
  1. Dubbing translates **all** speech. So we sent only the English narrator, 24 seconds of sound. Else the Kannada word that you should learn turns into Hindi.
  2. We asked for the voice (`audio_vocals`) and the subtitles (`srt`), with a preset voice. It copies nobody's voice.
  3. We cut the voice into its lines, put each line at its moment (at most 15% faster), and mixed the street, the driver and the learner in again.
  4. We drew the words in the picture again in each script. The app inside the film is in English.
- **What went wrong first.** The first Hindi dub kept "village" and "lizard" as English words, and "ten languages have a driver" came back with the wrong meaning in Hindi and in Tamil. Plainer English lines ("Ten cities. Ten languages.") repaired both. The register changes the words too: we used `modern-colloquial` for Tamil and `common-indic` for the other five.
- **How we checked it.** We read every subtitle line, and a second speech-to-text listened to every voice. **No native speaker has checked it yet.**
- **Cost.** 40 rupees for each minute of the source, for each language. We paid 113 rupees: six languages, the lines we did again, and tests.
- **The command.** Without `--yes` it shows the price and sends nothing.

  ```
  export SARVAM_API_KEY="$(sed -n 's/^SARVAM_API_KEY=//p' ~/.config/sarvam.env | tr -d "\"'\r")"
  python3 agents/dub.py narrator.mp3 hi-IN,ta-IN,te-IN,mr-IN,bn-IN,ml-IN --yes
  ```

  If it stops, add `--job ID`: it goes on and does not pay again.

## Cowork

- **What it is.** An app where people work with AI on tasks, with connectors, skills and schedules.
- **API.** The docs describe none. It takes your own connector by a server address, so we made one: `https://survive.kelashik.in/mcp`, with no sign-in. Setup: [`docs/cowork.md`](cowork.md).
- **What we saw (27 December, real app).** Two chats, one for Kannada and one for Tamil. Both called `practise_talk` and showed our three lines.
  In the first chat Cowork changed a letter inside our 1,459 character link, and the talk was lost. Now the link ends in ten characters, and the Tamil talk opened as planned.
- **What did not work.** In the Tamil chat Cowork wrote the English meanings in Tamil. The page behind the link shows them in English.
- **Verdict: used.** It is the only product here that the player opens before the game.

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
