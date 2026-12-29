# Street Stories

`/majestic/` opens on the next street that you have not finished. `/majestic/?scene=chennai-auto` opens one street, and `/majestic/?streets` shows the path of all 12. There are 10 spoken languages. The instructions are in English. All voices are computer voices, and native speakers have not checked the words yet.

![The path of 12 streets, with the stamps](../../docs/media/streets-path.webp)

## One street

One tap on "Talk to Selvam" asks for the microphone and starts everything. No other tap is needed.

1. **The line.** You hear it once and say it. The card names what one slip makes of it: "lizard" for "village". The joke film plays only after you made that slip. After three misses the lesson goes on and marks this step "With help".
2. **The first offer.** The driver names a price that is too high. You say a low offer.
3. **The second offer.** Only the meaning is on the card. The line comes after four seconds or one miss. Then he agrees.
4. **From memory.** You say the word again, and only its meaning is there.

The driver never talks while the microphone is open. After two silent turns he waits for you, and the microphone is closed. A tap on a film skips it.

## What counts as right

The game's own ear listens to each line ([`lesson.ts`](../src/majestic/lesson.ts), tests in [`lesson.test.ts`](../src/majestic/lesson.test.ts)).

- "Yes" needs the ear to hear the word of the lesson. An unclear answer is never "Yes" and never "wrong". The page asks again.
- The joke film plays after your turn only when the ear confirmed the other word. This can happen in Kannada and Bengali. In the other eight languages the ear is less sure, so the card says at most "That may have been mountain".
- For an offer the whole price must be right. The server reads the number that you said, so "two hundred twenty" is never two hundred. Other words do not matter, and neither does how well you pronounce them.
- A street pays for at most 14 listens, and one line for 3. Then the driver helps, or you tap. Silence, a knock and a line that began before the microphone are not sent. When the budget is used up, the microphone closes at once.
- Leave for a moment, lock the phone or close the lesson, and everything stops: the recording, what was on its way, and the sound. When you come back, he waits for a tap on "Go on" and takes up the same step.
- The stamp counts what you said. A line that you saw before you said it from memory is "With help".
- In the last step one word is said alone. There the listen to the whole clip is enough, also in an everyday spelling (`remembered` in [`lesson.ts`](../src/majestic/lesson.ts)). It is a test of memory and not of the sound.
- Kochi teaches "oraaL", one person, because people run "oru aaL" together.
- Who taps hears both words first, to have something to choose from.
- Tapping works without a microphone, in a quiet room, and when the voice budget of the day is used up. A tapped step says "You tapped it" and is never counted as spoken.

## Respect

An insult, in his language or in English, makes the driver angry on any speaking step. Our lists find the common ones. When a line is not the line of the step and no list has a word of it, Sarvam 105B reads it ([`lesson.rs`](../../crates/engine/src/lesson.rs), test in [`respect.rs`](../../crates/edge/tests/respect.rs)). The fare goes up by 10 rupees, and he waits. "Sorry, brother" in his language brings it back, and the lesson goes on at the same step. A rough try is enough here, and so is the English word. A second insult before a sorry ends the ride, also one inside the sorry. The street then starts again by itself, once.

The page sends `lesson=1` to [`/v1/ear`](../../docs/ear/api.md). Without that field the ear hides nothing and says nothing about respect, so other users of the API see no change.

The word lists stay on the server. It answers with the meaning of a mild word, such as "donkey", or with "beep" for a strong one, and never with the word. One listen decides, with no second one, so a word that sounds like a word of the lesson never counts. No line that the lessons or the rides give the player is on the lists, and a test checks it. Native speakers have not checked the lists.

The stamps stay in this browser, under `majestic.v1.` and the name of the lesson. They hold no sound.

## Files

- [`main.ts`](../src/majestic/main.ts) is the whole flow. [`listen.ts`](../src/majestic/listen.ts) is one try of the player: the recording, what goes to the ear, and the limits. [`film.ts`](../src/majestic/film.ts) plays the films over a still picture, so a late or broken film never shows black and never stops the lesson.
- Only the films of the present street are loaded, and the first one of the next street. The three films with "thief", "donkey" and "fool" load when the player starts to speak. With data saving on, or on a 2G or 3G net, they do not load, and the film with the beep plays.
- New films: `python3 web/scripts/street-clips.py <folder>` checks the prices and lines against [`bargain.json`](../src/majestic/bargain.json), copies the files and writes the checksums. To check them: `cd web/public/majestic && sha256sum -c ../../majestic/media.sha256`.
- `VITE_RECORDED_ONLY=1` builds a version that never asks for the microphone. It is for previews.
