import { createContext } from "react";

import type { SlipWord } from "../account/api";
import type { Played } from "../audio/speaker";
import type { Line } from "../contract";
import type { SavedLine } from "./lines";
import type { Deck } from "./tape";

export interface Watch extends Pick<Deck, "check" | "live"> {
  /** The one tap. Browsers play no sound before it. */
  play(): void;
  pause(value: boolean): void;
  again(): void;
  caption(): void;
  correction(): void;
  compare(right: boolean): void;
  /** The ride waits for the viewer. `pause(false)` lets it go on. */
  hold(): void;
  hear(line: SavedLine): Promise<Played>;
  /** The driver answers from the tape: the right line sends the lizard away. */
  say(line: SavedLine): Promise<void>;
  /** The choice once more, when the ride is over: the lizard is back. */
  meet(): void;
  leave(): void;
  /** The line of the slip, and what the driver answered to it. */
  slip: { line: Line | undefined; answer: Line };
  /** The try on which the viewer picked the right line. 0: never. */
  passed(): number;
}

export const StartWatch = createContext<() => Promise<void>>(async () => {});
/** The missed word, in the demo of its next day. Null everywhere else. */
export const TomorrowContext = createContext<SlipWord | null>(null);
/** Null in a normal game. */
export const WatchContext = createContext<Watch | null>(null);
