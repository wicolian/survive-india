import type { Play, Slip } from "../account/api";
import { canMishear } from "../ear/doubt";
import type { Game } from "./store";

/** The part of the account that the game writes to. A guest is made on the first line, so nothing is asked. */
export interface Diary {
  addPlay(play: Play): Promise<unknown>;
  addSlips(o: { slips?: Slip[]; right?: Pick<Slip, "lang" | "meant">[] }): Promise<unknown>;
}

/** Writes each finished play, and each word that the player chose to practise. A red word that the player passed by is
 *  not written: the ear can be wrong, and then it is not the player's word. Where the ear can mishear one word, it is written only when
 *  a try passed: one that never passes can be the ear. The game never waits for this, and a
 *  server without accounts only means that nothing is kept. */
export function keepDiary(game: Game, diary: Diary, newId: () => string) {
  let off = false;
  const write = (work: Promise<unknown>) => void work.catch(() => (off = true));
  let was = game.get();
  game.watch(() => {
    const now = game.get();
    const { ear, turn, scene } = now;
    if (!off && turn && scene) {
      if (now.screen === "receipt" && was.screen !== "receipt") {
        const { fair, outsider, paid } = turn.money;
        write(
          diary.addPlay({
            id: newId(), city: scene.city, scene: scene.id, won: turn.stage === "won", fair, outsider,
            local: Math.round(turn.local), ...(paid ? { paid } : {}),
          }),
        );
      }
      const before = was.ear;
      if (ear && before && ear.tries > before.tries && before.clip === ear.clip) {
        const open = before.report.words[before.open];
        const soft = canMishear(ear.report);
        // After such a try the tiles have no slip. The ride still has it.
        const word = soft ? was.slips.find((s) => s.word.meant === open?.meant)?.word : open;
        const { lang } = ear.report;
        const fixed = ear.fixed.length > before.fixed.length;
        const first = soft ? fixed : before.tries === 0;
        if (word?.verdict === "slip" && (first || fixed)) {
          const { meant, heard, meantRoman, heardRoman, slip } = word;
          const { kind, meantMeaning, heardMeaning } = slip ?? {};
          const mine = { lang, meant, heard, meantRoman, heardRoman, ...(kind && { kind }), ...(meantMeaning && { meantMeaning }), ...(heardMeaning && { heardMeaning }) };
          // One line for the slip, on the first try, or on the one that passed. A good try counts for the word as well.
          write(diary.addSlips({ ...(first && { slips: [mine] }), ...(fixed && { right: [{ lang, meant }] }) }));
        }
      }
    }
    was = now;
  });
}
