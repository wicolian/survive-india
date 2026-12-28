# Content files

Owner of this file: edge. Owner of the content: content. The engine (`crates/engine`) reads these files when it is built. Its tests read every file, so a mistake stops the build and names the file and the field.

| File | What it holds |
|---|---|
| `content/scenes/<city>-<scene>.json` | One scene: the character, the money, the lines |
| `content/numbers/<lang>.json` | How each price is said in the language |
| `content/tips/<ui>.json` | How to fix each kind of slip, and the error texts |
| `content/pairs/<lang>.json` | Near words, for the meanings of a slip and for word cards |
| `content/again/<lang>.json` | A new sentence for each word that can slip on a ride, for the end of the ride |
| `content/gentle/<lang>.json` | Word pairs and survival phrases for the 12 languages that the ear only hears. The engine does not read them |

Rules for all files

- UTF-8 JSON. No comments.
- Text in the scene language is in its own script. Do not write Roman spelling. The ear crate makes it.
- A "words map" is an object keyed by the language of the player: `{ "en-IN": "village", "hi-IN": "गाँव" }`. `en-IN` is required. The others are optional, and the game shows `en-IN` when one is missing.
- Spoken lines are short: 90 characters at most. Write what people say on the street, not book language.
- Do not write a price in a spoken line, in digits or in words. Use a placeholder. The engine owns every number.

## Pairs file

```text
lang       string   "kn-IN"
pairs      array
  a, b                 string   two real words that differ by one sound, in the script of the language
  aMeaning, bMeaning   string   in English
  kind                 string   a kind of slip from crates/ear/README.md
  aCarrier, bCarrier   string   a short line for each word
  checked              string   who checked it: "model", or a native speaker
  ear                  boolean  true: the ear can call this slip when speech-to-text writes the near word.
                                false: speech-to-text never writes it, so it is for a joke or a word card only.
```

`ear` is a promise about what is possible, and never an answer. No screen and no line may say that a word was heard because of
this file. The game shows a slip only when the ear gave it for this turn. `node content/tools/ask-ear.mjs` fills in the field.
The ear's answers for the slips of a scene are in `content/tools/ear.json`, and `content/validate.mjs` holds the rules: a scene file has
no field for them, and the engine refuses fields that it does not know.

## New sentence file

After a ride the player can say the word that slipped in a sentence that was not in the ride. The word in a new place shows more
than the same word said again. `content/again/<lang>.json`:

```text
lang       string   "kn-IN"
note       string   says that no native speaker has checked the file
lines      array    one for each slip word. A word with no line is fine: then the app does not make the offer
  word     string   `meant` of a slip in a scene of this language, letter for letter
  text     string   3 to 5 everyday words, with `word` in it one time. Not the near word, no digit, and no three words in a
                    row from a line of the ride
  en       string   what it means. It is the key in meanings.json
  checked  string   "model", or "speaker" for a native speaker
```

`content/again/meanings.json`: `{ "texts": { "<the en text, letter for letter>": { "hi-IN": "...", and the nine others } } }`.
Sentences in two languages can share one meaning. A file that breaks a rule is left out, and the ride goes on without the offer.

## Scene file

```text
id         string   the same as the file name: "bengaluru-auto"
city       string   "bengaluru"
lang       string   "kn-IN" (a Lang of contract.ts)
kind       string   "bargain" (the only kind now, more come later)
strings    object   keyed by the player's language, "en-IN" required: { title, place, goal }
npc        object   the character
  id         string   "manju"
  name       string   in Roman letters, shown to the player
  role       words map
  voice      object   { model: "bulbul:v4-flash", speaker: "chetan_kn_conversation", pace: 1.0 }
    acting     object   optional: how this person acts in a moment. Keys: talk, shock (heard another word), angry (the player was rude), line (to repeat)
                        { pace, pitch -0.5 to 0.5, loudness 0.1 to 2.5, temperature 0.01 to 1, speaker?: another voice, rest?: a short rest after a trap word }
  look       string   optional, English: how this person looks, for the people who draw the street. The game does not read it
  persona    string   English, 2 to 5 sentences, for the model: how this person talks, what they like, what annoys them
money      object   whole rupees, each a multiple of 10
  outsider   the first price for a person who sounds like an outsider
  fair       what a local pays
  floor      the least the character takes. floor <= fair < outsider
want       object   what the player must name: a place for a driver, a thing for a seller
  meaning    words map   "Majestic"
  words      string[]    every way to write it: native script first, then Roman. Any one of them counts
hints      object[]  lines the player can say (see below)
lines      object    the character's fixed lines, for each move (see below)
traps      object[]  near words that make the character react (see below)
keyterms   string[]  optional, 20 at most: names that speech-to-text must know
```

