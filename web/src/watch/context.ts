import { createContext } from "react";

export interface Watch {
  /** Seconds the ear took when it checked the slip again, now. Null: the recorded answer is on screen. */
  live(): number | null;
  /** The one tap. Browsers play no sound before it. */
  play(): void;
}

/** Null in a normal game. */
export const WatchContext = createContext<Watch | null>(null);
