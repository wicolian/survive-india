import type { Lang, Line, OwnTalk, OwnWord, SayOut } from "../contract";
import { ENOUGH } from "../game/saves";
import type { Card, OpenWord } from "./cards";

/** "My lines": what the player wants to be able to say. They stay in this browser, with no sign-in, and go nowhere.
 *
 *  When a line comes back is the rule of the missed words, which crates/account/src/progress.rs has in SQL: not on the day it was
 *  last said, and no more after ENOUGH rights in a row. A day begins at midnight in India. crates/account/tests/again.json holds the
 *  same days for both, and a test on each side plays them. */
export interface MyLine {
  lang: Lang;
  text: string;
  roman: string;
  meaning: string;
  audio?: string;
  /** When it came here, or was last wrong. */
  at: number;
  /** Right so many times since then, and the last time. */
  right: number;
  rightAt?: number;
}

const NAME = "street.lines";
const MOST = 150;
const DAY = 86_400_000;
const INDIA = 19_800_000;
const day = (ms: number) => Math.floor((ms + INDIA) / DAY);

export function lines(): MyLine[] {
  try {
    const kept = JSON.parse(localStorage.getItem(NAME) ?? "[]") as MyLine[];
    return Array.isArray(kept) ? kept.filter((l) => l?.lang && l.text && l.roman) : [];
  } catch {
    return [];
  }
}

function write(all: MyLine[]) {
  try {
    localStorage.setItem(NAME, JSON.stringify(all.slice(0, MOST)));
  } catch {
    // Private mode: nothing is kept.
  }
}

const same = (a: Pick<MyLine, "lang" | "text">, b: Pick<MyLine, "lang" | "text">) => a.lang === b.lang && a.text === b.text;

type New = Pick<Line | SayOut | OwnWord, "text" | "roman"> & { meaning?: string; audio?: string | null };

/** A line that is here already keeps its days. */
export function keepLines(lang: Lang, news: New[], now = Date.now()) {
  const all = lines();
  const fresh = news
    .filter((l, i) => !all.some((o) => same(o, { lang, text: l.text })) && news.findIndex((o) => o.text === l.text) === i)
    .map(({ text, roman, meaning, audio }): MyLine => ({ lang, text, roman, meaning: meaning ?? "", ...(audio ? { audio } : {}), at: now, right: 0 }));
  if (fresh.length) write([...fresh, ...all]);
}

/** The end of a talk: its three lines, each word that sounded like another one, and each word that is still open. */
export const keepTalk = (talk: OwnTalk, watch: OwnWord[], open: OpenWord[] = [], now = Date.now()) =>
  keepLines(talk.lang, [...talk.lines, ...watch.filter((w) => w.meaning), ...open], now);

/** What the end of a talk asks for: its three lines, or every word that is still open. With the days that they have here. */
export function toSay({ talk: { lang, lines: three }, open = [] }: Card, words: boolean, now = Date.now()): MyLine[] {
  const all = lines();
  return (words ? open : three).map(({ text, roman, meaning = "", audio }) => ({
    at: now, right: 0, ...all.find((o) => same(o, { lang, text })), lang, text, roman, meaning, ...(audio ? { audio } : {}),
  }));
}

export const dropLine = (line: MyLine) => write(lines().filter((l) => !same(l, line)));

export const resting = (l: MyLine) => l.right >= ENOUGH;

/** The lines to say today. The one that waits for the longest time is first. */
export function dueLines(now = Date.now()): MyLine[] {
  const last = (l: MyLine) => Math.max(l.at, l.rightAt ?? 0);
  return lines().filter((l) => !resting(l) && day(last(l)) < day(now)).sort((a, b) => last(a) - last(b));
}

/** All of these were said today and are not done, so tomorrow is their day. Only then may a page promise it. */
export function comeTomorrow(lang: Lang, texts: string[], now = Date.now()): boolean {
  const all = lines();
  return texts.every((text) => {
    const l = all.find((o) => same(o, { lang, text }));
    return !!l && !resting(l) && day(Math.max(l.at, l.rightAt ?? 0)) === day(now);
  });
}

/** Right, but the player had looked at the line. It is done for today, and it is not one of the rights. */
export function lookedLine(line: MyLine, now = Date.now()): MyLine {
  const next = { ...line, at: now };
  write(lines().map((l) => (same(l, line) ? next : l)));
  return next;
}

/** The ear could tell. Gives the line back as it is now. One day has one right, also when a talk is practised twice. */
export function saidLine(line: MyLine, right: boolean, now = Date.now()): MyLine {
  const { rightAt: _, ...rest } = line;
  const again = line.rightAt !== undefined && day(line.rightAt) === day(now);
  const next: MyLine = right ? { ...line, right: line.right + (again ? 0 : 1), rightAt: now } : { ...rest, right: 0, at: now };
  write(lines().map((l) => (same(l, line) ? next : l)));
  return next;
}
