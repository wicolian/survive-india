# The site: direction

**Who.** A judge or a newcomer to an Indian city. A phone or a laptop, about two minutes, perhaps no microphone and no wish to talk yet.
**Job.** Understand in 5 seconds, feel it in one tap, play in one more. A developer: get from "what is this" to a first report.
**Done when.** They heard a learner say "lizard", saw speech-to-text write "village", saw the lizard walk in, and pressed Play now.
**Next.** After the lizard: Play now. After the docs: a key. After a ride: save my progress.

**World.** Dusk on the game's own street: asphalt, sodium light, auto yellow and green, hand-painted boards, a fare meter, jasmine paper.
**Signature.** The street answers. The hero is a real picture of the game's street, and the thing that was really said appears in it.
**Type.** Anek, the game's script family, also for Latin headlines. Running text stays on the system font, as in the game.
**One yellow button** on each screen: the thing to do now.

**We reject three defaults:** a row of feature cards with icons (three stops of one real ride instead); a big-number strip
(one plain sentence with its limit instead); a "trusted by" row (the lab report instead).

**Short.** On a phone the page is about 5,000 px and 500 words. Each part shows something or lets you do something. What only explains is in
[`docs/street.md`](../../../docs/street.md). A new part takes the place of an old one.

**References.** From Mobbin (26 Dec): Blinkit "Sorry! Didn't hear that", Brainly "Didn't catch that" and ElevenLabs "Voice verification
failed" for a check that did not work; CapWords, one word once more in amber, for the question. Patterns we know and use: the self-playing first
lesson of Duolingo, the live request box of the Stripe docs, the passkey sheet of iOS. Our own game screens come first.

**Built with** `vite.ts` (a plugin): shared head and footer, docs from `docs/ear`, numbers from `lab`. No word of the docs and no number is typed twice.

## The front page in Hindi (`/hi/`)

There is one layout: `index.html`. `hi/index.html` only says "the front page in Hindi", and the build puts Hindi words into the same layout.

- **Words of the page, the header and the footer:** `make/hi.json`. The key is the English text. `<1>...</1>` is a link or a bold part in it,
  and `<2/>` is a part that keeps its own words, for example a number. The order can change, but every number must be there.
- **Words that a script writes** (hero, game, clip): `literal/words.ts`, English and Hindi next to each other.
- **The meaning of each line, the tip and the driver's answer:** `literal/hi.json`.
- **You changed an English text?** The build stops until `make/hi.json` has the new text as a key. `node src/site/make/check.mjs` prints every
  text that is missing, and every key that is not on the page any more.
- `lang` or `translate="no"` on an element keeps its words as they are: the lines to practise.
- A link to the game gets `?ui=hi-IN`. The game uses it only when the player has not picked a language, and does not save it.
- Nobody is sent to `/hi/` by the language of the browser. The link in the header is the only way.
- The Hindi comes from a model and from `content/`. No native speaker has checked it.

## The hero and the game (`literal/`)

You say one line to a driver. Speech to text writes the right word. The street hears the other one, and that thing falls on the auto.

- **What this is and for whom** (`.hero-lead`) stands over the street and never goes away. The headline makes room for the two tiles when the thing
  lands. On a low screen the street keeps 15.5rem, and the links under the mic go below the fold.
- **`hero.ts`**: the line, the mic, "Say it right" and "Say it wrong", the result. The first run plays by itself, without sound, when the
  picture is on the screen. It waits at most 4 seconds for the 3D street, then a drawing takes the place of the 3D thing until the 3D one lands.
- **A recording is always named as one.** The two buttons play a computer voice, and the street uses the answer that the ear gave for that
  same clip (`lines.json`, made by `scripts/literal.py`). They send no request and cost nothing.
- **A check that did not work is never a result.** No answer, no network or no money left: the hero says "I could not check your voice."
  No thing falls and nothing is red. "Try again" sends the same recording once more. The example plays only after a tap on it. We wait 20 s:
  an answer took 1.6 to 4.6 s in three live calls, and a clip of 4 s needs 10 s to go up at 100 kbit/s. After 4 s a line says that we still listen.
- **Another line, or another language:** "That was not this line", and no word gets the blame. The rule and its limit are the ride's
  (`ear/other-line.ts`; its test replays 240 lines of real people).
- **A word that only sounded wrong alone** (`proof: "alone"`) is a question, as in the ride. The thing falls and the driver says his line, in
  amber, and the mic asks for that one word. The second listen decides (`ear/doubt.ts`): the same slip makes it red, the right word takes the thing away.
- **Not sure, and why:** when the listens to the word wrote both words, the hero counts them ("3 of 5 listens wrote haLLi, 2 wrote halli"),
  from `listens` of that one answer.
- **One player at a time** (`one-player.ts`): a film, a clip or the ride in its frame pauses the others.
- **`game.ts`**: "Can you fool the transcript?" Three pairs of recordings with the same text. Its voices and letters load after the first scroll.
- **`clip.ts`**: a 720 x 1280 clip of 6 to 8 seconds, made in the browser. Nothing is uploaded. The player's own voice goes in only after a yes.
- **A city board** at the end of the page (`landing.ts`) brings its line into the hero. `?line=` does the same from an address.
- **Gentle languages** (all but Kannada and Bengali) say "It sounded like", never "wrong".

## Your own sentence (`literal/own.ts`)

Right after the hero: "What do you need to say?" The visitor says a sentence in a language they know (`/v1/say`), gets the line for the street,
hears it, says it, and the ear answers for each word (`/v1/ear`). It is `screens/Say.tsx` without React. The recorder loads on the first tap.

- **The mic keeps its place** in every state, and what comes back grows under it.
- **The Hindi to Kannada example is kept** and says so. It goes when the visitor speaks, and it comes back when no line came.
- **Red only in a proven language** (`literal/tone.ts`): Kannada and Bengali. In the others a word "sounded like" another one. A word in doubt is asked for
  once more, alone, and never a third time (`ear/doubt.ts`).
- **One part talks or listens at a time** (`literal/floor.ts`): hero, own sentence, the game and the film of the call. Who starts takes the floor.
- **Rest** (`literal/rest.ts`) is one state for the hero and this part. The example still plays, and a key of your own is the way on.
- **No mic:** a sound file of the visitor takes the same way.
- **References.** Mobbin (26 Dec): Cartesia, a mic in a panel with the language as one quiet choice over it; Apple Translate, two boxes, yours and theirs,
  each with its sound; Descript, a live try with one small menu. For the short page: Duolingo, one plain sentence of what it is and a row of
  languages; Hinge, a mic with "Play sample answer".
