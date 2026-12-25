import { firstRed, type Game } from "../game/store";
import type { Step } from "./tape";

/** The hands of the learner: one move each time the game waits for the player. */
export function play(game: Game, next: () => Step | undefined, pause: (ms: number) => Promise<void>) {
  async function move(still: () => boolean) {
    const s = game.get();
    if (s.screen !== "street" || s.mic !== "off") return;
    if (s.mode === "yours") {
      const step = next();
      if (step?.kind !== "turn") return;
      for (const _ of s.turn?.say ?? []) if (s.turn?.say[game.get().hint]?.id !== step.line) game.nextHint();
      await pause(250);
      if (still()) game.talk();
    } else if (s.mode === "review" && s.ear) {
      if (firstRed(s.ear.report.words) < 0) {
        await pause(1000);
        if (still()) game.carryOn();
        return;
      }
      await pause(600);
      for (const what of ["yours", "right"] as const) {
        if (still()) await game.listenTo(what);
        await pause(250);
      }
      if (still()) game.talk();
    }
  }

  let last = "";
  let moveId = 0;
  game.watch(() => {
    const { screen, mode, mic, turn, ear } = game.get();
    const key = [screen, mode, mic, turn?.turn, ear?.fixed.length, ear?.open, ear?.report.words[ear.open]?.verdict].join();
    if (key === last) return;
    last = key;
    // After this update has been drawn and the flow that caused it has ended.
    const id = ++moveId;
    setTimeout(() => { if (id === moveId) void move(() => id === moveId); }, 0);
  });
}
