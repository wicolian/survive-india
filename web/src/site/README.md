# The site: direction

**Who.** A judge or a newcomer to an Indian city. A phone or a laptop, about two minutes, perhaps no microphone and no wish to talk yet.
**Job.** Say one line to a driver, or hear an example if speaking is inconvenient.
**Done when.** The visitor knows which sound the driver heard and can hear the correction.
**Next.** Repeat the line or practise a sentence of their own.

**World.** A Bengaluru street at dusk, with hand-painted boards, a fare meter and a yellow auto.
**Signature.** The street answers. Only what the driver says stands on the picture, as a film subtitle. A thing appears only after a request.
**Type.** Anek for native scripts and headings, system type for running text.
**Colour.** Yellow marks the main action. The page follows the phone's colour scheme.

The first screen holds the name, a language selector, what you get, who it is for, the street, the phrase, a mic with its words and a quiet example.
Below it are Manju's call, the visitor's own sentence, the ride, a listening test and the measured limits of the check.
Keep the page at rest under 300 words and 3,600 px on a 390 px phone.

**Built with** `vite.ts` (a plugin): shared head and footer, docs from `docs/ear`, numbers from `lab`. No word of the docs and no number is typed twice.

## The front page in Hindi (`/hi/`)

There is one layout: `index.html`. `hi/index.html` only says "the front page in Hindi", and the build puts Hindi words into the same layout.

- **Words of the page, the header and the footer:** `make/hi.json`. The key is the English text. `<1>...</1>` is a link or a bold part in it,
  and `<2/>` is a part that keeps its own words, for example a number. The order can change, but every number must be there.
- **Words that a script writes** (hero, game, clip): `literal/words.ts`, English and Hindi next to each other.
- **The meaning of each line, the tip for its sound and the driver's answer:** `literal/hi.json`.
- **You changed an English text?** The build stops until `make/hi.json` has the new text as a key. `node src/site/make/check.mjs` prints every
  text that is missing, and every key that is not on the page any more.
- `lang` or `translate="no"` on an element keeps its words as they are: the lines to practise.
- A link to the game gets `?ui=hi-IN`. The game uses it only when the player has not picked a language, and does not save it.
- Nobody is sent to `/hi/` by the language of the browser. The footer links the two pages.
- The Hindi comes from a model and from `content/`. No native speaker has checked it.

## The hero and the game (`literal/`)

- **`hero.ts`** shows one phrase and the mic. The street can load behind the still picture without playing the example.
  One short line names the sound beside its word (`sound` in `lines.json`). One short result replaces the phrase. After a slip it has
  the same line, both words to hear and one button to try again. The clip and the cost are under "More".
- **`language.ts`** opens the same keyboard accessible list for both tools. The lesson list includes two different Kannada phrases.
- **A recording is always named as one.** "Hear it" plays the right line in a computer voice and leaves the mic ready. Then "Hear the mistake"
  stands beside it: the same line with one wrong word, and its stored result from `lines.json`. Neither sends a voice request.
- **The contrast.** After the first right line of a visit (once for each line) the recorded slip plays by itself, at most 2.5 s after
  the driver's answer began, and its thing lands. Both words and a label (`how` in `lines.json`) stay on the picture. A tap on any button
  ends it. Without sound the words and the picture still come. `cry` is the end of the driver's first word in his recorded reply, in seconds.
- **A check that did not work is never a result.** No answer, no network or no money left: the hero says "I could not check your voice."
  No thing falls and nothing is red. "Try again" sends the same recording once more. The example never plays by itself then. We wait 20 s:
  an answer took 1.6 to 4.6 s in three live calls, and a clip of 4 s needs 10 s to go up at 100 kbit/s. After 4 s a line says that we still listen.
- **Another line, or another language:** "That was not this line", and no word gets the blame. The rule and its limit are the ride's
  (`ear/other-line.ts`; its test replays 240 lines of real people).
- **A word that only sounded wrong alone** (`proof: "alone"`) is a question, as in the ride. The thing falls and the driver says his line, and the mic asks for that one word. The second listen decides (`ear/doubt.ts`): the same slip confirms it, the right word takes the thing away.
- **Not sure, and why:** when the listens to the word wrote both words, the hero counts them ("3 of 5 listens wrote haLLi, 2 wrote halli"),
  from `listens` of that one answer.
- **One player at a time** (`floor.ts`) lets a new voice interrupt the previous one.
- **`game.ts`**: Three pairs of recordings with the same text. The recordings load when the test opens.
- **`clip.ts`**: a 720 x 1280 clip of 6 to 8 seconds, made in the browser. Nothing is uploaded. The player's own voice goes in only after a yes.
- **Deep links** with `?line=` still choose the initial lesson.
- **Gentle languages** (all but Kannada and Bengali) say "It sounded like", never "wrong".

## Your own sentence (`literal/own.ts`)

Right after the hero: "Say your own sentence". The visitor says a sentence in a language they know (`/v1/say`), gets the line for the street,
hears it, says it, and the ear answers for each word (`/v1/ear`). It is `screens/Say.tsx` without React. The recorder loads on the first tap.

- **The mic keeps its place** in every state, and what comes back grows under it.
- **The Hindi to Kannada example is kept** and says so. It goes when the visitor speaks, and it comes back when no line came.
- **Red only in a proven language** (`literal/tone.ts`): Kannada and Bengali. In the others a word "sounded like" another one. A word in doubt is asked for
  once more, alone, and never a third time (`ear/doubt.ts`).
- **One part talks or listens at a time** (`literal/floor.ts`): hero, own sentence, the game and the film of the call. Who starts takes the floor.
- **Rest** (`literal/rest.ts`) is one state for the hero and this part. The example still plays, and a key of your own is the way on.
- **No mic:** a sound file of the visitor takes the same way.