### hints

```text
id       string    unique in the file: "want-1"
stage    string    "greet" | "want" | "bargain"
says     string    what the line does: "greet" | "want" | "offer" | "yes" | "no" | "leave"
level    number    1 easy and short, 2 normal, 3 how a local says it
text     string    native script. A line with says "offer" must hold {offer}
mixed    string    optional, only on an offer of level 1: the same offer with the price in English, {offer} in it. See "A price in English"
meaning  words map  may hold {offer}
trains   string[]  slip kinds in the line: retroflex, length, double, aspiration, voicing, vowel, nasal, sibilant
```

Give for each scene at least: 3 for `greet` (one of each level), 3 for `want` (one of each level), and for `bargain` 3 with `offer`, 2 with `yes`, 1 with `no`, 1 with `leave`. The game shows up to three at a time. When the `offer` of the moment is longer than five words, the `offer` of level 1 stands in its place, and the long one comes fourth. At least half of the lines hold the `meant` word of a trap.

#### A price in English

The first person who had never seen the game said that nobody says a price in pure Kannada: people mix English in, and the number was
the hardest part of the line. So the first offer of a ride can have its price in English, inside the sentence of the language:
"ಒನ್ ಫಿಫ್ಟಿ ಕೊಡ್ತೀನಿ", on the screen "one fifty koDtiini". It is the offer of level 1. When the price has come down once, the offers of
level 2 and 3 come, with the number of the language, and the driver says every price in the language. So the player still learns it.

`mixed` is there for Kannada only, the language that the person spoke of. We tried it with computer voices on 27 December 2026. All 4
Kannada prices came back right from speech to text. In Tamil "one forty tareen" came back as 143 and "ninety tareen" as 93, and in Malayalam
"two thirty taraam" came back as "2:30 30". A wrong number costs the player money, so the other languages keep their own number in the
offer. In all ten languages the game still understands a price in English.
A model wrote these lines and the English number words, and no native speaker has checked them.

### lines

An object: move to a list of `{ text, meaning }`. Two or more for each move. The model says its own version of a move. The game uses these lines when the model fails, so they must be good.

| Move | When | Placeholder |
|---|---|---|
| `greet` | The scene starts. The character speaks first | |
| `ask_want` | The player greeted. Ask where to, or what they want | |
| `wrong_want` | The player named another place or thing | |
| `quote` | The first price | `{price}` required |
| `counter` | A lower price than before | `{price}` required |
| `hold` | No lower than this | `{price}` required |
| `too_low` | The offer is an insult. The price stays | `{price}` required |
| `tease` | One is enough, and a scene can do without. They bargained in English: he understood, holds his price and says what would lower it | `{price}` required |
| `call_back` | The player starts to walk away. Call them back with a lower price | `{price}` required |
| `agree` | Deal | `{price}` required |
| `unclear` | Not understood. Ask to say it again, kindly | |
| `nudge` | The player said something else. Bring them back to the business | |
| `npc_leaves` | The character has had enough and goes | |
| `bye` | The player walked away for good | |

### traps

```text
meant    string     the right word, as it is in a hint: "ಹಳ್ಳಿ"
heard    string     the near word: "ಹಲ್ಲಿ"
meaning  words map  of the heard word: "lizard"
prop     string     a key for the thing in the 3D street: "lizard". One English word, lower case
line     object     { text, meaning }: what the character says when they hear it. No price
```

A trap works only when the ear is sure. The heard word must be a real word. Keep it kind and safe: no body jokes, no insults, no caste, faith or politics.

## Numbers file

Prices are always multiples of 10. Every multiple of 10 from 10 to 500 is required, as people say it on the street, in native script, without the word for rupees.

```json
{ "lang": "kn-IN", "say": { "10": "ಹತ್ತು", "20": "ಇಪ್ಪತ್ತು", "150": "ನೂರ ಐವತ್ತು", "180": "ನೂರ ಎಂಬತ್ತು" }, "checked": "model" }
```

