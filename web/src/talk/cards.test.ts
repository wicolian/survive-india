import { beforeEach, expect, it, vi } from "vitest";
import type { EarReport, OwnTalk } from "../contract";
import { mockTransport } from "../net/mock";
import { goalOf, isReady, saidAgain, stillOpen, type Card } from "./cards";
import { comeTomorrow, dueLines, keepTalk, lines, lookedLine, saidLine, toSay } from "./lines";

const kept = new Map<string, string>();
beforeEach(() => {
  kept.clear();
  vi.stubGlobal("localStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => kept.set(k, v) });
});

const DAY = 86_400_000;
const today = Date.parse("2026-12-27T10:00:00+05:30");

/** A finished talk of the canned street, and what its ear says about a line. */
const net = (query: string) => mockTransport(new URLSearchParams(`ms=0&${query}`));
async function finished(): Promise<Card> {
  const talk = (await net("").plan({ wish: "the tap", lang: "kn-IN", ui: "en-IN" })) as OwnTalk;
  return { at: today, talk, watch: [], ready: true, open: [] };
}
const heard = (how: string, text: string): Promise<EarReport> => net(`recall=${how}`).ear({ audio: new Blob(), text, lang: "kn-IN", ui: "en-IN" });

it("a line that is right after Show is not one of the lines said without looking", async () => {
  let card = await finished();
  const [first, second, third] = card.talk.lines as [OwnTalk["lines"][0], OwnTalk["lines"][0], OwnTalk["lines"][0]];
  card = saidAgain(card, first.id, await heard("ok", first.text), false);
  card = saidAgain(card, second.id, await heard("ok", second.text), true);
  card = saidAgain(card, third.id, await heard("ok", third.text), false);
  expect(card.without).toEqual([first.id, third.id]);
  expect(isReady(card)).toBe(false);
});

it("says ready only when all three were said without looking and no word is open", async () => {
  let card = await finished();
  expect(isReady(card)).toBe(false);
  for (const l of card.talk.lines) card = saidAgain(card, l.id, await heard("ok", l.text), false);
  expect(isReady(card)).toBe(true);
  const [word] = (await heard("unsure", card.talk.lines[2]!.text)).words.filter((w) => w.verdict === "unsure");
  const unclear = saidAgain(card, null, await heard("unsure", word!.meant), true);
  expect(unclear.open?.map((o) => o.text)).toEqual([word!.meant]);
  expect(isReady(unclear)).toBe(false);
  expect(isReady(saidAgain(unclear, null, await heard("ok", word!.meant), true))).toBe(true);
});

it("asks for every open word, and a word that is right now is not asked again", async () => {
  let card = await finished();
  const [first, , third] = card.talk.lines as [OwnTalk["lines"][0], OwnTalk["lines"][0], OwnTalk["lines"][0]];
  card = saidAgain(card, first.id, await heard("slip", first.text), false);
  card = saidAgain(card, third.id, await heard("unsure", third.text), false);
  const asked = toSay(card, true).map((l) => l.text);
  expect(asked).toHaveLength(2);
  expect(first.text.split(" ")).toContain(asked[0]);
  expect(third.text.split(" ")).toContain(asked[1]);
  card = saidAgain(card, null, await heard("ok", asked[0]!), true);
  expect(toSay(card, true).map((l) => l.text)).toEqual([asked[1]]);
});

it("a word that the ear could not tell comes back the next day with the three lines", async () => {
  const { talk } = await finished();
  const open = stillOpen([], await heard("unsure", talk.lines[2]!.text));
  expect(open).toHaveLength(1);
  keepTalk(talk, [], open, today);
  expect(dueLines(today)).toEqual([]);
  expect(dueLines(today + DAY).map((l) => l.text).sort()).toEqual([...talk.lines, ...open].map((l) => l.text).sort());
});

it("promises tomorrow only for lines that do come tomorrow", async () => {
  const { talk } = await finished();
  const texts = talk.lines.map((l) => l.text);
  expect(comeTomorrow(talk.lang, texts, today)).toBe(false);
  keepTalk(talk, [], [], today);
  expect(comeTomorrow(talk.lang, texts, today)).toBe(true);
  for (const n of [0, 1, 2]) saidLine(lines().find((l) => l.text === texts[0])!, true, today + n * DAY);
  for (const text of texts.slice(1)) saidLine(lines().find((l) => l.text === text)!, true, today + 2 * DAY);
  expect(dueLines(today + 3 * DAY)).toHaveLength(2);
  expect(comeTomorrow(talk.lang, texts, today + 2 * DAY)).toBe(false);
});

it("a line rests after three days: not after three times on one day, and a look does not count", async () => {
  const { talk } = await finished();
  keepTalk(talk, [], [], today);
  const text = talk.lines[0]!.text;
  const now = () => lines().find((l) => l.text === text)!;
  for (const hour of [0, 1, 2]) saidLine(now(), true, today + hour * 3_600_000);
  expect(now().right).toBe(1);
  lookedLine(now(), today + DAY);
  expect(now().right).toBe(1);
  expect(dueLines(today + DAY).some((l) => l.text === text)).toBe(false);
  expect(dueLines(today + 2 * DAY).some((l) => l.text === text)).toBe(true);
});

it("the goal beside the waiting lines is of the newest talk that has one of them", async () => {
  const old = await finished();
  const other = { ...old.talk, goal: "Buy tomatoes", lines: old.talk.lines.map((l) => ({ ...l, text: `${l.text} ಬೇಕು` })) };
  keepTalk(old.talk, [], [], today - DAY);
  keepTalk(other, [], [], today);
  const talks = [{ ...old, talk: other }, old];
  expect(goalOf(talks, dueLines(today))).toBe(old.talk.goal);
  expect(goalOf(talks, dueLines(today + DAY))).toBe("Buy tomatoes");
  // A single sentence from the front page has no goal.
  expect(goalOf(talks, [{ lang: "kn-IN", text: "ನಾಳೆ ಬನ್ನಿ" }])).toBeUndefined();
});
