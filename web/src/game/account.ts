import { lazy, type ComponentType } from "react";
import { account, newPlayId } from "../account/api";
import { keepDiary } from "./diary";
import type { Game } from "./store";

type Sheet = ComponentType<{ onClose: (saved: boolean) => void }>;

/** The sheet of the account pages. The glob is empty until that file is there, and then nothing is offered. */
const [load] = Object.values(import.meta.glob<{ default: Sheet }>("../account/SaveProgress.tsx"));
export const SaveSheet = load ? lazy(load) : null;

export const writeDiary = (game: Game) => keepDiary(game, account, newPlayId);

let asked = false;
/** Once in a visit, and only to a player whose plays are kept for a guest. */
export async function shouldAsk(): Promise<boolean> {
  if (asked || !SaveSheet) return false;
  const me = await account.me().catch(() => null);
  if (asked || me?.who !== "guest") return false;
  asked = true;
  return true;
}
