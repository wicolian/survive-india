import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { mockTransport } from "../net/mock";
import { createGame, type Game } from "../game/store";
import { WordCard } from "./WordCard";

let game: Game;
vi.mock("../game/live", () => ({ useGame: () => ({ game, state: game.get() }) }));

/** The card after the line and after each try of its word, as text. The marked part stands in brackets. */
async function cards(say: string, drill: string) {
  const wait = () => new Promise<void>((r) => setTimeout(r, 0));
  game = createGame({
    net: mockTransport(new URLSearchParams(`ms=0&say=${say}&drill=${drill}`)),
    recorder: { record: async () => ({ wav: new Blob(["word"]), seconds: 1, spoke: true }), finish() {}, cancel() {} },
    speaker: { unlock() {}, stop() {}, play: async () => "played" },
    wait, onLevel() {}, onMouth() {}, onStreet() {}, buzz() {}, loadUi: async () => {}, save() {}, load: () => null,
    clipOf: async () => ({ wav: new Blob(["file"]), seconds: 1, spoke: true }),
  }, "en-IN");
  await game.loadScenes();
  game.board();
  for (const _ of say.split(",")) {
    await vi.waitFor(() => expect(game.get().mode).toBe("yours"));
    game.talk();
    await vi.waitFor(() => expect(game.get().mic).toBe("off"));
  }
  await vi.waitFor(() => expect(game.get().mode).toBe("review"));
  const seen: string[] = [];
  for (let tries = 0; ; tries++) {
    await vi.waitFor(() => expect(game.get().ear?.tries).toBe(tries));
    seen.push(renderToStaticMarkup(<WordCard ear={game.get().ear!} />)
      .replace(/<mark>/g, "[").replace(/<\/mark>/g, "]").replace(/<svg.*?<\/svg>/g, "").replace(/<\/?(b|span)\b[^>]*>/g, "").replace(/(<[^>]+>\s*)+/g, " / "));
    if (tries === drill.split(",").length) return seen;
    game.talk();
  }
}

it("keeps the word, its marked part and the tip over the tries, and tells the last try apart", async () => {
  const [line, one, two, next, right] = await cards("ok,ok,slip", "slip,two,other,ok");
  const tip = "Make the ee long: count two beats.";
  expect(line).toContain("koD[tee]ni");
  expect(line).toContain(tip);
  expect(line).not.toContain("This time");
  expect(one).toMatch(/koD\[tee\]ni.*This time: koD\[ti\]ni/);
  expect(one).toContain(tip);
  expect(two).toMatch(/koD\[tee\]ni.*This time: goD\[ti\]ni/);
  expect(two).toContain(`${tip} Or carry on`);
  expect(next).toMatch(/\[ko\]Dteeni.*tee is right now\. One more: k, not g\./);
  expect(next).toContain("No hum in the throat for k.");
  expect(right).toContain("koDteeni. That is it!");
  expect(right).not.toContain("[");
});

it("says that it is not sure when a try tells nothing, and keeps the tip", async () => {
  const [, unclear] = await cards("slip", "unsure");
  expect(unclear).toMatch(/ha\[LLi\].*Not sure\. Say the whole line.*Curl the tongue back for LL\./);
  expect(unclear).not.toContain("This time");
});

it("tells a second sound, blames it only when two tries agree, and says when the ear is not sure", async () => {
  const [line, one, agrees, back] = await cards("ok,ok,slip", "two,two,slip");
  expect(line).toContain("You need");
  expect(one).toMatch(/This time: goD\[ti\]ni.*Slowly.*Two sounds this time\. First: tee\. Make the ee long/);
  expect(one).not.toContain("You need");
  expect(agrees).toContain("This time: [go]D[ti]ni");
  expect(agrees).not.toContain("Two sounds");
  expect(back).toMatch(/This time: koD\[ti\]ni.*I am not sure about the k\. Make the ee long/);
});
