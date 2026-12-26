import { expect, it, vi } from "vitest";
import { canMishear } from "../ear/doubt";
import { mockTransport } from "../net/mock";
import { keepDiary, type Diary } from "./diary";
import { createSaves } from "./saves";
import { createGame, type State } from "./store";

/** What reaches the account of a player: the words they chose to practise, and the price they paid. */
it("writes a practised word and the finished play, and not a red word that the player passed by", async () => {
  const nothing = () => {};
  const game = createGame(
    {
      clipOf: async () => ({ wav: new Blob(["file"]), seconds: 2, spoke: true }),
      net: mockTransport(new URLSearchParams("ms=0&say=slip,slip,win&drill=slip,ok")),
      recorder: { record: async () => ({ wav: new Blob(["line"]), seconds: 2, spoke: true }), finish: nothing, cancel: nothing },
      speaker: { unlock: nothing, stop: nothing, play: async () => "played" },
      wait: () => new Promise((r) => setTimeout(r, 0)),
      onLevel: nothing, onMouth: nothing, onStreet: nothing, buzz: nothing, save: nothing,
      loadUi: async () => {}, load: () => null,
    },
    "en-IN",
  );
  const diary = { addPlay: vi.fn<Diary["addPlay"]>(async () => {}), addSlips: vi.fn<Diary["addSlips"]>(async () => {}) };
  keepDiary(game, diary, () => "play-0001");
  const until = (ok: (s: State) => boolean) => vi.waitFor(() => expect(ok(game.get())).toBe(true));
  await game.loadScenes();
  game.board();
  await until((s) => s.mode === "yours");

  game.talk();
  await until((s) => s.mode === "review");
  game.carryOn();
  game.talk();
  await until((s) => s.mode === "review");
  expect(diary.addSlips).not.toHaveBeenCalled();
  game.talk();
  await until((s) => s.ear?.tries === 1 && s.mic === "off");
  game.talk();
  await until((s) => s.ear?.fixed.length === 1);
  expect(diary.addSlips.mock.calls.map(([o]) => [o.slips?.map((s) => s.heardRoman), o.right?.length])).toEqual([
    [["ilinda"], undefined],
    [undefined, 1],
  ]);

  game.carryOn();
  game.talk();
  await until((s) => s.screen === "receipt");
  expect(diary.addPlay).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({ id: "play-0001", scene: "bengaluru-auto", won: true, paid: game.get().turn!.receipt!.paid }),
  );
});

it("in a language where the ear can be wrong, writes a word when a try passed, and never one that stayed open", async () => {
  const nothing = () => {};
  const game = createGame(
    {
      clipOf: async () => ({ wav: new Blob(["file"]), seconds: 2, spoke: true }),
      net: mockTransport(new URLSearchParams("ms=0&say=slip,slip,win&drill=slip,slip,slip,ok")),
      recorder: { record: async () => ({ wav: new Blob(["line"]), seconds: 2, spoke: true }), finish: nothing, cancel: nothing },
      speaker: { unlock: nothing, stop: nothing, play: async () => "played" },
      wait: () => new Promise((r) => setTimeout(r, 0)),
      onLevel: nothing, onMouth: nothing, onStreet: nothing, buzz: nothing, save: nothing,
      loadUi: async () => {}, load: () => null,
    },
    "en-IN",
  );
  const diary = { addPlay: vi.fn<Diary["addPlay"]>(async () => {}), addSlips: vi.fn<Diary["addSlips"]>(async () => {}) };
  keepDiary(game, diary, () => "play-0002");
  const until = (ok: (s: State) => boolean) => vi.waitFor(() => expect(ok(game.get())).toBe(true));
  await game.loadScenes();
  game.pick(game.get().scenes!.find(canMishear)!);
  game.board();
  await until((s) => s.mode === "yours");

  for (const round of [0, 1]) {
    game.talk();
    await until((s) => s.mode === "review");
    for (const tries of [1, 2]) {
      game.talk();
      await until((s) => s.ear?.tries === tries && s.mic === "off");
    }
    expect(diary.addSlips).toHaveBeenCalledTimes(round);
    game.carryOn();
  }
  expect(diary.addSlips.mock.calls[0]![0]).toMatchObject({ slips: [{ heardRoman: "ilinda" }], right: [{}] });
});

