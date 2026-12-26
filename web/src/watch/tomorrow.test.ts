import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { httpTransport } from "../net/http";
import { openTomorrow } from "./tomorrow";

const asked: string[] = [];
const kept: string[] = [];
const down = new Set<string>();

beforeEach(() => {
  vi.useFakeTimers();
  asked.length = kept.length = 0;
  down.clear();
  vi.stubGlobal("Audio", class extends EventTarget { setAttribute() {} pause() {} });
  vi.stubGlobal("document", { hidden: false, querySelector: () => null });
  vi.stubGlobal("OfflineAudioContext", class {
    decodeAudioData = async () => ({ sampleRate: 16_000, duration: 3, getChannelData: () => new Float32Array(48_000) });
  });
  vi.stubGlobal("fetch", async (url: string) => (asked.push(String(url)), new Response("sound", { status: down.has(url) ? 503 : 200 })));
  const box = { getItem: () => null, setItem: (key: string) => void kept.push(key), removeItem: (key: string) => void kept.push(key) };
  vi.stubGlobal("localStorage", box);
  vi.stubGlobal("sessionStorage", box);
  vi.stubGlobal("indexedDB", { open: (name: string) => (kept.push(name), {}) });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

async function open() {
  const played: unknown[] = [];
  const voice = { unlock() {}, stop() {}, play: async (src: unknown) => (played.push(src), await new Promise((r) => setTimeout(r, 300)), "played" as const) };
  const { game, word } = openTomorrow(httpTransport(), voice);
  // The saved check is a file of its own. It loads in real time, and the clock of this test does not wait for it.
  await vi.dynamicImportSettled();
  await game.loadScenes();
  void game.practise(word);
  await vi.advanceTimersByTimeAsync(3_000);
  return { game, played };
}

it("goes from the word that waits to Day 1 with both takes, and asks and keeps nothing", async () => {
  const { game, played } = await open();
  expect(game.get()).toMatchObject({ screen: "practice", fresh: { line: { roman: "aa haLLi nooDi" }, end: null } });

  void game.talkFresh();
  await vi.advanceTimersByTimeAsync(5_000);
  expect(game.get()).toMatchObject({ mic: "off", fresh: { end: "right", days: 1, then: { heardRoman: "halli" } } });
  expect(game.get().fresh?.unsaved).toBeFalsy();

  played.length = 0;
  void game.playFresh("before");
  await vi.advanceTimersByTimeAsync(5_000);
  // The miss, and right after it the take of today.
  expect(played).toHaveLength(2);

  expect(asked.filter((url) => !/^\/(watch|literal|listen)\/[\w-]+\.mp3$/.test(url))).toEqual([]);
  expect(kept).toEqual([]);
});

it("shows no result when the sound does not load, and the next tap tries again", async () => {
  down.add("/listen/look-village.mp3");
  const { game } = await open();
  void game.talkFresh();
  await vi.advanceTimersByTimeAsync(5_000);
  expect(game.get().fresh?.end ?? null).toBeNull();
  expect(game.get().trouble).not.toBeNull();

  down.clear();
  game.get().trouble!.again();
  await vi.advanceTimersByTimeAsync(5_000);
  expect(game.get().fresh?.end).toBe("right");
});
