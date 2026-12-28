import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { createGame, type Game } from "../game/store";
import { mockTransport } from "../net/mock";
import type { TurnOut } from "../contract";
import type { Transport } from "../net/transport";
import { End } from "./End";
import { Street } from "./Street";

let game: Game;
vi.mock("../game/live", () => ({ useGame: () => ({ game, state: game.get() }) }));
// The cards of the words need a browser. The link is not in them.
vi.mock("./SlipCard", () => ({ SlipCard: () => null, OnceCard: () => null }));

/** The canned street asks 300, 220 and then 180. The dare of this city is 200, as on the front page. */
async function ride(say: string, query = "") {
  const net = mockTransport(new URLSearchParams(`ms=0&say=${say}&${query}`));
  // As the server does it: each turn of a later ride has its day.
  let later: Pick<TurnOut, "day"> = {};
  const start = vi.fn<Transport["start"]>(async (ask) => ({ ...(await net.start(ask)), ...(later = ask.recentDays ? { day: "rain" } : {}) }));
  const buzzed: string[] = [];
  game = createGame({
    net: { ...net, start, turn: async (...a) => ({ ...(await net.turn(...a)), ...later }) },
    recorder: { record: async () => ({ wav: new Blob(["line"]), seconds: 1, spoke: true }), finish() {}, cancel() {} },
    speaker: { unlock() {}, stop() {}, play: async () => "played" },
    wait: () => new Promise((r) => setTimeout(r, 0)), onLevel() {}, onMouth() {}, onStreet() {}, loadUi: async () => {}, save() {}, load: () => null,
    buzz: (kind) => void buzzed.push(kind),
    clipOf: async () => ({ wav: new Blob(["file"]), seconds: 1, spoke: true }),
    goals: __DARES__,
  }, "en-IN");
  await game.loadScenes();
  game.board();
  await yours();
  return { start, buzzed };
}
const yours = () => vi.waitFor(() => expect(game.get()).toMatchObject({ mode: "yours", mic: "off" }));
const receipt = () => vi.waitFor(() => expect(game.get().screen).toBe("receipt"));
const speak = async () => {
  const { turn } = game.get().turn!;
  game.talk();
  await vi.waitFor(() => expect(game.get().turn!.turn).toBeGreaterThan(turn));
};
const text = (screen: React.ReactNode) => renderToStaticMarkup(screen).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

it("shows the goal from the first price on, and says it once when he is below it, with his price and one bid to choose from", async () => {
  const { buzzed } = await ride("ok,ok,ok,ok,ok");
  await speak(); await yours();
  expect(text(<Street />)).not.toContain("below ₹200");
  await speak(); await yours();
  expect(text(<Street />)).toContain("Goal: below ₹200");
  await speak(); await yours();
  expect(text(<Street />)).toContain("Goal: below ₹200");
  expect(text(<Street />)).not.toContain("You did it");
  buzzed.length = 0;
  await speak(); await yours();
  const won = text(<Street />);
  expect(won).toContain("Done: below ₹200");
  expect(won).toContain("You did it. Take ₹180, or try for less? Okay, let us go sari hoogooNa I will give 150 rupees");
  expect(buzzed.at(-1)).toBe("good");
  game.pickHint(1);
  await speak(); await yours();
  expect(text(<Street />)).toContain("Done: below ₹200");
  expect(text(<Street />)).not.toContain("You did it");
});

it("has no goal when the ride ends above it, and none in a later ride", async () => {
  await ride("ok,ok,win,ok");
  await speak(); await yours();
  await speak(); await yours();
  await speak(); await receipt();
  expect(text(<End />)).not.toContain("below");
  game.board();
  await yours();
  await speak(); await yours();
  await speak(); await yours();
  expect(game.get().turn).toMatchObject({ day: "rain", money: { asked: 300 } });
  expect(text(<Street />)).not.toContain("below ₹200");
});

it("names the word that the next ride brings back, and not a word that got right on the receipt", async () => {
  const { start } = await ride("slip,win");
  game.talk();
  await vi.waitFor(() => expect(game.get().mode).toBe("review"));
  game.carryOn();
  await speak(); await receipt();
  expect(text(<End />)).toContain("Ride again: win back haLLi");
  game.openFresh();
  void game.talkFresh();
  await vi.waitFor(() => expect(game.get().fresh?.end).toBe("right"));
  game.closeFresh();
  expect(text(<End />)).toContain("Ride again, another day");
  game.board();
  await yours();
  expect(start.mock.calls[1]![0].practice).toEqual([]);
});
