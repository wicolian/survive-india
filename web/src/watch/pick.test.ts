import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { httpTransport } from "../net/http";
import { LINES } from "./lines";
import { openWatch } from "./index";
import fares from "./pick.json";

const asked: string[] = [];

/** A browser without a screen: each sound is over at once. */
class Sound extends EventTarget {
  paused = true;
  ended = false;
  muted = false;
  currentTime = 0;
  onended?: () => void;
  setAttribute() {}
  pause() { this.paused = true; }
  async play() { setTimeout(() => this.onended?.(), 10); }
}

beforeEach(() => {
  vi.useFakeTimers();
  asked.length = 0;
  vi.stubGlobal("Audio", Sound);
  vi.stubGlobal("requestAnimationFrame", () => 0);
  vi.stubGlobal("cancelAnimationFrame", () => {});
  vi.stubGlobal("document", { hidden: false, querySelector: () => null });
  vi.stubGlobal("fetch", async (url: string) => (asked.push(String(url)), new Response(new Blob(["sound"]))));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const [right, wrong] = LINES;

/** To the driver who sees a lizard. The ride waits there for as long as the viewer likes. */
async function atTheLizard() {
  const voice = { unlock() {}, stop() {}, play: () => new Promise<"played">((r) => setTimeout(() => r("played"), 300)) };
  const { game, watch } = openWatch(httpTransport(), new Sound() as unknown as HTMLAudioElement, voice);
  await game.loadScenes();
  watch.play();
  for (let i = 0; i < 1000 && !(game.get().prop === "lizard" && game.get().mode === "npc"); i++) await vi.advanceTimersByTimeAsync(20);
  watch.hold();
  await vi.advanceTimersByTimeAsync(60_000);
  expect(game.get()).toMatchObject({ screen: "street", prop: "lizard", turn: { turn: 2 } });
  return { game, watch };
}

it("waits for the viewer: the near word keeps the lizard, the right word sends it away, and the ride goes on to the bill", async () => {
  const { game, watch } = await atTheLizard();
  void watch.say(wrong);
  await vi.advanceTimersByTimeAsync(5_000);
  expect(game.get().prop).toBe("lizard");
  expect(watch.passed()).toBe(0);

  void watch.say(right);
  expect(game.get().prop).toBeNull();
  expect(watch.passed()).toBe(2);
  const props: unknown[] = [];
  game.watch(() => props.push(game.get().prop));
  watch.pause(false);
  await vi.advanceTimersByTimeAsync(60_000);
  expect(game.get().screen).toBe("receipt");
  expect(props.every((p) => p === null)).toBe(true);
  // Files of this site only: no voice goes out, and nothing is asked of the server.
  expect(asked.filter((url) => !/^\/(watch|literal)\/[\w-]+\.mp3$/.test(url))).toEqual([]);
});

it("goes on with the ride of the learner when the viewer leaves the choice", async () => {
  const { game, watch } = await atTheLizard();
  watch.pause(false);
  await vi.advanceTimersByTimeAsync(60_000);
  expect(game.get().screen).toBe("receipt");
  expect(watch.passed()).toBe(0);
});

it("still has the choice when the ride is over: the lizard is back, and only the right word sends it away", async () => {
  const { game, watch } = await atTheLizard();
  watch.pause(false);
  await vi.advanceTimersByTimeAsync(60_000);
  expect(game.get()).toMatchObject({ screen: "receipt", prop: null });

  watch.meet();
  expect(game.get().prop).toBe("lizard");
  await vi.advanceTimersByTimeAsync(100);
  asked.length = 0;
  void watch.say(wrong);
  await vi.advanceTimersByTimeAsync(5_000);
  // What he says is about the lizard, and not the price from the end of the ride.
  expect(asked).toEqual([watch.slip.answer.audio]);
  expect(watch.slip.answer.meaning).toContain("lizard");
  expect(game.get().prop).toBe("lizard");
  expect(watch.passed()).toBe(0);

  void watch.say(right);
  expect(game.get().prop).toBeNull();
  expect(watch.passed()).toBe(2);
});

// pick.json has the fares of the real rules: crates/engine/tests/pick.rs plays the same picks there.
it.each([
  { picks: [], road: null, asks: [fares.right.now, fares.right.paid] },
  { picks: [right], road: "right", asks: [fares.right.now, fares.right.after, fares.right.paid] },
  { picks: [wrong, right], road: "fixed", asks: [fares.fixed.after, fares.fixed.paid] },
  { picks: [wrong], road: "left", asks: [fares.fixed.after, fares.fixed.paid] },
])("lets the picks of the viewer make the fare: $road asks $asks", async ({ picks, road, asks }) => {
  const { game, watch } = await atTheLizard();
  for (const line of picks) void watch.say(line);
  const asked: number[] = [];
  game.watch(() => {
    const fare = game.get().turn?.money.asked;
    if (fare && fare !== asked.at(-1)) asked.push(fare);
  });
  watch.pause(false);
  await vi.advanceTimersByTimeAsync(60_000);
  expect(asked).toEqual(asks);
  expect(watch.road()).toBe(road);
  expect(game.get()).toMatchObject({ screen: "receipt", prop: null, firstQuote: asks[0], turn: { receipt: { paid: asks.at(-1) } } });
});
