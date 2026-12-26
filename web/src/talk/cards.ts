import type { EarReport, OwnTalk, OwnWord } from "../contract";
import { inDoubt } from "../ear/doubt";
import type { MyLine } from "./lines";

/** A word that did not pass yet. With `heard` it sounded like another word, and without it the ear could not tell. */
export interface OpenWord {
  text: string;
  roman: string;
  meaning?: string;
  audio?: string;
  heard?: string;
  heardRoman?: string;
}

/** The pocket card of a talk. It stays in this browser and goes nowhere. `talk` is the start of the talk, so that it can be
 *  practised again, and it holds the three lines. */
export interface Card {
  at: number;
  talk: OwnTalk;
  watch: OwnWord[];
  /** All three lines were said. Else the player left early, and the lines are still of use. */
  ready: boolean;
  /** How many of the three lines were said, when a line was skipped. */
  said?: number;
  /** The lines (ids) that were said with only the meaning on the screen. Missing: nobody tried yet. */
  without?: string[];
  open?: OpenWord[];
}

/** What the ear says about the open words now. A clear word is closed, and one that it could not tell, or that slipped, is open. */
export function stillOpen(open: OpenWord[], { words }: EarReport): OpenWord[] {
  let now = open;
  for (const w of words) {
    if (w.verdict === "missing") continue;
    const was = now.find((o) => o.text === w.meant);
    now = now.filter((o) => o !== was);
    if (w.verdict === "ok") continue;
    const meaning = w.slip?.meantMeaning ?? was?.meaning;
    const audio = w.audio ?? was?.audio;
    now.push({
      text: w.meant, roman: w.meantRoman, ...(meaning ? { meaning } : {}), ...(audio ? { audio } : {}),
      ...(w.verdict === "slip" && !inDoubt(w) ? { heard: w.heard, heardRoman: w.heardRoman } : {}),
    });
  }
  return now;
}

/** The player said a line of the card again, or only a word (null). `looked`: the line was on the screen before, so it was not said from memory. */
export function saidAgain(card: Card, line: string | null, report: EarReport, looked: boolean): Card {
  const open = stillOpen(card.open ?? [], report);
  if (line === null) return { ...card, open };
  const right = report.words.length > 0 && report.words.every((w) => w.verdict === "ok");
  const without = card.without ?? [];
  return { ...card, open, without: right && !looked && !without.includes(line) ? [...without, line] : without };
}

/** "You are ready": all three lines were said without looking, and no word is open. */
export const isReady = ({ ready, without, open }: Card) => ready && without?.length === 3 && !open?.length;

/** A line in pieces, so that the open words in it can have a mark. A word inside a longer word is not that word. */
export const pieces = (line: string, words: string[]) =>
  line.split(/([\s,.?!;:।"]+)/).filter(Boolean).map((text) => ({ text, open: words.includes(text) }));

/** What the player wanted in the newest talk that has one of these lines. A line can also come from no talk at all. */
export const goalOf = (talks: Card[], due: Pick<MyLine, "lang" | "text">[]): string | undefined =>
  talks.find(({ talk }) => talk.lines.some((l) => due.some((d) => d.lang === talk.lang && d.text === l.text)))?.talk.goal;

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
