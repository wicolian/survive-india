# Content

What the street says, and the near words that the ear listens for.

| Path | What it is |
|---|---|
| `scenes/` | One file for each street character. The shape is in `SCHEMA.md` |
| `pairs/<lang>.json` | Pairs of real words that differ by one sound, with a short street line for each word |
| `again/<lang>.json`, `again/meanings.json` | A new sentence of 3 to 5 words for each word that can slip on a ride. The player says it after the ride. A model wrote them, and no native speaker has checked them |
| `tools/draft/<lang>.txt` | The words before the check. A row that failed stays here and does not reach `pairs/` |
| `tools/check-pairs.mjs` | The check. `sh content/tools/run.sh kn-IN` |
| `numbers/<lang>.json` | Every price from 10 to 500 in words. The voice never gets digits |
| `tips/<ui>.json` | How to make each sound, and the error texts, in one player language |
| `tools/draft/scenes/`, `tools/draft/ui/` | The scenes as short text files, and the meanings in each player language. `node content/tools/build.mjs` makes `scenes/` and `numbers/` from them |
| `tools/ask-ear.mjs`, `tools/ear.json` | Asks the ear which near words it can call a slip, and its answers for the scenes |
| `review/<lang>.md`, `tools/review.mjs` | One page for a native speaker: 20 lines, each with its meaning and an empty "ok / fix" column. The tool does not write over a sheet that somebody has filled in |
| `validate.mjs` | Shape, script, placeholders, trap words, slips that the ear can catch, and number words for each price a scene can speak. `node content/validate.mjs` |

## No native speaker has checked these files yet

An AI model wrote the words, the meanings and the lines. The machines below checked them. That finds many mistakes, not all. `"checked": "model"` in a file means exactly this. If you speak one of the languages and a word is wrong, open an issue.

## How a pair is made

1. A model (Claude) drafts two common words, their meanings, and one line for each word.
2. Code splits both words into sounds. It keeps the pair only when one sound differs, and it names the kind of slip. Letters that are written apart but spoken alike do not count (`ि` and `ी` in Marathi and Gujarati, `শ` and `স` in Bengali).
   One more shape counts as one difference: `ಹಾಲು` (milk) and `ಹಲ್ಲು` (tooth), where the length moves from the vowel to the consonant.
3. The line must hold the exact word.

## How a pair is checked

| Check | Who answers | What it sees |
|---|---|---|
| The word alone, into English | Sarvam Translate | The word, with no meaning given |
| The line, into English | Sarvam Translate | The line only |
| Our English meaning, back into the language | Sarvam Translate | The meaning only |
| A dictionary question: is this spelling real, what does it mean, how common is it | sarvam-105b | The word only, among other words. The near word can be in the same list. It never sees our meaning |

Then plain code compares the English that came back with our meaning. A pair stays only when, for both words:

- the dictionary answer holds our meaning, and the word is not rare and not a swear word, and
- at least one of the three translations holds our meaning.

The compare step uses the main word of our meaning, and extra words that the draft lists after `~` (for example `meal ~food lunch`). The drafter chose those extra words after a look at failed rows, so the check is not blind to the drafter.

After that, the strict ear itself (`crates/ear`) compares both words. A pair that it hears as the same word is taken out, because the drill could never tell the player apart.

## Which slips the ear can catch

The ear is strict about blame. It says "slip" only for a change that a learner makes: one feature of one sound. So `ಹಳ್ಳಿ` as `ಹಲ್ಲಿ` is a slip, and `জল` as `ফল` is not: that is another word. `node content/tools/ask-ear.mjs` plays each pair to the ear (`crates/ear`, no network) and writes the answer:

- `"ear": true` in `pairs/`: the ear can say "you said b" when b was said for a, and the other way round. The kind of slip is the ear's too.
- `"ear": false`: a word card, or a joke that a character can make. Never show it as "you said".

367 of 533 pairs are `true`. The test is the best case: every close listen writes the near word. It does not say how often speech-to-text hears the slip in a real voice; `lab/bench` measures that.

`tools/ear.json` holds the same answer for each slip of a scene, in the lines of that scene. `validate.mjs` fails when the first slip of a scene is one that the ear cannot catch, and when a scene has fewer than 3 that it can. Run `ask-ear.mjs` again after a change in the ear, in a scene, or in a pair file (`--check` only looks).

About 30 pairs come from words that a machine mixed up in real recordings of people (`lab/human/mined-pairs`). Most mined pairs were grammar forms or two spellings of one word, so we picked the real ones by hand and wrote our own lines for them.

## Scenes and player languages

- The model wrote the scenes in the local language and in English. `tools/check-scene.mjs` asks `sarvam-105b` what each line means without our English, and we compared the two by eye.
- Fares and prices are our estimates of a normal day. They are not official fares.
- `tools/translate-ui.mjs` asks `sarvam-105b` for the meanings in another player language. The model then read all of them and corrected many by hand: about one line in three. For the two market scenes in Bengaluru, Claude wrote the meanings itself. No native speaker has read any of them.
- `tools/draft/glossary.json` gives the model the place names and the difficult words, so that "Majestic" stays a place and does not become a wish. `node content/tools/translate-ui.mjs ml-IN` makes the meanings for one language.
- A player can pick any language that the app has a text file for (`web/src/i18n`). Every scene must have all its meanings in each of those languages, and each of them must have its tips. `validate.mjs` reads the list from the app and fails when a line, a scene or a tip is missing, so no player falls back to English.

## The second look, and what nobody has checked

`tools/check-ui.mjs` gives `sarvam-105b` our texts one more time and asks it only to find faults. It covers the tips and error texts, the meanings of the two market scenes, the slip lines that Claude wrote again or new, and the lines of Malayalam, Gujarati, Punjabi and Odia that Claude corrected by hand. We mixed 16 real old mistakes into four of the languages. It found 14 of them, so it misses some. It also says "fault" for about half of the good lines, so Claude read each claim and took only the real ones: about 40 lines changed.

Not checked by a second model:

- the lines that changed after the second look (they are few, and each one was read again by Claude only),
- in Hindi, Tamil, Telugu, Kannada, Bengali and Marathi, the other lines that Claude corrected by hand in the ten auto and taxi scenes.

Not checked by any person: everything. `review/<lang>.md` is a short sheet for a native speaker.

## What we learned about the check

- `sarvam-105b` said "real word" to a Kannada word that we made up. So "real" alone proves nothing. The meaning must match.
- With thinking on, `sarvam-105b` often used all its tokens and gave no answer. The check runs with `reasoning_effort: "none"`.
- A model as the judge was worse than plain code. It said that "There's a murder in that movie" does not show "murder".

Every API answer is kept in `content/cache/` (not in git), so a second run costs nothing.
