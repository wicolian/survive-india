import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { mockTransport } from "../net/mock";
import { createGame } from "./store";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

it("keeps the last words of the driver on the screen until they can be read, also when his voice is faster", async () => {
  const nothing = () => {};
  const net = mockTransport(new URLSearchParams("ms=0&say=win"));
  const meaning = "Milk and vegetables also need money, brother. Okay, 160 rupees. Sit down, let us go";
  const game = createGame(
    {
      net: { ...net, turn: async (a, signal) => { const out = await net.turn(a, signal); return { ...out, npc: { ...out.npc, meaning } }; } },
      clipOf: async () => ({ wav: new Blob(["file"]), seconds: 2, spoke: true }),
      recorder: { record: async () => ({ wav: new Blob(["line"]), seconds: 2, spoke: true }), finish: nothing, cancel: nothing },
      speaker: { unlock: nothing, stop: nothing, play: async () => (await new Promise((r) => setTimeout(r, 1000)), "played") },
      wait: (ms) => new Promise((r) => setTimeout(r, ms)),
      onLevel: nothing, onMouth: nothing, onStreet: nothing, buzz: nothing, save: nothing,
      loadUi: async () => {}, load: () => null,
    },
    "en-IN",
  );
  const run = async (ok: () => boolean) => {
    let ms = 0;
    for (; !ok() && ms < 60_000; ms += 50) await vi.advanceTimersByTimeAsync(50);
    return ms;
  };
  void game.loadScenes();
  await run(() => game.get().scenes !== null);
  game.board();
  await run(() => game.get().mode === "yours");
  game.talk();
  await run(() => game.get().saying?.meaning === meaning);
  // 15 letters in a second is a slow reader of subtitles.
  expect(await run(() => game.get().screen === "receipt")).toBeGreaterThan((meaning.length / 15) * 1000);
});
