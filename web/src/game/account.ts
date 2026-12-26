import { lazy, type ComponentType } from "react";
import { account, newPlayId, passkeysWork } from "../account/api";
import { takes } from "../takes";
import { keepDiary } from "./diary";
import { saves } from "./saves";
import type { Game } from "./store";

type Offer = ComponentType<{ onClose: () => void; onSaved: () => void }>;

/** The offer to save the ride. The glob is empty until that file is there, and then nothing is offered. The same when the file does
 *  not come, for example after a new release: the fare and the way out are worth more than the offer. */
const [load] = Object.values(import.meta.glob<{ default: Offer }>("../account/SaveProgress.tsx"));
export const SaveOffer = load ? lazy(() => load().catch(() => ({ default: () => null }))) : null;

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

let answered = false;
/** The player saved, or said "Not now". The offer does not come back in this visit. */
export const saveAnswered = () => void (answered = true);
/** Only to a player whose plays are kept for a guest. The first write of a ride makes the guest, so that comes first. */
export async function offersSave(): Promise<boolean> {
  if (answered || !SaveOffer) return false;
  await saves.idle();
  const me = await account.me().catch(() => null);
  if (answered || me?.who !== "guest") return false;
  // This browser cannot save. It says so once.
  if (!passkeysWork()) answered = true;
  return true;
}
