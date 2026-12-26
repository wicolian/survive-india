import { useEffect, useState } from "react";
import type { StreetOpen } from "../contract";
import { useGame } from "../game/live";
import type { Transport } from "../net/transport";
import { useNewPayer, useOwnKey } from "../parts/OwnKey";

/** Live voice is at a limit. `full` is missing when the reason is not known. */
export type Resting = Pick<StreetOpen, "full" | "retryAfter">;

/** One question for all the parts of a page, and a new one when the person comes back later. */
let asked: { at: number; room: Promise<StreetOpen | null> } | undefined;
const room = (net: Transport) => {
  if (!asked || Date.now() - asked.at > 30_000) asked = { at: Date.now(), room: net.open().catch(() => null) };
  return asked.room;
};

/** Is there live voice today? Asked when the page opens, so that nobody speaks first and is refused after. */
export function useRest() {
  const { game } = useGame();
  const [rest, setRest] = useState<Resting | null>(null);
  // An own key opens the live voice at once.
  const own = useOwnKey();
  useNewPayer(() => {
    asked = undefined;
    setRest(null);
  });
  useEffect(() => {
    let gone = false;
    void room(game.net).then((r) => !gone && r?.open === false && setRest(r));
    return () => {
      gone = true;
    };
  }, [game, own]);
  return [rest, setRest] as const;
}