In a spoken `text`, `{price}` and `{offer}` become these words. In a `meaning`, they become digits: `180`. The spoken line itself holds the word for rupees when it needs one.

`english` is optional: each multiple of 10 from 10 to 500 in English, in the script of the language: `{ "150": "ಒನ್ ಫಿಫ್ಟಿ" }`. It becomes
`{offer}` in a `mixed` line. The voice reads it, so it is never in Latin letters. The screen shows "one fifty".

`also` is optional: other ways to say a price, `{ "150": ["एक सौ पचास"] }`. The game understands them and never says them.

## Tips file

One short sentence for each slip kind. `{word}` is optional and becomes the meant word in Roman letters. All nine kinds and all six errors are required.

```json
{
  "ui": "en-IN",
  "tips": {
    "retroflex": "Curl the tip of your tongue back and touch the roof of your mouth.",
    "length": "...", "double": "...", "aspiration": "...", "voicing": "...",
    "vowel": "...", "nasal": "...", "sibilant": "...", "other": "Listen once more, then say {word} slowly."
  },
  "letters": { "kn-IN": { "ಳ": "Curl your tongue tip back and flick it forward: it is an l from the middle of the mouth." } },
  "errors": {
    "busy": "...", "budget": "...", "audio": "...", "input": "...", "gone": "...", "server": "..."
  }
}
```

`letters` is optional: for a language of the street, a letter and how to make its sound. The game shows it in place of the tip of the kind when this letter was in the syllable that was meant and is not in the word that was heard.

The strict ear decides the kind of a slip when a player speaks. `trains` in a hint is only a help for the writer: when it says another kind, the ear is right. The kinds are explained in `crates/ear/README.md`.

`photo`, `words` and `unclear` are optional error texts for the photo of a sign. Without them the game shows them in English.

## Tone file

`content/tone/<lang>.json`: the words of respect, and of no respect. The game matches whole words in what the ear heard.

```json
{
  "lang": "kn-IN",
  "you": {
    "polite": [{ "native": "ನೀವು", "roman": "neevu", "en": "you, with respect" }],
    "rude": [{ "native": "ನೀನು", "roman": "neenu", "en": "you, as to a child", "level": 1 }],
    "note": "One line about the two words."
  },
  "polite": [{ "native": "ಅಣ್ಣ", "roman": "anna", "en": "elder brother" }],
  "sorry": [{ "native": "ಕ್ಷಮಿಸಿ", "roman": "kshamisi", "en": "sorry" }],
  "rude": [{ "native": "ಮೂರ್ಖ", "roman": "moorkha", "en": "fool", "level": 2 }],
  "scold": [{ "native": "ಮರ್ಯಾದೆ ಕೊಟ್ಟು ಮಾತಾಡಿ", "roman": "maryaade kottu maataadi", "en": "Speak with respect" }],
  "sources": ["..."]
}
```

- `scold` is optional: two or three short lines, no full stop, that the angry character says when the chat model has no good line. No bad word in it.
- `level` 1: no respect. He gets angry and holds the price. `level` 2: an insult. The price goes up one step too.
- The FIRST word of `you.polite`, `polite` and `sorry` is the one that the end card teaches and the player can say. Put the best one there.
- List each form that people say, because "neenu" does not find "neenu" inside a longer word. A phrase of two or three words is fine.
- `native` is in the script of the language, with no digits and no Latin letters. All three fields are needed.
- A file is left out when a list of polite or sorry words is empty, when a word is rude and polite, or when a rude word is in one of our own hint lines.
- Mild words only. No slur about caste, religion, region, gender, body or disability.

`content/tone/meanings.json`: `{ "note", "texts": { "<the en text, letter for letter>": { "hi-IN": "...", and the nine others } } }`. The meaning of
each word for a player whose app is not in English. Change an `en` in a tone file and `content/validate.mjs` asks for its line here.

## Gentle file

`content/gentle/<lang>.json`: Assamese, Urdu, Nepali, Konkani, Kashmiri, Sindhi, Sanskrit, Santali, Manipuri, Bodo, Maithili and
Dogri. Sarvam has no voice for them, so there is no character and no scene. The player says a word or a phrase, and the ear answers.
`content/validate.mjs` checks these files. The engine reads `lang`, `name`, `script`, `direction`, `font` and the `phrases`
(crates/engine/src/heard.rs). No player sees the pairs yet.

