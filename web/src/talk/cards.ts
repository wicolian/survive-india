import type { OwnTalk, OwnWord } from "../contract";

/** The pocket card of a talk. It stays in this browser and goes nowhere. `talk` is the start of the talk, so that it can be
 *  practised again, and it holds the three lines. */
export interface Card {
  at: number;
  talk: OwnTalk;
  watch: OwnWord[];
  /** The goal was reached. Else the player left early, and the lines are still of use. */
  ready: boolean;
  /** How many of the three lines were said, when a line was skipped. */
  said?: number;
}

const NAME = "street.talks";
const MOST = 8;

export function cards(): Card[] {
  try {
    const kept = JSON.parse(localStorage.getItem(NAME) ?? "[]") as Card[];
    return Array.isArray(kept) ? kept.filter((c) => c?.talk?.lines?.length === 3) : [];
  } catch {
    return [];
  }
}

function write(all: Card[]) {
  try {
    localStorage.setItem(NAME, JSON.stringify(all.slice(0, MOST)));
  } catch {
    // Private mode: the card is on the screen, and it is not kept.
  }
}

/** The same talk has one card, and the newest is first. */
export const keepCard = (card: Card) => write([card, ...cards().filter((c) => c.talk.talk !== card.talk.talk)]);
export const dropCard = (card: Card) => write(cards().filter((c) => c.talk.talk !== card.talk.talk));
