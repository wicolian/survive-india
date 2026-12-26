// Live voice can rest until midnight, or be used up for good. The recordings need no money, so the page goes on with them.
import type { StreetOpen } from "../../contract";
import { words as copy } from "./words";

let rest: StreetOpen | null = null, restAt = 0;
const watchers: (() => void)[] = [];

export const resting = () => rest !== null;
/** Each part of the page that has a mic hears of it once, or again with a newer answer. */
export const whenResting = (tell: () => void) => { watchers.push(tell); if (rest) tell(); };
export function setRest(r: StreetOpen) {
  rest = r;
  restAt = Date.now();
  for (const tell of watchers) tell();
}

const usedUp = () => rest!.reason === "used_up" || rest!.full === "ever";
const backAt = () => (rest!.retryAfter ? new Intl.DateTimeFormat(copy.clockOf, copy.clock).format(new Date(Math.round((restAt + rest!.retryAfter * 1000) / 60_000) * 60_000)).replace(/\s/, "\u00a0") : "");
export function restLine() {
  return usedUp() ? copy.usedUp : copy.resting(backAt());
}
/** The same for somebody who spoke, or wanted to: whose limit it is, and when it ends. */
export function restReason() {
  if (usedUp()) return copy.whyUsedUp;
  const why = rest!.full === "you" ? copy.whyYou : rest!.full === "street" ? copy.whyStreet : copy.whyClosed;
  return backAt() ? copy.backAt(why, backAt()) : why;
}
