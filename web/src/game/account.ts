import { lazy, type ComponentType } from "react";
import { account, newPlayId } from "../account/api";
import { takes } from "../takes";
import { keepDiary } from "./diary";
import { saves } from "./saves";
import type { Game } from "./store";

type Sheet = ComponentType<{ onClose: (saved: boolean) => void }>;

/** The sheet of the account pages. The glob is empty until that file is there, and then nothing is offered. */
const [load] = Object.values(import.meta.glob<{ default: Sheet }>("../account/SaveProgress.tsx"));
export const SaveSheet = load ? lazy(load) : null;

export function writeDiary(game: Game) {
  const addSlips: typeof account.addSlips = async (o) => {
    const words = await account.addSlips(o);
    // Now the account has the word, so it comes back on another day. Only then is its recording of use.
    for (const { lang, meant } of o.slips ?? []) {
      const slip = game.get().slips.find((s) => s.lang === lang && s.word.meant === meant && s.word.again);
      if (slip) void takes.slipped(slip);
    }
    return words;
  };
  keepDiary(game, { addPlay: account.addPlay, addSlips }, newPlayId, saves);
  let boarding = false;
  game.watch(() => {
    const now = game.get().mode === "boarding" && game.get().screen === "street";
    if (now && !boarding) takes.newRide();
    boarding = now;
  });
}

let asked = false;
/** Once in a visit, and only to a player whose plays are kept for a guest. */
export async function shouldAsk(): Promise<boolean> {
  if (asked || !SaveSheet) return false;
  const me = await account.me().catch(() => null);
  if (asked || me?.who !== "guest") return false;
  asked = true;
  return true;
}