```text
lang, name       string   "ks-IN", "Kashmiri"
earOnly, gentle  boolean  always true. No voice can read the text out. A miss is told softly: "I am not sure", never "wrong"
script           string   the script that Saaras v4 wrote for the language in our test (lab/languages/REPORT.md)
direction        string   "rtl" for Urdu and Kashmiri, "ltr" for the others
font             string   a font that has the letters
otherScripts     array    scripts that people also use. The files do not use them
notes            array    what the ear does not judge, and what to look out for
pairs            array    8 to 12, with the fields of a pairs file, and
  sources        array    names from "sources" below; "tatoeba#123" is one sentence of Tatoeba
phrases          array    the same 10 ids, in the same order, in every file
  id, text, meaning
  roman          string   how the text is said, in small letters a to z: "yi kuutaah chhu?". No marks. A long a, i or u is doubled.
                          As many words as "text". It follows the sound and not the spelling, so it can differ from the Roman
                          line that the ear makes from the letters (crates/ear/src/roman.rs). A model drafted all of them, and
                          no native speaker has checked them. The last line of "notes" says how to read them
  line           string   "found": the source has this line. "respelled": the source has it in Roman or another spelling, and we
                          wrote it in this script. "built": we made the line from words that the sources have
  checked        string   "model", or "speaker" for a native speaker
  sources        array    where the line, its words or their reading come from
sources          object   name: { title, url, licence }
```

There is no `ear` field: nobody has asked the ear about these pairs yet. Do not promise a slip because of this file.
No native speaker has checked any of the 12 files.

## Full example of a scene

This shows the shape. The words are drafts by a model, and no native speaker has checked them. A real file has more hints and two or more lines for each move.

