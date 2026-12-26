import { describe, expect, it, vi } from "vitest";
import { account } from "../account/api";
import type { Clip } from "../audio/recorder";
import { encodeWav } from "../audio/wav";
import type { EarWord } from "../contract";
import { mockTransport } from "../net/mock";
import { createGame } from "../game/store";
import type { Answer, Box, Kept } from "./box";
import { createTakes } from "./takes";

const DAY = 86_400_000;
const NOON = Date.parse("2026-12-26T12:00:00+05:30");

/** What the browser has on its disk. */
function memory(): Box {
  let words: Kept[] = [];
  let answer: Answer | null = null;
  const same = (a: Pick<Kept, "who" | "lang" | "meant">, b: typeof a) => a.who === b.who && a.lang === b.lang && a.meant === b.meant;
  return {
    read: async () => ({ words: [...words], answer }),
    put: async (word) => void (words = [...words.filter((w) => !same(w, word)), word]),
    drop: async (gone) => void (words = words.filter((w) => !gone.some((g) => same(w, g)))),
    answer: async (a) => void (answer = a),
    clear: async () => void ((words = []), (answer = null)),
  };
}

function phone(box = memory()) {
  const here = { who: 1 as number | null, at: NOON };
  return { here, box, takes: createTakes({ box, who: async () => here.who, now: () => here.at }) };
}

/** Two seconds of one value, so that a test can tell which recording it is. */
const said = (value: number, live = true): Clip => ({ wav: encodeWav(new Float32Array(32_000).fill(value)), seconds: 2, spoke: true, ...(live && { live: true }) });
const slip = (meant: string, clip = said(0.25)) => ({
  lang: "kn-IN" as const,
  word: { meant, meantRoman: meant, heard: `${meant}?`, heardRoman: `${meant}?`, verdict: "slip", start: 0.5, end: 1 } as EarWord,
  before: { clip, span: [0.5, 1] as [number, number] },
});
const key = (meant: string) => ({ lang: "kn-IN" as const, meant });
const sampleOf = (wav: ArrayBuffer) => new DataView(wav).getInt16(44, true) / 0x7fff;

describe("a try that slipped", () => {
  it("is kept only after a yes, and then later words are kept with no question", async () => {
    const { takes, here } = phone();
    await takes.slipped(slip("haLLi"));
    expect(takes.shown()).toEqual({ word: "haLLi", how: "ask" });
    expect((await takes.mine())?.words).toEqual([]);

    await takes.yes();
    expect((await takes.mine())?.words).toMatchObject([{ meant: "haLLi", missed: { at: NOON } }]);

    here.at += DAY;
    takes.newRide();
    await takes.slipped(slip("beLe"));
    expect(takes.shown()).toEqual({ word: "beLe", how: "kept" });
    expect((await takes.mine())?.words).toHaveLength(2);
  });

  it("is gone after a no, and the question stays away for a week", async () => {
    const { takes, here } = phone();
    await takes.slipped(slip("haLLi"));
    await takes.no();
    expect(takes.shown()).toBeNull();

    here.at += 6 * DAY;
    takes.newRide();
    await takes.slipped(slip("haLLi"));
    expect(takes.shown()).toBeNull();
    expect((await takes.mine())?.words).toEqual([]);

    here.at += DAY;
    takes.newRide();
    await takes.slipped(slip("haLLi"));
    expect(takes.shown()?.how).toBe("ask");
  });

  it("asks once in a day when nobody answers", async () => {
    const { takes } = phone();
    await takes.slipped(slip("haLLi"));
    takes.newRide();
    await takes.slipped(slip("beLe"));
    expect(takes.shown()).toBeNull();
  });

  it("can be taken back, and then nothing more is kept", async () => {
    const { takes, here } = phone();
    await takes.slipped(slip("haLLi"));
    await takes.yes();
    await takes.no();
    expect(await takes.mine()).toEqual({ keep: false, words: [] });
    here.at += DAY;
    takes.newRide();
    await takes.slipped(slip("beLe"));
    expect((await takes.mine())?.words).toEqual([]);
  });

  it("is never a file, because that can be the voice of anybody", async () => {
    const { takes } = phone();
    await takes.slipped(slip("haLLi", said(0.25, false)));
    expect(takes.shown()).toBeNull();
  });
});

