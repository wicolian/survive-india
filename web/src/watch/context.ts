import { createContext } from "react";

import type { Deck } from "./tape";

export interface Watch extends Pick<Deck, "check" | "live"> {
  /** The one tap. Browsers play no sound before it. */
  play(): void;
  pause(value: boolean): void;
  again(): void;
  caption(): void;
  correction(): void;
  compare(right: boolean): void;
}

export const StartWatch = createContext<() => Promise<void>>(async () => {});
/** Null in a normal game. */
export const WatchContext = createContext<Watch | null>(null);
