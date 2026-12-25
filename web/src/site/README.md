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
(24 painted tiles that you can count instead); a "trusted by" row (the lab report with its limits instead).

**References.** Mobbin refused the connection on 25 Dec, so no screen was copied from it. Patterns we know and use: the self-playing first
lesson of Duolingo, the live request box of the Stripe docs, the passkey sheet of iOS. Our own game screens come first.

**Built with** `vite.ts` (a plugin): shared head and footer, docs from `docs/ear`, numbers from `lab`. No word of the docs and no number is typed twice.

## The hero and the game (`literal/`)

You say one line to a driver. Speech to text writes the right word. The street hears the other one, and that thing falls on the auto.

- **`hero.ts`**: the line, the mic, "Say it right" and "Say it wrong", the result. The first run plays by itself, without sound, when the
  picture is on the screen. It waits at most 4 seconds for the 3D street, then a drawing takes the place of the 3D thing until the 3D one lands.
- **A recording is always named as one.** The two buttons play a computer voice, and the street uses the answer that the ear gave for that
  same clip (`lines.json`, made by `scripts/literal.py`). They send no request and cost nothing.
- **When live voice is closed** (`GET /v1/open`, or a refused `/v1/ear`), the mic plays the recording, and one line says "resting until" or
  "used up". The visitor is never blamed.
- **`game.ts`**: "Can you fool the transcript?" Three pairs of recordings with the same text. Its voices and letters load after the first scroll.
- **`clip.ts`**: a 720 x 1280 clip of 6 to 8 seconds, made in the browser. Nothing is uploaded. The player's own voice goes in only after a yes.
- **Gentle languages** (all but Kannada and Bengali) say "It sounded like", never "wrong".
