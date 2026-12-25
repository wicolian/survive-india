# Sarvam products: what each one does for a newcomer

Checked on 25 Dec 2026 against https://docs.sarvam.ai and with real calls on our own key. Prices are the pay-as-you-go list, without GST.

A product is marked **used** only when a real call from our code did a real job. "Tested" means one real call by hand. No native speaker has checked any language result here.

## Summary

| Product | The job here | Our key | Status |
|---|---|---|---|
| Document AI | Read a sign, menu or bus board from a photo | Works | **Used** in Read the street |
| Sarvam Prism | Say what a photo shows; drop a line that makes no sense there. Next: judge a turn | Works | **Used** in Read the street |
| Mayura / Sarvam Translate | Meaning of a sign; street wording of a line | Works | **Mayura used** in Read the street |
| Sarvam 105B | Choose the lines to say out loud; play the characters | Works | **Used** in the game and in Read the street |
| Token Factory | Serves 105B and Prism | Works | **Used**: every chat goes to it |
| Saaras | The ear. Also: which language did you speak? | Works | In `crates/sarvam`. Build now for language |
| Bulbul | Says each line | Works | In `crates/sarvam` |
| Dictate | "How do I say this?" You speak your language, you get one clean line in theirs | Works | Tested. Build now |
| Voice Agents | The phone rings: the landlord | **Refused** | Needs the owner: a separate key |
| Content Studio (dubbing) | The demo clip in 5 languages | Not called yet | Waits for the clip |
| Cowork | None found yet | No API | Not used. App only |
| Managed Agents | None yet | **Refused** | Needs the owner: a key with that access |
| Mulyankan | None that is honest | Works (read only call) | Not used |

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
- **What did not work.** Parse often describes a street photo in words of its own. A schema that asks only for the Kannada lines gave the menu back in Telugu letters. On the same photos two open vision models in Token Factory (`gemma4`, `glm5.3-flash`) invented many Kannada words.
- **Time and cost.** A sign: 6 to 9 s, about 1.30 rupees. The menu: about 25 s, about 2.10 rupees. Extract is 1 rupee of that, Mayura nearly all the rest.
- **Proof.** `cargo run -p reach --example street --features native -- hi-IN en-IN crates/reach/fixtures/photos/toilet-hi.jpg` read "पुरुष" on a wall and gave "पुरुष शौचालय कहाँ है?", "Where is the restroom for men?". Tests on kept real answers: `cargo test -p reach`.

## Sarvam Prism

- **What it is.** A decision model on Sarvam 105B. You send text and typed questions. It gives a probability for each option and writes no text. It does not take images, so it cannot read a sign.
- **API.** `POST /v2/systemone`, model `sarvam-prism`. 4 rupees for a million tokens in, 0 out.
- **Our key.** Works. 104 ms. Asked which language the player used in "भैया मैजेस्टिक जाना है": Hindi, probability 0.96.
- **Status: used in "Read the street", two jobs.** First it says what the photo shows (menu, shop, transport, road, work, toilet, place, saying, notice): 10 of 10 photos right in our eyes. Then it rates each line that 105B wrote: "could a visitor really need to say this here?". We drop a line below 0.3. In a trial with 19 lines that we had judged first, a limit of 0.5 kept 9 of 10 good lines and dropped 8 of 9 bad ones, such as "Bring the man's food" at a toilet.
- **Next.** The same kind of question about a turn: did the player answer the question, were they rude. Below the limit we say nothing.

## Mayura and Sarvam Translate

- **What it is.** Two translation models on one endpoint. `sarvam-translate:v1`: 22 languages, formal. `mayura:v1`: 11 languages and English, with everyday styles.
- **API.** `POST /translate`. 2 rupees for 1,000 characters.
- **Our key.** Works, about 0.6 s. Mayura, sign to English: "ವಾಹನ ನಿಲುಗಡೆ ನಿಷೇಧಿಸಲಾಗಿದೆ" gives "Parking vehicles banned". Mayura, `modern-colloquial`, "Please stop near the temple. How much?" gives "ದಯವಿಟ್ಟು temple ಹತ್ರ stop ಮಾಡಿ. ಎಷ್ಟು?", which mixes in English words.
- **Status: Mayura is used** for each meaning in "Read the street". On the menu it kept 34 of 34 lines apart. `sarvam-translate:v1` added a title, a greeting and bullets to the same text. Mayura joins sentences that end in a question mark, so each line to say gets a call of its own. Rust checks that each price is still on its own line.

## Sarvam 105B and Token Factory

- **What it is.** Token Factory is Sarvam's model service: Sarvam 105B, Prism and open models, on the `/v2` endpoints.
- **API.** `POST /v2/chat/completions`. 105B: 10 rupees in, 25 out, for a million tokens.
- **Our key.** Works. `crates/sarvam` sends each chat to `/v2/chat/completions`, so the game's chat **is** served by Token Factory. No extra work is needed to say so.
- **Status: used** in the game, and in "Read the street": `sarvam-105b-conversations` words the lines to say. Rust throws away a line with digits, with letters of another script, with more than 8 words, or with no word from the sign.
- **A trap for all of our calls.** With `minItems` 4 and only 3 ideas, the model wrote spaces until it ran out of tokens, and the JSON was broken. Give a range, not an exact count.

## Saaras (speech-to-text)