it("writes a red word that the player passed by when it is right in a new sentence, once", async () => {
  const nothing = () => {};
  const game = createGame(
    {
      clipOf: async () => ({ wav: new Blob(["file"]), seconds: 2, spoke: true }),
      net: mockTransport(new URLSearchParams("ms=0&say=slip,win&fresh=slip,ok")),
      recorder: { record: async () => ({ wav: new Blob(["line"]), seconds: 2, spoke: true }), finish: nothing, cancel: nothing },
      speaker: { unlock: nothing, stop: nothing, play: async () => "played" },
      wait: () => new Promise((r) => setTimeout(r, 0)),
      onLevel: nothing, onMouth: nothing, onStreet: nothing, buzz: nothing, save: nothing,
      loadUi: async () => {}, load: () => null,
    },
    "en-IN",
  );
  const diary = { addPlay: vi.fn<Diary["addPlay"]>(async () => {}), addSlips: vi.fn<Diary["addSlips"]>(async () => {}) };
  keepDiary(game, diary, () => "play-0003");
  const until = (ok: (s: State) => boolean) => vi.waitFor(() => expect(ok(game.get())).toBe(true));
  await game.loadScenes();
  game.board();
  await until((s) => s.mode === "yours");
  game.talk();
  await until((s) => s.mode === "review");
  game.carryOn();
  game.talk();
  await until((s) => s.screen === "receipt");

  game.openFresh();
  void game.talkFresh();
  await until((s) => s.fresh?.tries === 1 && s.mic === "off");
  expect(diary.addSlips).not.toHaveBeenCalled();
  void game.talkFresh();
  await until((s) => s.fresh?.end === "right");
  game.closeFresh();
  expect(diary.addSlips).toHaveBeenCalledExactlyOnceWith({
    slips: [expect.objectContaining({ meantRoman: "haLLi", heardRoman: "halli", kind: "retroflex" })],
    right: [{ lang: "kn-IN", meant: "ಹಳ್ಳಿ" }],
  });
});

it("a save that fails is sent again before the next one, and does not stop the play from being written", async () => {
  const nothing = () => {};
  const game = createGame(
    {
      clipOf: async () => ({ wav: new Blob(["file"]), seconds: 2, spoke: true }),
      net: mockTransport(new URLSearchParams("ms=0&say=slip,win&drill=slip,ok")),
      recorder: { record: async () => ({ wav: new Blob(["line"]), seconds: 2, spoke: true }), finish: nothing, cancel: nothing },
      speaker: { unlock: nothing, stop: nothing, play: async () => "played" },
      wait: () => new Promise((r) => setTimeout(r, 0)),
      onLevel: nothing, onMouth: nothing, onStreet: nothing, buzz: nothing, save: nothing,
      loadUi: async () => {}, load: () => null,
    },
    "en-IN",
  );
  const diary = { addPlay: vi.fn<Diary["addPlay"]>(async () => {}), addSlips: vi.fn<Diary["addSlips"]>(async () => {}) };
  diary.addSlips.mockRejectedValueOnce(new Error("offline"));
  const saves = createSaves();
  keepDiary(game, diary, () => "play-0004", saves);
  const until = (ok: (s: State) => boolean) => vi.waitFor(() => expect(ok(game.get())).toBe(true));
  await game.loadScenes();
  game.board();
  await until((s) => s.mode === "yours");
  game.talk();
  await until((s) => s.mode === "review");
  game.talk();
  await until((s) => s.ear?.tries === 1 && s.mic === "off");
  const { lang, words } = game.get().ear!.report;
  const word = { lang, meant: words.find((w) => w.verdict === "slip")!.meant };
  await vi.waitFor(() => expect(saves.how(word)).toBe("failed"));

  game.talk();
  await until((s) => s.ear?.fixed.length === 1);
  await vi.waitFor(() => expect(saves.how(word)).toBe("kept"));
  expect(diary.addSlips.mock.calls.map(([o]) => [o.slips?.length, o.right?.length])).toEqual([[1, undefined], [1, undefined], [undefined, 1]]);
  game.carryOn();
  game.talk();
  await until((s) => s.screen === "receipt");
  expect(diary.addPlay).toHaveBeenCalledOnce();
});

/** A judge of the contest won a whole ride with the computer voice, and "My progress" counted it as a win. */
it("writes no play for a ride in which the computer voice spoke, and no good try for a word that it said", async () => {
  const nothing = () => {};
  const game = createGame(
    {
      clipOf: async () => ({ wav: new Blob(["file"]), seconds: 2, spoke: true }),
      net: mockTransport(new URLSearchParams("ms=0&say=slip,win&drill=ok")),
      recorder: { record: async () => ({ wav: new Blob(["line"]), seconds: 2, spoke: true }), finish: nothing, cancel: nothing },
      speaker: { unlock: nothing, stop: nothing, play: async () => "played" },
      wait: () => new Promise((r) => setTimeout(r, 0)),
      onLevel: nothing, onMouth: nothing, onStreet: nothing, buzz: nothing, save: nothing,
      loadUi: async () => {}, load: () => null,
    },
    "en-IN",
  );
  const diary = { addPlay: vi.fn<Diary["addPlay"]>(async () => {}), addSlips: vi.fn<Diary["addSlips"]>(async () => {}) };
  keepDiary(game, diary, () => "play-0003");
  const until = (ok: (s: State) => boolean) => vi.waitFor(() => expect(ok(game.get())).toBe(true));
  await game.loadScenes();
  game.board();
  await until((s) => s.mode === "yours");

  game.talk();
  await until((s) => s.mode === "review");
  await game.voiceWord();
  await until((s) => s.ear?.fixed.length === 1);
  game.carryOn();
  game.talk();
  await until((s) => s.screen === "receipt");

  expect(game.get().turn!.stage).toBe("won");
  expect(diary.addPlay).not.toHaveBeenCalled();
  expect(diary.addSlips.mock.calls.flatMap(([o]) => o.right ?? [])).toEqual([]);
});
