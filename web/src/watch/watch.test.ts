import { expect, it, vi } from "vitest";
import { createGame, type State } from "../game/store";
import { httpTransport } from "../net/http";
import brother from "./brother.json";
import { play } from "./hands";
import ride from "./ride.json";
import { createDeck, type Tape } from "./tape";

/** Without a network, a sound or a server, the ride on the page still goes from the first line to the bill. */
it.each([
  { tape: brother, word: "aNNa", thing: "rice" },
  { tape: ride, word: "haLLi", thing: "lizard" },
])("plays to the end when nothing answers: $thing", async ({ tape, word, thing }) => {
  vi.stubGlobal("fetch", () => Promise.reject(new TypeError("no network")));
  const speaker = { unlock() {}, stop() {}, play: async () => "played" as const };
  const deck = createDeck(tape as unknown as Tape, httpTransport(), speaker, 0);
  const nothing = () => {};
  const game = createGame(
    {
      clipOf: async () => ({ wav: new Blob(["file"]), seconds: 2, spoke: true }), net: deck.net, recorder: deck.recorder, speaker, wait: async () => {}, onLevel: nothing, onMouth: nothing, onStreet: nothing, buzz: nothing, loadUi: async () => {}, save: nothing, load: () => null },
    "en-IN",
  );
  const seen: State[] = [];
  game.watch(() => seen.push(game.get()));
  play(game, deck.next, async () => {});
  await game.loadScenes();
  game.board();
  await vi.waitFor(() => expect(game.get().screen).toBe("receipt"));

  const { turn } = game.get();
  expect(turn?.receipt).toMatchObject({ fixed: [{ roman: word }] });
  expect(turn!.receipt!.paid).toBeLessThan(turn!.receipt!.outsider);
  expect(seen.some((s) => s.prop === thing)).toBe(true);
  expect(seen.every((s) => !s.trouble && !s.quiet)).toBe(true);
  expect(deck.live()).toBeNull();
});