describe("the two takes", () => {
  async function kept() {
    const p = phone();
    await p.takes.slipped(slip("haLLi"));
    await p.takes.yes();
    return p;
  }

  it("are the first try that slipped and the last one that was right, on two days", async () => {
    const { takes, here } = await kept();
    // The same day is no progress over days.
    expect(await takes.find(key("haLLi"))).toBeNull();
    here.at += DAY;
    await takes.slipped(slip("haLLi", said(0.75)));
    await takes.right(key("haLLi"), { clip: said(0.5), span: [0.5, 1] });
    const both = await takes.find(key("haLLi"));
    expect(both).toMatchObject({ missed: { at: NOON }, right: { at: NOON + DAY } });
    expect(sampleOf(both!.missed.wav)).toBeCloseTo(0.25, 2);
    expect(sampleOf(both!.right!.wav)).toBeCloseTo(0.5, 2);
    // Only the word and a little around it, not the sentence.
    expect(both!.missed.wav.byteLength).toBeLessThan(44 + 32_000 * 0.7);
  });

  it("are not there for another player on the same phone, and not for the first one after that", async () => {
    const { takes, here } = await kept();
    here.at += DAY;
    here.who = 2;
    expect(await takes.find(key("haLLi"))).toBeNull();
    here.who = 1;
    expect(await takes.find(key("haLLi"))).toBeNull();
  });

  it("are gone after 30 days", async () => {
    const { takes, here, box } = await kept();
    here.at += 30 * DAY;
    await takes.tidy();
    expect((await box.read()).words).toEqual([]);
  });

  it("make room: the oldest word goes when there are too many", async () => {
    const { takes, here } = await kept();
    for (let i = 0; i < 30; i++) {
      here.at += 1000;
      await takes.slipped(slip(`word${i}`));
    }
    const words = (await takes.mine())!.words.map((w) => w.meant);
    expect(words).toHaveLength(30);
    expect(words).not.toContain("haLLi");
  });

  it("stay when nobody can tell who is here, for example with no network", async () => {
    const box = memory();
    const { takes, here } = phone(box);
    await takes.slipped(slip("haLLi"));
    await takes.yes();
    here.at += DAY;
    const offline = createTakes({ box, who: () => Promise.reject(new Error("offline")), now: () => here.at });
    expect(await offline.find(key("haLLi"))).toBeNull();
    expect(await takes.find(key("haLLi"))).not.toBeNull();
  });
});

describe("a browser that keeps nothing", () => {
  const no = () => Promise.reject(new Error("blocked"));

  it("offers nothing", async () => {
    const { takes } = phone({ read: no, put: no, drop: no, answer: no, clear: no });
    await takes.slipped(slip("haLLi"));
    expect(takes.shown()).toBeNull();
    expect(await takes.find(key("haLLi"))).toBeNull();
    expect(await takes.mine()).toBeNull();
  });

  it("says so when it is full at the yes", async () => {
    const { takes } = phone({ ...memory(), put: no });
    await takes.slipped(slip("haLLi"));
    await takes.yes();
    expect(takes.shown()).toEqual({ word: "haLLi", how: "failed" });
  });
});

it("plays the old try and then the one of today after the first tap, and one sound for each tap after that", async () => {
  const line = { text: "ನಮ್ಮ ಹಳ್ಳಿ ಇಲ್ಲಿದೆ", roman: "namma haLLi illide", meaning: "Our village is here" };
  const word = { lang: "kn-IN" as const, meant: "ಹಳ್ಳಿ", heard: "ಹಲ್ಲಿ" };
  vi.spyOn(account, "practise").mockResolvedValue({ ...word, meantRoman: "haLLi", line } as never);
  vi.spyOn(account, "practiseResult").mockResolvedValue([{ ...word, days: 1 }] as never);
  const then = said(0.25);
  const played: string[] = [];
  const nothing = () => {};
  const game = createGame(
    {
      net: mockTransport(new URLSearchParams("ms=0&say=ok&drill=ok")),
      recorder: { record: async () => said(0.5), finish: nothing, cancel: nothing },
      speaker: { unlock: nothing, stop: nothing, play: async () => (played.push(game.get().playing!), "played") },
      wait: () => new Promise((r) => setTimeout(r, 0)),
      onLevel: nothing, onMouth: nothing, onStreet: nothing, buzz: nothing, save: nothing,
      clipOf: async () => said(0.5, false), loadUi: async () => {}, load: () => null,
      takes: {
        find: async () => ({ ...word, who: 1, meantRoman: "haLLi", heardRoman: "halli", missed: { wav: await then.wav.arrayBuffer(), at: NOON } }),
        right: async () => null,
        slipped: async () => null,
      },
    },
    "en-IN",
  );
  await game.loadScenes();
  await game.practise(word);
  await game.talkFresh();
  expect(game.get().fresh).toMatchObject({ end: "right", then: { missed: { at: NOON } } });

  await game.playFresh("before");
  expect(played).toEqual(["fresh then", "fresh now"]);
  await game.playFresh("before");
  expect(played).toEqual(["fresh then", "fresh now", "fresh then"]);
});
