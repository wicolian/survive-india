import { createContext } from "react";

import type { SlipWord } from "../account/api";
import type { Played } from "../audio/speaker";
import type { Line, TurnOut } from "../contract";
import type { SavedLine } from "./lines";
import type { Road } from "./roads";
import type { Deck } from "./tape";

export interface Watch extends Pick<Deck, "check" | "live"> {
  /** The one tap. Browsers play no sound before it. */
  play(): void;
  pause(value: boolean): void;
  again(): void;
  /** The words of the driver that are on the screen, once more. */
  caption(line: Line): void;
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
  /** The price that he names when the first pick is right. */
  quote: TurnOut | undefined;
  /** What the picks on the street did to this ride. Null: nothing was picked, so this is the ride of the learner. */
  road(): Road | null;
  /** Was the first pick at the bill right? The ride was over, so it changed nothing. */
  late(): boolean | null;
}

export const StartWatch = createContext<() => Promise<void>>(async () => {});
/** The missed word, in the demo of its next day. Null everywhere else. */
export const TomorrowContext = createContext<SlipWord | null>(null);
/** Null in a normal game. */
export const WatchContext = createContext<Watch | null>(null);