- **What it is.** 22 languages and English, with word times, key terms and five output modes.
- **API.** `POST /speech-to-text` (up to 30 s), a batch job with speaker separation (diarization, 0.59 rupees a minute), and a live socket `/speech-to-text-realtime/ws`. 0.49 rupees a minute.
- **Language identification, tested.** When we ask for Kannada and the player speaks Hindi or English, Saaras writes the foreign words in Kannada letters and gives no warning: "Brother, how much to go to Majestic?" came back as "ಬ್ರದರ್, ಹೌ ಮಚ್ ಟು ಗೋ ಟು ಮಜೆಸ್ಟಿಕ್?". The same clip with `language_code=unknown` came back as `en-IN`, probability 1, in 262 ms. Three synthetic clips (Hindi, English, Kannada), 3 of 3 right.
- **Live socket.** A faster turn. It needs a socket through the Worker, so it is a change in the edge and the app.
- **Diarization.** Two people in one recording. Our turns have one speaker, and the character's voice is made by us. No job.
- **Verdict: language identification now; the live socket after that.**

## Bulbul (text-to-speech)

- **What it is.** 11 languages, 2 rupees for 1,000 characters (`bulbul:v4-flash`).
- **Pronunciation dictionary.** `POST /text-to-speech/pronunciation-dictionary`, at most 10 for one user. It can fix how a voice says a place name.
- **Our key.** Works. The list of dictionaries is empty.
- **Verdict: used by the game's client. Dictionary: only if we hear a wrong place name.**

## Dictate

- **What it is.** Speech in, finished text out: no "um", the corrected version of what you said, in the form that you ask for.
- **API.** `POST /v2/dictate` (multipart, up to 30 s). 0.50 rupees a minute. Also jobs and a live socket.
- **Our key.** Works, 0.5 to 0.9 s. A Kannada clip that says "um, one hundred and fifty, no, one hundred and twenty rupees" came back as "120 ರೂಪಾಯಿ ಕೊಡ್ತೀನಿ" with the wrong number dropped. The same call can give English and a JSON object.
- **Verdict: build now.** "How do I say this?" The player talks in their own language, with all the "um". Dictate gives one short line in the language of the street. Bulbul says it. The strict ear checks the player.
- **Not for the ear.** Dictate repairs what you said. That is the opposite of what a strict ear needs.

## Voice Agents

- **What it is.** Calling agents that listen, think and talk, on a phone number or on a web page. 11 languages.
- **Price.** 3.50 rupees a minute, each call rounded up to a whole minute.
- **On a web page without a phone number: yes.** The docs give a web SDK (`@sarvam/voice-agents-sdk`) and a widget, "no phone number needed". Only a rented phone number needs KYC.
- **Our key: refused.** `GET https://apps.sarvam.ai/api/app-authoring/v1/orgs/.../deployments` with our key in `X-API-Key` answers `401 Invalid API key format`. Voice Agents has its own keys.
- **Making an agent by code.** The public API reference has deployments, campaigns, tests and analytics, but no "create agent" endpoint. The docs say that the recipe is in the dashboard, under Deploy with code. The MCP server `https://mcp.sarvam.ai/voice-agents` can make one, after a sign-in in a browser.
- **Verdict: needs the owner.** No KYC and no phone number. Needed: a Voice Agents key (Settings, API Key), the org id and the workspace id. We build the agent files first (M2).

## Content Studio (dubbing)

- **What it is.** Dubs a video or audio clip into 12 languages and can keep the speaker's voice.
- **API.** `POST /jobs`, `PUT` the file, `POST /jobs/{id}/start`, then poll. 40 rupees for each minute of the source, for each language.
- **Our key.** Not called yet: a job costs money and there is no demo clip. A 30 second clip in 5 languages costs about 100 rupees, which is this worker's whole budget.
- **Verdict: a decision for the lead.** The code can wait ready. The run needs the clip and a yes to the price.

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

## Order of work

1. Read the street: Extract, then Mayura or Sarvam Translate, then 105B, then `strict_ear::roman` and Bulbul.
2. The landlord call: agent files, script, and the steps for the owner.
3. Language habit (Saaras), "How do I say this?" (Dictate), turn judge (Prism).
4. Live speech-to-text. Dubbing if the lead says yes to the price.

## Routes the edge should add

### `POST /v1/street`

Reads one photo. Body: the JPEG or PNG file itself, 4 MB at most (shrink it to 1,600 pixels in the browser first). Query: `lang` (the street, `kn-IN`), `player` (the meanings, `en-IN`).

```json
{
  "lesson": {
    "lang": "hi-IN",
    "place": "toilet",
    "items": [{"text": "← पुरुष", "roman": "← purush", "meaning": "← Male", "sure": true}],
    "say": [{"text": "पुरुष शौचालय कहाँ है?", "roman": "purush shauchaalay kahaan hai?", "meaning": "Where is the restroom for men?", "about": 0}]
  },
  "ms": 6400,
  "cost": {"micros": 1300000, "calls": 8, "chars": 150, "seconds": 0, "tokens": 900}
}
```

- `place`: `menu`, `shop`, `transport`, `road`, `work`, `toilet`, `place`, `saying` or `notice`.
- `sure: false`: show the line as a guess.
- `about`: the index in `items` of the line that the phrase is about.
- Each `say.text` goes to `/v1/ear` as the line that was meant.
- In the Worker: `Reach::new(net, key).read_street(&bytes, lang, player).await` gives `Reply { value, cost, ms }`. The net needs one more trait, `reach::Get`: the same fetch as `Transport`, with the method GET.
- Take 3 rupees (3,000,000 micros) from the guard first. A sign costs about 1.30, a full menu about 2.10.
- About 10 to 20 calls outside for each photo, most of them the question "is it ready?". It can take 30 s for a menu, so show that work goes on.
- Errors: `File` 400, `NoWords { seen }` 422 (`seen` is the script that is on the photo: offer that language), `Unclear` 422 ("try a closer photo", never "your photo is bad"), `Sarvam` as in the other routes.
- The photo goes to Sarvam. Say so next to the button. Do not keep it.