```json
{
  "id": "bengaluru-auto",
  "city": "bengaluru",
  "lang": "kn-IN",
  "kind": "bargain",
  "strings": {
    "en-IN": { "title": "The auto to Majestic", "place": "Outside the metro, Jayanagar", "goal": "Get to Majestic for a fair fare." },
    "hi-IN": { "title": "मैजेस्टिक की ऑटो", "place": "मेट्रो के बाहर, जयनगर", "goal": "सही किराए में मैजेस्टिक पहुँचो।" }
  },
  "npc": {
    "id": "manju",
    "name": "Manju",
    "role": { "en-IN": "auto driver", "hi-IN": "ऑटो ड्राइवर" },
    "voice": { "model": "bulbul:v4-flash", "speaker": "chetan_kn_conversation", "pace": 1.0 },
    "persona": "Manju has driven an auto in Bengaluru for twenty years. He is dry and quick, and he likes people who try to speak Kannada. He complains about traffic and petrol. He never shouts."
  },
  "money": { "outsider": 300, "fair": 180, "floor": 160 },
  "want": {
    "meaning": { "en-IN": "Majestic", "hi-IN": "मैजेस्टिक" },
    "words": ["ಮೆಜೆಸ್ಟಿಕ್", "ಮೆಜೆಸ್ಟಿಕ್‌ಗೆ", "Majestic"]
  },
  "hints": [
    {
      "id": "greet-1", "stage": "greet", "says": "greet", "level": 1,
      "text": "ನಮಸ್ಕಾರ ಅಣ್ಣ",
      "meaning": { "en-IN": "Hello, brother" },
      "trains": ["retroflex", "double"]
    },
    {
      "id": "want-2", "stage": "want", "says": "want", "level": 2,
      "text": "ಇಲ್ಲಿಂದ ಮೆಜೆಸ್ಟಿಕ್‌ಗೆ ಹೋಗ್ಬೇಕು",
      "meaning": { "en-IN": "I need to go to Majestic from here" },
      "trains": ["double", "length"]
    },
    {
      "id": "offer-1", "stage": "bargain", "says": "offer", "level": 1,
      "text": "{offer} ರೂಪಾಯಿ ಕೊಡ್ತೀನಿ",
      "meaning": { "en-IN": "I will give {offer} rupees" },
      "trains": ["length", "retroflex"]
    },
    {
      "id": "yes-1", "stage": "bargain", "says": "yes", "level": 1,
      "text": "ಸರಿ, ಹೋಗೋಣ",
      "meaning": { "en-IN": "Okay, let us go" },
      "trains": ["length", "retroflex"]
    }
  ],
  "lines": {
    "greet": [{ "text": "ನಮಸ್ಕಾರ, ಬನ್ನಿ ಬನ್ನಿ", "meaning": { "en-IN": "Hello, come, come" } }],
    "ask_want": [{ "text": "ಎಲ್ಲಿಗೆ ಹೋಗ್ಬೇಕು?", "meaning": { "en-IN": "Where do you need to go?" } }],
    "wrong_want": [{ "text": "ಆ ಕಡೆ ಹೋಗಲ್ಲ. ಎಲ್ಲಿಗೆ ಅಂತ ಸರಿಯಾಗಿ ಹೇಳಿ", "meaning": { "en-IN": "I do not go that way. Tell me properly where to" } }],
    "quote": [{ "text": "ಮೆಜೆಸ್ಟಿಕ್ಕಾ? {price} ರೂಪಾಯಿ ಆಗುತ್ತೆ", "meaning": { "en-IN": "Majestic? It will be {price} rupees" } }],
    "counter": [{ "text": "ಸರಿ, {price} ರೂಪಾಯಿ ಕೊಡಿ", "meaning": { "en-IN": "Fine, give {price} rupees" } }],
    "hold": [{ "text": "ಇಲ್ಲ, {price} ರೂಪಾಯಿಗಿಂತ ಕಡಿಮೆ ಆಗಲ್ಲ", "meaning": { "en-IN": "No, not less than {price} rupees" } }],
    "too_low": [{ "text": "ಅಷ್ಟಕ್ಕೆ ಪೆಟ್ರೋಲೂ ಬರಲ್ಲ! {price} ರೂಪಾಯಿ", "meaning": { "en-IN": "That does not even buy the petrol! {price} rupees" } }],
    "call_back": [{ "text": "ಅಯ್ಯೋ, ನಿಲ್ಲಿ! {price} ರೂಪಾಯಿಗೆ ಬನ್ನಿ", "meaning": { "en-IN": "Oh, wait! Come for {price} rupees" } }],
    "agree": [{ "text": "ಸರಿ, {price} ರೂಪಾಯಿ. ಕೂತ್ಕೊಳ್ಳಿ", "meaning": { "en-IN": "Okay, {price} rupees. Sit down" } }],
    "unclear": [{ "text": "ಏನಂದ್ರಿ? ಇನ್ನೊಂದ್ಸಲ ಹೇಳಿ", "meaning": { "en-IN": "What did you say? Say it once more" } }],
    "nudge": [{ "text": "ಅದೆಲ್ಲ ಆಮೇಲೆ. ಈಗ ಹೋಗೋಣ್ವಾ?", "meaning": { "en-IN": "All that later. Shall we go now?" } }],
    "npc_leaves": [{ "text": "ಆಗಲ್ಲ ಬಿಡಿ, ನಾನು ಹೊರಟೆ", "meaning": { "en-IN": "Leave it, I am going" } }],
    "bye": [{ "text": "ಸರಿ, ನಿಮ್ಮಿಷ್ಟ", "meaning": { "en-IN": "Okay, as you like" } }]
  },
  "traps": [
    {
      "meant": "ಹಳ್ಳಿ", "heard": "ಹಲ್ಲಿ",
      "meaning": { "en-IN": "lizard", "hi-IN": "छिपकली" },
      "prop": "lizard",
      "line": { "text": "ಹಲ್ಲಿನಾ? ಎಲ್ಲಿ ಹಲ್ಲಿ?!", "meaning": { "en-IN": "A lizard? Where is the lizard?!" } }
    }
  ],
  "keyterms": ["Majestic", "Jayanagar"]
}
```

## Another day

`days.json` holds rain, first customer, cricket, petrol queue and home. Each entry has an
`opening` and a `hint`, both keyed by language. The scene language gives the words to
say and the selected UI language gives their meaning. `trains` lists the sounds in
the hint. The home entry also lists questions about home and ways to say please in
`listen`. Only the Rust game changes the price.

The opening clips live in `web/public/days/<scene>/<day>.mp3`. Each was spoken by
Bulbul v4 Flash with that character's speaker and talk settings. Replace the clip
when the words or voice change. Other lines keep the usual sound links.

A missed or uncertain word comes back in a greeting or request when it fits.
`replay.json` supplies a question for other words, so practising a price or a
goodbye does not make an offer or end the ride. The server fills the slot from
known scene words only. The review sheets include the question and day lines.
