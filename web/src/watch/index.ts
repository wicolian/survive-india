import { createSpeaker } from "../audio/speaker";
import { openGame } from "../game/live";
import type { Game } from "../game/store";
import type { Transport } from "../net/transport";
import type { Watch } from "./context";
import { play } from "./hands";
import { createDeck, type Tape } from "./tape";
import ride from "./ride.json";

/** `/play/?watch=1`: the real screens and the real game, with a recorded learner in the place of the player. */
export function openWatch(real: Transport): { game: Game; watch: Watch } {
  const tape = ride as unknown as Tape;
  const speaker = createSpeaker();
  const deck = createDeck(tape, real, speaker);
  // What the learner fixes here is not the viewer's, so nothing is saved.
  const game = openGame(deck.net, tape.ui, { recorder: deck.recorder, speaker, save: () => {}, load: () => null });

  // No question about a voice: there is nobody to ask.
  game.forgetVoice();

  play(game, deck.next, (ms) => new Promise((r) => setTimeout(r, ms)));

  return {
    game,
    watch: {
      check: deck.check,
      live: deck.live,
      play() {
        speaker.unlock();
        game.board();
      },
    },
  };
}
