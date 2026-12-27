import { afterEach, expect, it, vi } from "vitest";
import type { PlayOptions, Speaker } from "../audio/speaker";
import { replay, type Hears } from "./line";
import { moves, type Spot } from "./read";
import { CALLS } from "./recorded";
import { TONGUES, type Way } from "./tongues";

afterEach(() => vi.restoreAllMocks());

/** Plays without a sound: only the time goes on, from `from` to `to`. */
function silent(): Speaker {
  let now = 1000;
  vi.spyOn(performance, "now").mockImplementation(() => now);
  return {
    unlock() {},
    stop() {},
    play: async (_: string | Blob, { from = 0, to = 40, onLevel }: PlayOptions = {}) => {
      const end = now + (to - from) * 1000;
      for (; now < end; now += 20) onLevel?.(0.5);
      return "played";
    },
  };
}

/** Nobody needs a microphone for this: the wrong way really goes to the pump, and the right one still finds the passenger. */
it.each(TONGUES)("$lang: the recorded call waits at the temple, goes where the player says, and can be corrected", async (tongue) => {
  const speaker = silent();
  let spot: Spot = "gate";
  const run = async (way?: Way) => {
    const ends = vi.fn();
    const hears: Hears = { said: ({ who, text }) => void (who === "manju" && (spot = moves(text, spot, tongue))), turn() {}, level() {}, asks: () => ends("asks"), over: () => ends("over") };
    replay(CALLS[tongue.lang], hears, speaker, way);
    await vi.waitFor(() => expect(ends).toHaveBeenCalled());
    return [spot, ...ends.mock.calls.flat()];
  };
  expect(await run()).toEqual(["temple", "asks"]);
  expect(await run("right")).toEqual(["pump", "asks"]);
  expect(await run("left")).toEqual(["bakery", "over"]);
  spot = "temple";
  expect(await run("left")).toEqual(["bakery", "over"]);
});

it("the player can hang up while the recorded call waits for the way", async () => {
  const ends = vi.fn();
  const hangUp = replay(CALLS["kn-IN"], { said() {}, turn() {}, level() {}, asks: () => ends("asks"), over: () => ends("over") }, silent());
  await vi.waitFor(() => expect(ends).toHaveBeenCalledWith("asks"));
  hangUp();
  hangUp();
  expect(ends.mock.calls.flat()).toEqual(["asks", "over"]);
});

/** A machine with no working sound output: the call used to be over at once, with nothing said. */
it("the recorded call is still shown when the device cannot play the sound", async () => {
  vi.useFakeTimers();
  try {
    const said: string[] = [];
    const ends: string[] = [];
    const broken: Speaker = { unlock() {}, stop() {}, play: async () => "failed" };
    const hears: Hears = { said: ({ text }) => said.push(text), turn() {}, level() {}, asks: () => ends.push("asks"), over: () => ends.push("over") };
    replay(CALLS["kn-IN"], hears, broken);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(ends).toEqual(["asks"]);
    replay(CALLS["kn-IN"], hears, broken, "left");
    await vi.advanceTimersByTimeAsync(60_000);
    expect(ends).toEqual(["asks", "over"]);
    const last = CALLS["kn-IN"].lines.at(-1)![2];
    expect(said).toContain(last);
  } finally {
    vi.useRealTimers();
  }
});
