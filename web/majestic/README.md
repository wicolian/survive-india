# Street Stories

`/majestic/` opens on the next street that you have not finished. `/majestic/?scene=chennai-auto` opens one street, and `/majestic/?streets` shows the path of all 12. There are 10 spoken languages. The instructions are in English. All voices are computer voices, and native speakers have not checked the words yet.

![The path of 12 streets, with the stamps](../../docs/media/streets-path.webp)

## One street

One tap on "Talk to Selvam" asks for the microphone and starts everything. No other tap is needed.

1. **Two words.** You hear the word and the one that sounds almost like it. You do not speak yet.
2. **The line.** You say the word in its line. After three misses the lesson goes on and marks this step "With help".
3. **The first offer.** The driver names a price that is too high. You say a low offer.
4. **The second offer.** Only the meaning is on the card. The line comes after four seconds or one miss. Then he agrees.
5. **From memory.** You say the word again, and only its meaning is there.

The driver never talks while the microphone is open. After two silent turns he waits for you, and the microphone is closed. A tap on a film skips it.

## What counts as right

The game's own ear listens to each line ([`lesson.ts`](../src/majestic/lesson.ts), tests in [`lesson.test.ts`](../src/majestic/lesson.test.ts)).

- "Yes" needs the ear to hear the word of the lesson. An unclear answer is never "Yes" and never "wrong". The page asks again.
- The joke film plays after your turn only when the ear confirmed the other word. This can happen in Kannada and Bengali. In the other eight languages the ear is less sure, so the card says at most "That may have been mountain".
- For an offer the words of the price must be heard. The driver checks that he understood you, not how well you pronounce it.
- Tapping works without a microphone, in a quiet room, and when the voice budget of the day is used up. A tapped step says "You tapped it" and is never counted as spoken.

The stamps stay in this browser, under `majestic.v1.` and the name of the lesson. They hold no sound.

## Files

- [`main.ts`](../src/majestic/main.ts) is the whole flow. [`film.ts`](../src/majestic/film.ts) plays the films over a still picture, so a late or broken film never shows black and never stops the lesson.
- Only the films of the present street are loaded, and the first one of the next street.
- New films: `python3 web/scripts/street-clips.py <folder>` checks the prices and lines against [`bargain.json`](../src/majestic/bargain.json), copies the files and writes the checksums. To check them: `cd web/public/majestic && sha256sum -c ../../majestic/media.sha256`.
- `VITE_RECORDED_ONLY=1` builds a version that never asks for the microphone. It is for previews.
