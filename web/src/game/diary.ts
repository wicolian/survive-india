import type { Play, Slip } from "../account/api";
import type { EarWord, Lang } from "../contract";
import { canMishear } from "../ear/doubt";
import { createSaves, type Saves } from "./saves";
import type { Game } from "./store";

/** The part of the account that the game writes to. A guest is made on the first line, so nothing is asked. */
export interface Diary {
  addPlay(play: Play): Promise<unknown>;
  addSlips(o: { slips?: Slip[]; right?: Pick<Slip, "lang" | "meant">[] }): Promise<unknown>;
}

/** Writes each finished play, and each word that the player chose to practise. A red word that the player passed by is
 *  not written: the ear can be wrong, and then it is not the player's word. Where the ear can mishear one word, it is written only when
 *  a try passed: one that never passes can be the ear. A computer voice is not the player: its words are not written, and a ride
 *  in which it spoke is not a play of the player. The game never waits for this: see saves.ts. */
export function keepDiary(game: Game, diary: Diary, newId: () => string, { write, newRide }: Saves = createSaves()) {
  let was = game.get();
  /** The slips of this ride that the account has already. */
  let told: string[] = [];
  game.watch(() => {
    const now = game.get();
    const { ear, turn, scene } = now;
    if (now.mode === "boarding" && was.mode !== "boarding") {
      told = [];
      newRide();
    }
    if (turn && scene) {
      if (now.screen === "receipt" && was.screen !== "receipt" && !now.computer) {
        const { fair, outsider, paid } = turn.money;
        // Made once: the server knows a play that comes twice by its id.
        const play: Play = {
          id: newId(), city: scene.city, scene: scene.id, won: turn.stage === "won", fair, outsider,
          local: Math.round(turn.local), ...(paid ? { paid } : {}),
        };
        write(() => diary.addPlay(play));
      }
      const before = was.ear;
      if (ear && before && ear.tries > before.tries && before.clip === ear.clip) {
        const open = before.report.words[before.open];
        const soft = canMishear(ear.report);
        // After such a try the tiles have no slip. The ride still has it.
        const word = soft ? was.slips.find((s) => s.word.meant === open?.meant)?.word : open;
        const { lang } = ear.report;
        const fixed = ear.fixed.length > before.fixed.length && !ear.takes[before.open]?.computer;
        const first = !ear.clip.computer && (soft ? fixed : before.tries === 0);
        if (word?.verdict === "slip" && (first || fixed)) {
          const { meant } = word;
          const mine = asSlip(word, lang);
          if (first) told.push(meant);
          // One line for the slip, on the first try, or on the one that passed. A good try counts for the word as well.
          write(() => diary.addSlips({ ...(first && { slips: [mine] }), ...(fixed && { right: [{ lang, meant }] }) }), [{ lang, meant }]);
        }
      }
      // The word was right in a new sentence. A word that only sounded wrong alone was no slip, so it has no line of its own.
      if (now.fresh?.end === "right" && "before" in now.fresh.slip && was.fresh?.end !== "right") {
        const { word, lang } = now.fresh.slip;
        const slipped = now.slips.some((s) => s.word.meant === word.meant) && !told.includes(word.meant);
        const { meant } = word;
        write(() => diary.addSlips({ ...(slipped && { slips: [asSlip(word, lang)] }), right: [{ lang, meant }] }), [{ lang, meant }]);
      }
    }
    was = now;
  });
}

export function asSlip({ meant, heard, meantRoman, heardRoman, slip }: EarWord, lang: Lang): Slip {
  const { kind, meantMeaning, heardMeaning } = slip ?? {};
  return { lang, meant, heard, meantRoman, heardRoman, ...(kind && { kind }), ...(meantMeaning && { meantMeaning }), ...(heardMeaning && { heardMeaning }) };
}
